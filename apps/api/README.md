# Moments API

Cloudflare Worker + D1 backend for the personal Moments site. The OpenAPI contract is generated from the same Zod schemas that validate requests at runtime.

## Local setup

```bash
pnpm install
cd apps/api
Copy-Item .dev.vars.example .dev.vars
pnpm dev
```

Set `ALLOWED_ORIGIN` to the exact frontend origin and configure a unique random `AUTH_SECRET` in the Worker. See the root README for generation. Never send it as an API parameter. Public reads remain available while content is public.

## Administrator sessions

- `GET /api/v1/auth/me` returns `needsSetup`, `authenticated`, `isAdmin` and a public site-specific `kdfSalt`. An absent or invalid secret disables authentication. Use HTTPS or localhost.
- The web client derives a 32-byte credential with PBKDF2-HMAC-SHA256 (600,000 iterations, UTF-8 password and salt, lowercase hex). During initial setup only, the browser also sends the SHA-256 proof specified in OpenAPI. Treat both values as sensitive and never log request bodies. The Worker stores only a randomly salted, keyed verifier in D1. The first valid setup wins atomically.
- All writes require the configured Origin. `POST /api/v1/auth/setup` and `/api/v1/auth/login` issue an HttpOnly, Secure, SameSite=Lax, host-only session cookie. D1 stores only its HMAC. The cookie has no Max-Age or Expires attribute. D1 issues a seven-day window and renews it on access during its last day. Expired sessions are rejected immediately and pruned at sign-in.
- POST `/api/v1/auth/logout`, `/api/v1/auth/logout-all` or `/api/v1/auth/password` to end a session, revoke all sessions or change the password and revoke all sessions. The latter two require an active session. Changing the password also requires the current credential.
- The Worker rate limit binding allows 10 attempts per minute per connecting IP at each edge location. Proxied users may share an egress IP. A D1 counter also limits the single account to 20 attempts per minute across locations. Setup, login and password changes share the limit.

## Administrator recovery

Restore the original Worker secret if it was changed accidentally. If the password or secret is lost, use the Cloudflare dashboard as the deployment owner. Configure a fresh strong `AUTH_SECRET` first, then run `DELETE FROM administrator WHERE id = 1` in the correct D1 database. This explicitly resets administrator access and cascades to sessions. Reload the frontend and complete setup with the new secret. Posts and settings are unaffected. Do not use this reset for ordinary upgrades.


## API contract

- Runtime document: `GET /openapi.json`
- RSS 2.0 document: `GET /rss.xml`（最近 20 个亚洲/上海自然日）
- Checked-in artifact: `openapi/openapi.json`
- 中文调试文档：`openapi/openapi.zh-CN.json`（可直接导入 Postman 或 ApiFox）
- Regenerate: `pnpm openapi:generate`
- Drift check: `pnpm openapi:check`

v2 (breaking) changes:

- `GET /api/v1/dates/{date}` was merged into `GET /api/v1/posts?date=YYYY-MM-DD`.
  The response is the cursor-page envelope plus `date` and `navigation`; `nextCursor` is `null` in date mode. `cursor`, `anchorDate` and `date` are mutually exclusive.
- `GET /api/v1/random` now returns the same envelope (`date` + `navigation`, `nextCursor: null`).
- `POST /api/v1/posts` and `PATCH` reject more than 18 image URLs.
- New `POST /api/v1/statistics/rebuild` (administrator only) recomputes the statistics aggregates from `posts`.

v2.1 adds D1-backed runtime settings and maintenance:

- `GET /api/v1/settings/public` returns non-sensitive site, feature and content settings.
- Administrator `GET/PATCH /api/v1/settings` persists site information, feature switches, content visibility and default page size.
- Statistics, random and RSS switches are enforced by the Worker. Migration `0005_create_settings_and_feature_gates.sql` also stops statistics triggers while statistics are disabled; re-enabling statistics rebuilds the aggregates.
- `GET /api/v1/maintenance/backup` exports all posts and settings. `POST /api/v1/maintenance/clear-posts` requires administrator authentication, the exact configured `Origin`, and the fixed confirmation phrase; hosted images and recordings are deleted before D1 rows.

## Statistics aggregates

After `migrations/0004_derived_data_triggers.sql` is applied, the administrator-only `GET /api/v1/statistics` never scans `posts`. Its normal path reads three small tables created by `migrations/0002_create_statistics.sql` in one statement:

- `statistics_daily` — per Asia/Shanghai date: post count, character count, longest post, image count.
- `statistics_hourly` — post count per hour of day (0–23).
- `statistics_meta` — rebuild and derived-data schema markers.

Every create, update, soft-delete and restore is one post mutation. When statistics are enabled, D1 triggers update the statistics in the same SQLite transaction, so direct SQL maintenance cannot bypass the aggregates and readers never observe a post without its matching statistics. Migration 0005 gates only the statistics triggers while keeping random slots correct. All character and image counts use SQLite `length()`/`json_array_length()` in both the triggers and rebuild path. The longest-post query is only rerun when an edit or deletion may have removed the current maximum.

