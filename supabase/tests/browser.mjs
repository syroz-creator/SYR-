import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
process.env.VITE_SUPABASE_URL = 'https://mock.invalid';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test';
const server = await createServer({ server: { host: '127.0.0.1', port: 5139, strictPort: true } });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const owner of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e);
      console.error(e.message);
    });
    await page.route('https://mock.invalid/**', async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const user = { id: owner ? 'owner' : 'listener', email: 'test@example.com', user_metadata: {} };
      let json = [];
      if (path.includes('/rest/v1/catalog') || (path.includes('functions/v1/media') && request.postDataJSON()?.action==='list'))
        json = [
          {
            id: 'song',ready:true,published:false,
            metadata: {
              title: 'Shared recording',
              artist: 'Example',genre:'Pop',lyricsText:'[00:00]Shared lyrics',fileName:'sample.wav',fileSize:48044,
              album: 'First',
              format: 'WAV',
              addedAt: 1,
              playCount: 0,
              totalListeningMs: 0,
              dominantColor: '#222222',
              duration: 3,

            },
          },
        ];
      if (path.includes('auth/v1/token'))
        json = {
          access_token: 'a.b.c',
          refresh_token: 'fixture',
          expires_in: 3600,
          user,
          token_type: 'bearer',
        };
      if (path.includes('auth/v1/user')) json = user;
      if (path.includes('functions/v1/media')) {
        const action = request.postDataJSON()?.action;
        if (action === 'play') json = { url: 'https://mock.invalid/sample.wav' };
        if (action === 'session') json = { owner };
        if (action === 'usage') json = { bytes: 0, database: 10, users: 2, calls: 1 };
      }
      if (path === '/sample.wav') {
        const body = Buffer.alloc(48044);
        body.write('RIFF');
        body.writeUInt32LE(48036, 4);
        body.write('WAVEfmt ', 8);
        body.writeUInt32LE(16, 16);
        body.writeUInt16LE(1, 20);
        body.writeUInt16LE(1, 22);
        body.writeUInt32LE(8000, 24);
        body.writeUInt32LE(16000, 28);
        body.writeUInt16LE(2, 32);
        body.writeUInt16LE(16, 34);
        body.write('data', 36);
        body.writeUInt32LE(48000, 40);
        return route.fulfill({
          status: 206,
          body,
          contentType: 'audio/wav',
          headers: {
            'access-control-allow-origin': '*',
            'accept-ranges': 'bytes',
            'content-range': 'bytes 0-48043/48044',
          },
        });
      }
      await route.fulfill({
        json,
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      });
    });
    await page.goto('http://127.0.0.1:5139/iphone/');
    await page.getByPlaceholder('Email').fill('test@example.com');
    await page.getByPlaceholder('Password').fill('test-fixture-password');
    await page.getByText('Sign in', { exact: true }).click();
    await page.getByText('Shared recording').first().waitFor();
    if (!owner) {
      const request = page.waitForRequest('https://mock.invalid/sample.wav');
      await page.getByText('Shared recording').first().click();
      assert.match((await request).headers().range, /^bytes=/);
    }
    await page.getByLabel('Settings', { exact: true }).click();
    await page.getByText('Sign out', { exact: true }).waitFor();
    assert.equal(await page.getByText('Catalog studio').count(), Number(owner));
    assert.equal(await page.getByText('Import music', { exact: true }).count(), 0);
    await page.getByRole('button',{name:'Your Library',exact:true}).click();
    const add=page.getByRole('button',{name:'Add songs',exact:true});
    assert.equal(await add.count(),Number(owner));
    if(owner){
      await add.click();
      await page.getByText('Drop or select music and videos').waitFor();
      await page.getByText('Private draft').first().waitFor();
    }
    await page.setViewportSize({width:1440,height:900});
    await page.locator('.syro-sidebar:visible').first().waitFor();
    await page.getByRole('button',{name:'Music',exact:true}).click();
    await page.getByText('Shared recording').first().waitFor();
    assert.equal(await page.getByRole('button',{name:'Add songs',exact:true}).count(),Number(owner));
    await page.getByLabel('Open lyrics',{exact:true}).click();
    await page.getByLabel('Lyrics',{exact:true}).first().waitFor();
    await page.getByLabel('Enter fullscreen',{exact:true}).click();
    await page.waitForFunction(()=>!!document.fullscreenElement);
    await page.evaluate(()=>document.exitFullscreen());
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('Mock sign-in and role visibility passed');
} finally {
  await browser.close();
  await server.close();
}
