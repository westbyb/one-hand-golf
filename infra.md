# Infrastructure: hosting One Hand Golf

What it takes to put the game online, what it costs, and whether a Lambda should generate levels.
Prices are list prices as of late 2026; check the provider's page before you commit.

## Short answer

- **Today the game needs no server at all.** `npm run build` makes a static site in `dist/`
  (about 110 kB of JS, 41 kB gzipped, plus icons, a web manifest and a service worker). Any static
  host or CDN can serve it, and the service worker keeps it playing offline after the first load.
- **Cheapest setup: Cloudflare Pages (or GitHub Pages) on the free tier, plus a domain (about
  $10-15 a year).** Expected running cost: $0 a month for a hobby game, and still close to $0 at
  tens of thousands of players, because a player downloads about 50 kB once and then plays from
  cache.
- **A Lambda can generate levels, but for this game it would cost more and play worse than the
  phone doing it.** The generator is pure, deterministic and fast; a hole is fully described by
  `(courseSeed, holeNumber)`. Keep generation on the client. Use serverless only for things a
  phone cannot do alone (shared leaderboards, a verified daily course, curated hole packs), and
  even then prefer static files over per-request compute.

## 1. What the game is, infrastructure-wise

| Piece | Where it runs now | Needs a server? |
| --- | --- | --- |
| Game code, rendering, physics | Phone browser | No |
| Hole generation (`src/gen`) | Phone, from a seed (DESIGN.md 6.1) | No |
| Fairness checks and fallback template (6.3) | Phone, at generation time | No |
| Endless / seeded (`?seed=`) / daily modes (7) | Phone; daily seed comes from the date | No |
| Save and resume, settings, bests | `localStorage` on the phone | No |
| Offline play, install to home screen | Service worker + manifest (`public/`) | No |
| Leaderboards, accounts, multiplayer | Not built (out of scope in DESIGN.md 11) | Yes, if added |

Because hole `n` is `generateHole(courseSeed, n)` with a seeded PRNG and no `Math.random`, two
phones with the same seed see the same course with nothing stored or sent. That is the key fact
for every decision below: **a level is 8 bytes, not a download.**

## 2. Minimum infrastructure (recommended now)

1. **Static host + CDN.** One of:
   - **Cloudflare Pages**: free, unlimited static bandwidth and requests, global CDN, HTTPS,
     preview deploys per branch, deploys from GitHub on push. Best fit.
   - **GitHub Pages**: free, simplest if the repo is on GitHub; soft limit of 100 GB bandwidth a
     month, which is roughly 2 million first-time loads of this game.
   - **Netlify** free tier: works the same; bandwidth cap is lower, so less headroom.
   - **AWS S3 + CloudFront**: only if you want to stay inside AWS (for example because you will
     add Lambda later). CloudFront's always-free tier (1 TB out and 10 million requests a month)
     covers this game; S3 storage for 200 kB is effectively free. A bit more setup (bucket,
     distribution, origin access control, certificate in us-east-1).
2. **Domain name** (optional; the host gives you a free subdomain). About $10-15 a year at
   Cloudflare Registrar, Porkbun or Route 53. Route 53 adds $0.50 a month per hosted zone.
3. **Build and deploy.** The host's Git integration runs `npm ci && npm run build` and publishes
   `dist/`. Or a GitHub Actions workflow (free for public repos, 2,000 minutes a month for
   private) that runs `npm test` first, then deploys.
4. **Caching headers.** Hashed files in `dist/assets/` can be cached forever
   (`Cache-Control: public, max-age=31536000, immutable`). `index.html`, `sw.js` and
   `manifest.webmanifest` should be `no-cache` so a new deploy is picked up; the service worker
   already fetches pages and itself network-first and names its cache per build
   (`tools/sw-plugin.mjs`). On Cloudflare Pages this is a `_headers` file in `public/`.

That is the whole stack. No database, no functions, no secrets, nothing to patch.

## 3. Could a Lambda generate new levels?

Yes, technically. `src/gen` has no DOM or canvas, so it bundles for Node unchanged, and a Lambda
(or a Cloudflare Worker) could return a hole as JSON for `GET /hole?seed=123&n=7`. It is the
wrong default for this game, for these reasons:

| | Phone generates (now) | Lambda generates |
| --- | --- | --- |
| Cost per hole | $0 | Request + compute + data out, every hole, every player |
| Latency between holes | None (milliseconds on the phone) | A network round trip, plus cold starts (100-500 ms on Node) |
| Offline | Works (pillar 5: "Works offline once loaded") | Breaks; needs prefetching and a fallback anyway |
| Payload | 0 bytes | The surface grid is 1 cell per yard; a par 5 is tens of kB per hole unless you send shapes and rasterise on the phone, which means the phone runs most of the generator anyway |
| Determinism | Same seed, same hole, guaranteed by tests | Same, but now two builds (client and server) must stay in lockstep or the renderer and physics disagree with the hole |
| Ops | Nothing | IAM, API Gateway or Function URL, logs, alarms, abuse and rate limits |