`migrations/0003_create_public_post_slots.sql` creates `public_post_slots`, a dense `1..N` mapping maintained by the triggers in migration 0004. `GET /api/v1/random` samples one primary-key slot and retrieves that date and its navigation in one query; it no longer performs `COUNT(*) + OFFSET` over `posts`. Date detail and navigation are likewise returned by one query.

During the short Worker-first upgrade window, before migration 0004 exists, statistics fall back to a fresh direct aggregation from `posts` and random selection falls back to the legacy query. These paths are slower but never return stale data. Once the migration marker exists, they are not used.

Rebuild sources:

- `POST /api/v1/statistics/rebuild` (administrator session) recomputes everything from `posts` and returns fresh statistics. The settings page exposes this operation in “系统 / 数据库操作” and beside the enabled statistics switch.
- `migrations/0004_derived_data_triggers.sql` backfills all aggregates and random slots before enabling the version marker.

## D1 usage and cache consistency

D1 billing primarily counts rows read and written, not only Worker binding calls. The optimized queries therefore reduce both round trips and scanned rows. `db.batch()` is used for session changes, backup restores and the administrator rebuild, where its statements must be transactional; D1 executes batch statements sequentially rather than in parallel.

All API responses use `Cache-Control: no-store`. Cloudflare Cache API entries are data-center-local and cannot be invalidated globally with one delete, so caching mutable posts or statistics could return stale data. Correctness is provided by indexed D1 reads and transactionally maintained derived tables instead.

## Rate limiting (dashboard)

Public read endpoints (`/api/v1/posts`, `/api/v1/random`) are unauthenticated and should be rate limited at the edge. In the Cloudflare dashboard open **Security → WAF → Rate limiting rules** and create a rule for your Worker zone:

- Field: URI Path, Operator: equals, Value: `/api/v1/posts` (add a further rule for `/api/v1/random`, or use a wildcard/regex such as `^/api/v1/(posts|random)` when available on your plan).
- Requests: e.g. 60 per 1 minute, counting period 60 seconds.
- Action: Managed Challenge (or Block).

These optional public-read rules are separate from the authentication limiter in `wrangler.jsonc`.

## Upgrading an existing deployment

Configure the Worker secret `AUTH_SECRET` first. From the repository root run `pnpm deploy:api`. Wrangler deploys the Worker and applies pending migrations automatically, including 0009. Deploy the frontend next and set the administrator password in the browser. No account data needs importing.

Local development keeps its own D1 state under `.wrangler/state`. Starting the dev server applies pending migrations to the local D1 database automatically.

## Database

The D1 binding is `DB`, and its canonical Cloudflare database name is
`moments-db`. The repository intentionally omits the account-specific database
ID. On the first deployment, Wrangler creates `moments-db` automatically and
binds it as `DB`; the deployment script then applies every pending migration:

```bash
# From the repository root
pnpm deploy:api

# Or from apps/api
pnpm deploy
```

Use the same command for later deployments; already applied migrations are not
run again. In Cloudflare Workers Builds, set the deploy command to
`pnpm deploy:api` when the root directory is the repository root, or
`pnpm deploy` when the root directory is `apps/api`.

When deploying from a Git integration, the generated resource ID remains in
Cloudflare and is not written back to the repository.

Local Wrangler state is separate from the remote test database unless a command includes `--remote`.

## Production secrets

Set these interactively; do not place them in `wrangler.jsonc`:

```bash
wrangler secret put AUTH_SECRET
wrangler secret put CFBED_API_TOKEN
```

Set `ALLOWED_ORIGIN` to the real frontend origin in the deployed Worker's
**Settings > Variables and Secrets** before production use. It is intentionally
absent from `wrangler.jsonc`; `keep_vars` prevents later deployments from
removing values managed in the Cloudflare dashboard.

Also set `CFBED_BASE_URL` to the origin of your CloudFlare ImgBed instance. The
token must have the ImgBed `delete` permission. Permanent deletion removes all
managed `/file/...` images and recordings first and deletes the D1 row only after ImgBed
confirms every deletion. A post with one managed image uses
`GET /api/manage/delete/{path}`; multiple files use at most 500 file IDs per
`POST /api/manage/delete/batch` request. A batch is trusted only when the
documented `deleted`/`failed` result accounts for every file. Non-standard or
partial acknowledgements are completed through the single-file endpoint before
the D1 row is removed. Configure the same ImgBed origin and token in Vercel for
uploads.

Editing uses `DELETE /api/v1/posts/{id}/images` for each removed hosted image.
The Worker calls ImgBed's documented single-file delete endpoint and removes the
URL from `images_json` only after ImgBed confirms the exact file ID. Ordinary
`PATCH /api/v1/posts/{id}` requests may add images but cannot remove existing
image URLs, preventing clients from bypassing hosted-file cleanup.
