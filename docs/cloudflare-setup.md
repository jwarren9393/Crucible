# Cloudflare setup (PWA hosting + optional R2 sync)

Crucible uses the same two-Worker pattern as Anima / Boundless / Ledger:

| Worker | Role | URL shape |
| :---- | :---- | :---- |
| `crucible` | Serves the built PWA (`dist/`) | `https://crucible.<account>.workers.dev` |
| `crucible-sync` | Manual Push/Pull in front of R2 | `https://crucible-sync.<account>.workers.dev` |

Sync is **optional** and **off by default**. The browser never holds R2 credentials — only the sync Worker URL and a Bearer `SYNC_TOKEN`.

```
Crucible (browser) ──token──▶ crucible-sync Worker ──▶ R2 bucket `crucible-sync`
                                      │
                                      └── one object (default `crucible-data.json`)
```

---

## Live deploy (this account)

| Thing | Value |
| :---- | :---- |
| PWA Worker | `crucible` → `https://crucible.<your-account>.workers.dev` |
| Sync Worker | `crucible-sync` → `https://crucible-sync.<your-account>.workers.dev` |
| R2 bucket | `crucible-sync` (binding `BUCKET`) |
| Object key | `crucible-data.json` |
| Token | Cloudflare secret `SYNC_TOKEN` (not in git — keep a copy in your password manager) |
| CORS origins | `worker/allowed-origins.local` (gitignored; deployed via `npm run deploy:sync`) |

### Auto-deploy on push to `main` (Cloudflare Workers Builds)

The `crucible` PWA Worker (`wrangler.toml`) is ready for Cloudflare Workers Git integration:

1. In Cloudflare Dashboard → **Workers & Pages** → **`crucible`** → **Settings** → **Builds** → **Connect** your GitHub repository (`jwarren9393/Crucible`).
2. Set production branch to **`main`**.
3. Build command: `npm run build`
4. Deploy command: `npx wrangler deploy` (uses `wrangler.toml` and deploys `./dist`).

> Note: `crucible-sync` (`worker/wrangler.toml`) reads gitignored `worker/allowed-origins.local` at deploy time, so redeploy it manually via `npm run deploy:sync`.

### Redeploy PWA (manual)

```powershell
npm run build
npx wrangler deploy
```

Or: `npm run deploy`

**PWA note (recovery):** Service worker is currently in `selfDestroying` mode with **no page-side registration**. Do not use `autoUpdate`, and do not `injectRegister` a self-destroying worker (that re-registers the killer every load and loops). `index.html` has a one-shot inline wipe (`crucible-sw-rescue-4`). If a tab is still pinned, clear site data for the origin once in DevTools, or open a fresh profile.

### Redeploy sync Worker (after CORS / Worker code changes)

```powershell
# Edit worker/allowed-origins.local (one origin per line), then:
npm run deploy:sync
```

`SYNC_TOKEN` survives redeploys. Changing CORS does not rotate the token.

### Rotate the token

```powershell
npx wrangler secret put SYNC_TOKEN -c worker/wrangler.toml
```

Update **Settings → Cloud sync** on every device afterward.

---

## Fresh account setup

1. `npx wrangler login` (once per machine)
2. `npx wrangler r2 bucket create crucible-sync`
3. Copy `worker/allowed-origins.local.example` → `worker/allowed-origins.local` and add your live PWA origin
4. `npm run build && npx wrangler deploy` (PWA)
5. `npm run deploy:sync`
6. Generate a long random token and: `npx wrangler secret put SYNC_TOKEN -c worker/wrangler.toml`
7. Verify: `GET https://crucible-sync.<account>.workers.dev/ping` with `Authorization: Bearer <token>` → `{ "ok": true, ... }`
8. In the app: **Settings → Cloud sync** — paste Worker URL + token (optional passphrase), enable, **Test connection**, then **Push to Cloud**

---

## Protocol notes

- Format id: `crucible_sync_v1` (plain JSON) or envelope `crucible-sync-encrypted` (AES-256-GCM + PBKDF2-SHA-256)
- Manual **Push** overwrites cloud (ETag / `If-Match` concurrency; first upload uses `If-None-Match: *`)
- Manual **Pull** overwrites local worlds + non-secret settings after confirmation
- `SECRET_KV_KEYS` (`nanogpt_api_key`, `sync_token`, `sync_passphrase`) never leave the device
- Endpoints: `GET /ping`, `GET /sync`, `PUT /sync` (all require the token except `OPTIONS`)