The phone already has everything the Lambda would have: the code and the seed. Moving the work
to a server only adds a network hop to something that takes milliseconds locally. At small scale
the cost is still near zero (Lambda's free tier is 1 million requests and 400,000 GB-seconds a
month), so the real price is latency, offline play and complexity, not money.

### When server-side generation does make sense

Only if a level must contain something the phone cannot or should not compute:

- **A generator you want to keep private or change without shipping a new client** (for example
  heavier search for "great" holes, or an AI-designed hole). Even then, see the pattern below.
- **Anti-cheat for leaderboards**: the server needs to know the course to check a submitted
  score. It can regenerate from the seed itself; it does not need to send the hole.
- **Curated content**: hand-picked or bot-rated seeds ("the 18 best par 5s this week").

### The cheap way to do it: generate once, serve as static files

Instead of one Lambda call per hole per player, run the work once and publish the result:

1. A **scheduled job** (GitHub Actions cron for free, or one EventBridge-triggered Lambda a day)
   runs the generator and the bot golfer (`src/bot`) over thousands of seeds, scores them, and
   writes a small JSON file: today's daily course, a weekly pack of curated seeds, or full hole
   data if the generator is private.
2. It uploads the file to the same static host / bucket behind the CDN
   (for example `/packs/2026-11-24.json`, cached forever; `/packs/latest.json`, cached 5 minutes).
3. The phone fetches the pack in the background when online, keeps it in the service worker
   cache or `localStorage`, and falls back to local seed generation when offline or when the
   fetch fails.

This costs one compute run a day instead of one per hole, is served from the CDN at static
prices (free on Cloudflare), and keeps offline play. If packs carry seeds rather than holes, a
pack is a few hundred bytes.

If you truly want on-demand generation, put a CDN in front of the function and make the URL the
cache key (`/hole/{seed}/{n}`, `Cache-Control: public, max-age=31536000, immutable`). A hole
for a given seed never changes, so each one is computed once and every later request is a CDN
hit. Version the path (`/v3/hole/...`) whenever the generator changes. Prefetch the next hole
while the current one is being played so the player never waits.

## 4. What to offload to the client (and what not to)

Keep on the phone (already there, keep it that way):

- Generation, fairness checks, physics, rendering, scoring, save and resume.
- The daily course: the seed is a hash of the date, so no server is needed for "same course
  for everyone today". Use the UTC date (or a fixed time zone) so players in different zones
  agree on which day it is.
- Sharing a course: the `?seed=` URL is the share. No backend.
- Bot-checking a seed before play, if a pack ever needs it.

Move to a server only when the feature is about other players:

- **Leaderboards (daily or per seed).** Client sends `{seed, day, strokes, shot log}`. The
  server replays the shot log through the same pure `sim` code to reject impossible scores,
  then stores the result. Cheapest options:
  - **Cloudflare Workers + D1 (SQLite) or KV**: Workers free tier is 100,000 requests a day;
    paid plan is $5 a month with 10 million requests included. No cold starts. Good fit.
  - **AWS Lambda (Function URL, no API Gateway) + DynamoDB on-demand**: effectively free at
    hobby scale (Lambda free tier above; DynamoDB 25 GB storage free, on-demand writes about
    $0.63 per million on standard pricing). Use ARM (Graviton) for about 20% less compute cost.
  - Read leaderboards through the CDN with a short cache (30-60 s) so reads cost almost nothing.
- **Accounts.** Avoid them (pillar 5: "No accounts"). A random player id in `localStorage` plus
  a chosen display name is enough for a leaderboard. Add sign-in only if cross-device sync matters.
- **Analytics.** Cloudflare Web Analytics is free and cookie-free. Or skip it.

## 5. Cost estimates

Assumes about 50 kB transferred per first visit, near zero after (service worker cache), and
that holes are generated on the phone.

| Players a month | Static host | Leaderboard (if added) | Total |
| --- | --- | --- | --- |
| 1,000 | $0 | $0 | ~$1 a month (domain, amortised) |
| 100,000 | $0 (Cloudflare) / $0 (CloudFront free tier) | $0-5 | $1-6 a month |
| 1,000,000 | $0 (Cloudflare) / ~$0-5 (CloudFront) | ~$5-15 | $6-20 a month |

For comparison, a per-hole Lambda at 1 million players playing 18 holes a month is 18 million
invocations: roughly $3.60 in requests plus compute plus data out, and API Gateway would add
about $18 more (use a Function URL to avoid that). Small money, but strictly worse than $0 and
a slower game.

## 6. Recommended path

1. **Now**: deploy `dist/` to Cloudflare Pages from GitHub, add a `public/_headers` file with
   the caching rules in section 2, point a domain at it. Done; $0 a month plus the domain.
2. **When you want shared play**: add a Cloudflare Worker + D1 (or Lambda + DynamoDB if you
   prefer AWS) for daily leaderboards only, with server-side replay to check scores.
3. **If you want better or curated holes**: a daily GitHub Actions job that runs the generator
   and bot over many seeds and publishes a static pack JSON. The client uses it when present and
   generates locally otherwise.
4. **Avoid**: per-hole server generation, accounts, a database for anything the seed already
   describes, and any always-on server (EC2, containers), which would be the only part of this
   stack with a fixed monthly bill.
