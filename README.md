# LocalTube

A home YouTube: pick channels, download their videos to a PC, and watch them from any device on the same network,
also as an installable web app and an Android app.

- **Home and Shorts** from the downloaded videos, with a feed that learns from likes, follows and watch time.
- **Downloads** with yt-dlp: a queue with workers, a speed limit, pause and resume, and named lists of channels.
- **Player** with every audio track and subtitle of the file, subtitles beside it, and an OpenSubtitles search that
  syncs the file to the video (through [subs-kit](https://github.com/blanK1402/subs-kit) on the API and
  [player-kit](https://github.com/blanK1402/player-kit) on the web).
- **Accounts** with passwords and two roles: `admin` manages everything, `user` watches.

Stack: FastAPI, SQLAlchemy and Alembic on PostgreSQL; React, TypeScript and Vite; Flutter with media_kit.

## Requirements

- Python 3.14
- PostgreSQL (the `docker-compose.yml` here starts one)
- Node.js with pnpm, for the web app in `fe/`
- `ffmpeg` and `ffprobe` on the PATH (downloads, tracks and subtitle sync)
- A YouTube Data API v3 key, to add channels and read their videos
- Flutter, only to build the Android app in `mobile/`

## Setup

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
Copy-Item .env.example .env      # then fill it in
docker compose up -d db          # or point DB_HOST / DB_PORT at your own PostgreSQL
alembic upgrade head
```

`.env` holds the database connection, the YouTube key, the OpenSubtitles account and the yt-dlp options;
`.env.example` lists them. The download folder is the `downloads.path` row of `app_settings`
(`C:\localtube\yt` after the first migration): change it there.

## Run

```powershell
.\start.ps1           # API on 8100 and the web app on 5174, with the addresses for the phone
.\stop.ps1
```

Or by hand: `uvicorn app.main:app --host 0.0.0.0 --port 8100` and, in `fe/`, `pnpm install` then `pnpm dev`. The web
app proxies `/api` to the API. API documentation: <http://localhost:8100/docs>.

For a phone to install the web app it needs HTTPS: put a certificate made with mkcert in `fe/certs`
(`local-cert.pem`, `local-key.pem`) and `start.ps1 -Preview` serves the built app over HTTPS on 4173.

## Accounts

While there are no accounts, the sign-in screen creates the first administrator (`POST /api/v1/auth/setup`).
Every sign-in asks for the password; the API answers a token (a JWT) sent as `Authorization: Bearer <token>`.
Media files (`/file`, thumbnails, subtitles) need no token, because `<video>`, `<img>` and `<track>` cannot send it.

## Filling the library

Add channels from the Channels page or with `POST /api/v1/sync` (`{"channels": ["UC..."], "limit": 10}`), then
download from the home page, a channel or the Downloads page. Channels and videos can always be read again from
YouTube; accounts, likes, follows and watch history live only in the database, so back it up.

## Android app

```powershell
cd mobile
flutter build apk --release --target-platform android-arm64
```

The APK is in `mobile/build/app/outputs/flutter-apk/app-release.apk`. It asks for the API's address at sign-in
(`http://<pc>:8100`).

## Docs

- `docs/tablas.md` and `docs/diagrama-bd.md`: the tables and their diagram (Spanish).
