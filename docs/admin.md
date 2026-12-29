# The admin

Everything about the site on one screen: visitors, actions, service health, comps, patch day, rival sites, videos, Google, Choncc. Code in `admin/`, a Worker of its own (`metatft-admin`), its own D1. It reads the site's database, never writes to it.

## On this computer

```bash
cd admin && npm ci && npx vite build
CF_API_TOKEN=… CF_ACCOUNT_ID=… node dev/run.mjs      # http://localhost:5260, answers this computer only
```

`npx wrangler login` must have been done once: the site's D1 is read through it, `SELECT` only. `node dev/run.mjs --once` reads the numbers and stops. For design work, `npx vite` (5261) sits in front of 5260.

Tests: `npm run test:admin` (rules, no network, part of `test:all`) and `npm --prefix admin test` (the sign-in check, needs `npm ci` in `admin/`).

## Online, first time

The order matters: the address must never exist without the sign-in in front of it.

1. **Zero Trust → Access → Applications → Add → Self-hosted.** Domain `admin.metatft.cc`, no path. One policy: Allow, Emails, the owner's address. Session one month. Copy the *Application Audience (AUD) tag*.
2. **Database**, then put its id in `admin/wrangler.jsonc`:
   ```bash
   cd admin && npx wrangler d1 create metatft-admin && npx wrangler d1 migrations apply metatft-admin --remote
   ```
3. **API token** with *Account Analytics: Read* and nothing else.
4. **Build and deploy, then the secrets.** Until all of them are set the Worker answers 403 to everyone.
   ```bash
   npx vite build && npx wrangler deploy
   for s in CF_API_TOKEN CF_ACCOUNT_ID ACCESS_TEAM ACCESS_AUD OWNER_EMAIL; do npx wrangler secret put $s; done
   ```
   `ACCESS_TEAM` is the bare host, `<team>.cloudflareaccess.com`.
5. **Check from a private window**: `admin.metatft.cc` must show Cloudflare's sign-in, and `curl -I https://admin.metatft.cc/api/today` must redirect there.

`workers_dev` and `preview_urls` stay off: both are addresses that go around the sign-in. The Worker also checks the signed token itself (`worker/access.ts`), so a request that finds another way in is still refused.

## Where the numbers come from

| Numbers | Source | Read by |
|---|---|---|
| Visits, page views, countries, speed | Cloudflare Web Analytics | Worker, every 15 minutes |
| Actions, page errors, video links | The site's own counter, `POST /api/e` → Analytics Engine `metatft_events` | Worker, every 5 minutes |
| Actions before the counter existed, people per day | Google Analytics | The owner's computer |
| Google searches | Search Console | The owner's computer |
| Video views, AI wallet, patch checklist | Files other scripts leave | The owner's computer |
| Service health, matches, Choncc | `/api/health`, the site's D1, GitHub Actions | Worker, every 5 to 15 minutes |

The Worker cannot sign in to Google, so the owner's computer sends its part straight into the admin's D1: `node dev/run.mjs --push`. No address of the admin takes writes.

## Rules for the numbers

- **A number that was not read is never 0.** A day has a state (`full`, `partial`, `failed`); a failed read keeps the older good numbers.
- **Cloudflare keeps whole numbers for about 8 days**, then only a one in ten sample. Every row carries `sampleInterval`: near 1 is whole. A recent day that answers with a sample is asked again; an older one is drawn as an estimate.
- Asking the same question again returns the same cached answer, so each retry raises `limit` by one.
- A result measured directly outranks a service's own report: matches still arriving means the Riot key works, whatever an older error row says.
- The counter takes no sign-in, so its numbers can be forged (`worker/event-counter.ts` limits rows per address and refuses unknown names). A jump that Cloudflare Web Analytics does not show is not visitors.
- A new action in `TRACK_EVENTS` needs a Vietnamese name in `admin/server/action-names.ts`; `test:admin` fails without it.
