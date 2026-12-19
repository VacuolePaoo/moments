# Moments Web

Next.js frontend for Moments. It renders the public feed and date pages, while
the administrator can publish articles or audio moments, edit articles,
upload files and manage the recycle bin.

Browser API requests use same-origin routes under `/api/v1`. The proxy forwards only the Moments session cookie and enforces the origin on writes. A new installation or upgrade prompts for the Worker setup secret and a new administrator password. Keep `AUTH_SECRET` exclusively in the Worker configuration. Open the site over HTTPS or localhost for Web Crypto and secure cookies.

## Local setup

```powershell
Copy-Item .env.example .env.local
pnpm dev
```

Configure `NEXT_PUBLIC_API_BASE_URL`. Image and recording uploads are
proxied by `POST /api/uploads`; set these server-only variables in Vercel:

```text
CFBED_BASE_URL=https://your-imgbed.example
CFBED_API_TOKEN=your-upload-token
CFBED_UPLOAD_FOLDER=moments
```

`CFBED_API_TOKEN` must not use the `NEXT_PUBLIC_` prefix. The proxy accepts
image or audio MIME types according to the requested upload kind and verifies
the caller as the Moments administrator through the Worker before forwarding a
file to CloudFlare ImgBed. Recordings are stored under the `recording` upload
folder.

When `CFBED_BASE_URL` is absent, the publish and edit forms do not render the
add-image control. Multiple selected images upload through a bounded queue with
up to three in flight; results are written back by selection index, so D1 URL
order never depends on ImgBed response order.

The frontend exposes `GET /rss.xml` and streams the Worker's RSS 2.0 document,
which contains public Moments from the most recent 20 Asia/Shanghai calendar
days.

The administrator settings page groups system, feature and content settings in
full-width shadcn Tabs. Settings are stored in D1 and enforced by Worker routes;
the frontend loads them before rendering the bottom toolbar so feature icons do
not appear and disappear after first paint.
