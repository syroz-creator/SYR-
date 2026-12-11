import express from 'express';
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { link, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';

const app = express();
const data = path.resolve(process.env.SYRO_DATA_DIR || './cloud-data');
const media = path.join(data, 'media');
const accountFile = path.join(data, 'account.json');
const manifestFile = path.join(data, 'library.json');
const setupKey = process.env.SYRO_SETUP_KEY;
const sessionKey = process.env.SYRO_SESSION_KEY;
if (!setupKey || setupKey.length < 24 || !sessionKey || sessionKey.length < 32) {
  throw new Error('Set SYRO_SETUP_KEY (24+ characters) and SYRO_SESSION_KEY (32+ characters).');
}
await mkdir(media, { recursive: true });

const hashPassword = promisify(scrypt);
const sign = (message) => createHmac('sha256', sessionKey).update(message).digest('base64url');
const compare = (a, b) => timingSafeEqual(
  createHash('sha256').update(String(a)).digest(),
  createHash('sha256').update(String(b)).digest(),
);
const readJSON = async (file) => {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
};
const validBlobId = (id) => typeof id === 'string' && /^[a-z0-9_-]{1,100}$/i.test(id);
const blobPath = (id) => path.join(media, id);
async function mediaStat(id) {
  try {
    return await stat(blobPath(id));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
const authLimit = new Map();
const maxBlobBytes = 512 * 1024 * 1024;
let savingManifest = false;
let uploading = false;

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' blob: data:; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  });
  next();
});

app.get('/health', (_req, res) => res.send('ok'));

app.use('/api/sync', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.get('Origin') === 'syro://app') {
    res.set('Access-Control-Allow-Origin', 'syro://app');
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.set('Access-Control-Allow-Methods', 'GET, PUT, POST, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.post('/api/sync/session', express.json({ limit: '4kb' }), async (req, res, next) => {
  const now = Date.now();
  for (const [ip, attempt] of authLimit) {
    if (attempt.until < now) authLimit.delete(ip);
  }
  const attempts = authLimit.get(req.ip) ?? { count: 0, until: now + 60_000 };
  attempts.count += 1;
  authLimit.set(req.ip, attempts);
  if (attempts.count > 8 || authLimit.size > 2000) return res.sendStatus(429);

  try {
    const { name, password, linkKey } = req.body ?? {};
    if (typeof name !== 'string' || !/^[a-z0-9_-]{3,32}$/i.test(name) ||
        typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Enter your SYRØ username and password.' });
    }

    let account = await readJSON(accountFile);
    if (!account) {
      if (typeof linkKey !== 'string' || !compare(linkKey, setupKey)) {
        return res.status(401).json({ error: 'Link your Windows account before signing in on iPhone.' });
      }
      const salt = randomBytes(16).toString('hex');
      const hash = (await hashPassword(password, salt, 64)).toString('hex');
      account = { name, salt, hash };
      const temporary = accountFile + '.' + randomUUID();
      await writeFile(temporary, JSON.stringify(account), { flag: 'wx' });
      try {
        // link is atomic and fails if another request claimed the account first.
        await link(temporary, accountFile);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        account = await readJSON(accountFile);
      } finally {
        await rm(temporary, { force: true });
      }
    }

    const hash = (await hashPassword(password, account.salt, 64)).toString('hex');
    if (!compare(account.name.toLowerCase(), name.toLowerCase()) || !compare(account.hash, hash)) {
      return res.status(401).json({ error: 'Incorrect username or password.' });
    }
    authLimit.delete(req.ip);
    const message = String(now + 30 * 24 * 60 * 60_000) + '.' + randomBytes(16).toString('hex');
    res.json({ name: account.name, token: message + '.' + sign(message) });
  } catch (error) {
    next(error);
  }
});

app.use('/api/sync', (req, res, next) => {
  const token = req.get('Authorization')?.match(/^Bearer (\d+\.[a-f0-9]{32})\.([\w-]+)$/);
  if (!token || Number(token[1].split('.')[0]) <= Date.now() || !compare(token[2], sign(token[1]))) {
    return res.status(401).json({ error: 'Your cloud sign-in has expired. Sign in again.' });
  }
  next();
});

app.get('/api/sync/library', async (_req, res, next) => {
  try {
    res.json(await readJSON(manifestFile));
  } catch (error) {
    next(error);
  }
});

app.put('/api/sync/library', express.json({ limit: '48mb' }), async (req, res, next) => {
  if (savingManifest || uploading) return res.status(409).json({ error: 'Another sync is in progress. Try again.' });
  const { baseRevision, library } = req.body ?? {};
  if (!library || !Array.isArray(library.tracks) || !Array.isArray(library.playlists) ||
      !Array.isArray(library.history) || library.tracks.length > 10000 ||
      library.tracks.some((track) => !track || !validBlobId(track.audioBlobId))) {
    return res.status(400).json({ error: 'Invalid library data.' });
  }
  savingManifest = true;
  try {
    const existing = await readJSON(manifestFile);
    if ((existing?.revision ?? null) !== baseRevision) {
      return res.status(409).json({ error: 'The cloud library changed. Download it before uploading again.' });
    }
    for (const id of new Set(library.tracks.map((track) => track.audioBlobId))) {
      if (!(await mediaStat(id))?.isFile()) {
        return res.status(400).json({ error: 'An audio file is missing from the upload.' });
      }
    }
    const revision = randomUUID();
    await writeFile(manifestFile + '.tmp', JSON.stringify({ revision, library }));
    await rename(manifestFile + '.tmp', manifestFile);
    const referenced = new Set(library.tracks.map((track) => track.audioBlobId));
    for (const track of existing?.library.tracks ?? []) {
      if (validBlobId(track.audioBlobId) && !referenced.has(track.audioBlobId)) {
        await rm(blobPath(track.audioBlobId), { force: true }).catch(console.error);
      }
    }
    res.json({ revision });
  } catch (error) {
    next(error);
  } finally {
    savingManifest = false;
  }
});

app.head('/api/sync/media/:id', async (req, res, next) => {
  try {
    if (!validBlobId(req.params.id)) return res.sendStatus(400);
    const file = await mediaStat(req.params.id);
    res.sendStatus(file?.isFile() ? 200 : 404);
  } catch (error) {
    next(error);
  }
});

app.get('/api/sync/media/:id', async (req, res, next) => {
  try {
    if (!validBlobId(req.params.id)) return res.sendStatus(400);
    const file = await mediaStat(req.params.id);
    if (!file?.isFile()) return res.sendStatus(404);
    res.set('Content-Length', String(file.size)).type('application/octet-stream');
    await pipeline(createReadStream(blobPath(req.params.id)), res);
  } catch (error) {
    next(error);
  }
});

app.put('/api/sync/media/:id', async (req, res, next) => {
  if (!validBlobId(req.params.id)) return res.sendStatus(400);
  if (uploading || savingManifest) return res.status(409).json({ error: 'Another sync is in progress. Try again.' });
  const length = Number(req.get('Content-Length'));
  if (!Number.isSafeInteger(length) || length <= 0 || length > maxBlobBytes) {
    return res.status(413).json({ error: 'Each audio or video file must be under 512 MB.' });
  }
  const file = blobPath(req.params.id);
  const temporary = file + '.tmp';
  uploading = true;
  try {
    if ((await mediaStat(req.params.id))?.isFile()) return res.sendStatus(204);
    let total = 0;
    const meter = new Transform({
      transform(chunk, _encoding, callback) {
        total += chunk.length;
        callback(total > length ? new Error('Upload exceeded its declared size.') : null, chunk);
      },
    });
    await pipeline(req, meter, createWriteStream(temporary));
    if (total !== length) return res.sendStatus(400);
    await rename(temporary, file);
    res.sendStatus(204);
  } catch (error) {
    next(error);
  } finally {
    await rm(temporary, { force: true }).catch(console.error);
    uploading = false;
  }
});

app.get('/', (_req, res) => res.redirect('/mobile'));
app.get('/mobile', (_req, res) => res.sendFile(path.resolve('dist/index.html')));
app.get('/iphone/', (_req, res) => res.sendFile(path.resolve('dist/iphone/index.html')));
app.use(express.static('dist', { index: false }));
app.use((error, _req, res, _next) => {
  console.error(error.message);
  if (!res.headersSent && !res.destroyed) res.status(error.status || 500).json({ error: 'Cloud request failed.' });
});
app.listen(Number(process.env.PORT ?? 8080), '0.0.0.0');
