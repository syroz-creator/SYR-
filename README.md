# SYRO 3 cloud integration

The existing Render static site serves /iphone/. Both public Vite settings in
.env.example are required for cloud mode. Without them the existing local
players and account flow remain active. Cloud mode uses the mobile interface
on all screen sizes. Keep the existing static service. The legacy render.yaml
describes a separate disk-backed service and must not be applied for this setup.

The SQL migration in supabase/migrations creates the catalog, private account
records, reservation and request controls. The media Edge Function verifies
Supabase access tokens with Auth before any privileged action. With modern
asymmetric signing keys the gateway must allow the function to validate the
token itself. Require email confirmation, restrict redirect URLs to the app,
and bind SYRO_OWNER_UUID only to the confirmed owner's Auth UUID.
SYRO_ORIGIN is the exact https origin with no trailing slash.
Use the private syro-media bucket created by the storage migration.
Set STORAGE_REGION to the project region and store the Supabase S3 access
key and secret as STORAGE_S3_ACCESS_KEY_ID and STORAGE_S3_SECRET_ACCESS_KEY
only in Edge Function secrets. The 50 MB object limit applies before upload.
The Windows beta runs locally without credentials and includes a size report in Settings.

Owners use Settings to import device data or a verified SYRO backup folder.
Review rights before publishing. Repeat an interrupted import with the same
files to resume existing multipart uploads. Delete stale drafts to release
reservations. Media is stored in original quality, artwork as JPEG previews.
Catalog edits and private records refresh on focus. Concurrent edits to a
single private record use last write wins.

Reservations allow 900 million bytes including 200 KB per cover. The database
write guard starts at 450 MB. The function admits 90 calls per user per minute
and 150,000 monthly across users. These counters exclude direct database
traffic, unauthenticated invocations and repeated storage requests. Provider
metering is required before activation. There is no guaranteed spending cap.
Existing bucket data outside this catalog is not counted. Signed URLs may
remain usable until expiry after unpublishing.

Run npm test, npm run lint, npm run build and npm run test:cloud (Chrome).
The cloud tests use disposable PostgreSQL and simulated HTTP responses.
Deno checks supabase/functions/media/index.ts separately. Provider acceptance,
actual migration, device playback and usage verification remain outstanding.

# SYRO

SYRO is a local-first music player for Windows and macOS. Import your own audio and MP4 music videos, build playlists, edit metadata and lyrics, and customize playback with an equalizer and crossfade.

## Run the desktop app

Install Git and Node.js 22.12 or later with npm. Use the native Node.js build for your machine.

```sh
git clone https://github.com/syroz-creator/SYR-.git
cd SYR-
git switch main
npm ci
npm run desktop
```

Create a local account on first launch, then choose **Import music** from the library or profile menu. You can also drop files onto the app. The account and imported library are stored on the device. Cloning the repository retrieves the source code. Import your media on the new device, or use the existing Cloud Sync flow if you have configured it.

Electron uses its platform-specific user-data directory for account records and the per-account Chromium partition for IndexedDB. Each device stores its own playlists, preferences, and imported media. The default Electron profile lives under `%APPDATA%` on Windows and `~/Library/Application Support/` on macOS.

## Move your library between computers

1. In the desktop app, open **Settings → Storage, Backup & Data → Export Library** and choose where to save the backup folder.
2. Copy the entire `SYRO Library …` folder to your other computer. Keep `manifest.json` and the `media` folder together.
3. Sign in to a local account on the other computer and choose **Settings → Storage, Backup & Data → Import Library**. Select the copied folder.

The backup includes the original audio and video files, playlists and their track order, favorites, artwork, edited metadata, lyrics, listening history, and Settings preferences. Sign-in credentials and Cloud Sync sessions stay on each device. Import checks the media files before saving and matches duplicates by file content. Backup metadata and settings take effect, and favorites from either library are kept. Use **Restore JSON Backup** for backups created with earlier versions.

## Develop and test

```sh
npm run dev
npm run lint
npm test
npm run build
```

`npm run dev` serves the renderer in a browser on port 3000. Use `npm run desktop` to test Electron features with a production renderer build. The desktop app uses Electron's local protocol for bundled files and IndexedDB for library data.

## Package the desktop app

On Windows, run:

```powershell
npm run desktop:package:win -- --publish never
```

The x64 NSIS installer is written to `release/SYRO-Setup-2.0.0.exe`.

On macOS, run:

```sh
npm run desktop:package:mac -- --publish never
```

Run this on a Mac to generate separate Apple Silicon and Intel DMG and ZIP artifacts in `release/`. Signing and notarization for distribution require an Apple Developer signing identity and notarization credentials. Keep those credentials outside the repository.

## macOS validation

The desktop project uses platform-independent paths and configures native macOS traffic lights and app reactivation. The macOS runtime and packages require validation on a Mac. Test launch and account reopen, importing audio and MP4 files, playback and seeking, switching video and audio views, fullscreen, selecting an output device, and packaging for both architectures.

## Video and playlist controls

The video button in the player opens the expanded video. Double-click the video to toggle fullscreen, or press Escape to leave fullscreen. Scroll below the video to browse recommendations from your imported collection. The soundtrack continues through SYRO's playback engine while the video is shown.

Playlists support search, temporary sorting, and manual ordering. Choose **Custom order** and clear the search before dragging tracks to reorder them. The date column shows when each track was imported into the library. Playlist options include cover editing, M3U export, and deletion.

See [iOS setup](ios/README.md) for the separate native iPhone app.
