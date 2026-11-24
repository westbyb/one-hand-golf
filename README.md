# One Hand Golf

A portrait mobile-web golf game played with one thumb: endless generated holes (par 3-5) and a
pull-back-and-flick swing. TypeScript, Vite, Canvas 2D, no runtime dependencies. Installable and
playable offline.

## Run, test, build

Node lives in WSL on this machine, so run these there:

```
npm install
npm run dev       # dev server at http://localhost:5173
npm run check     # type check
npm test          # type check + all tests
npm run build     # static site in dist/ (relative paths, works from any sub-path)
npm run preview   # serve dist/ locally
```

Regenerate the app icons with `node tools/make-icons.mjs`.

## Code layout

`src/core` shared types, `gen` holes, `sim` ball physics, `input` swing, `game` rules and saving,
`bot` test golfer, `render` canvas, `ui` HUD and sheets, `audio`, `pwa` install and phone
plumbing, `main.ts` wiring. See DESIGN.md (section 10.2 is the module map).

## Play it on a phone

**Static host.** Run `npm run build` and upload the contents of `dist/` to any static host
(GitHub Pages, Netlify, Cloudflare Pages). It works from a sub-path such as
`https://you.github.io/one-hand-golf/`. Open it on the phone, then use Add to Home Screen. The
service worker only runs over HTTPS (or localhost).

**Dev server on the local network.** Start `npm run dev -- --host`, then open
`http://<PC LAN IP>:5173` on the phone (same Wi-Fi). WSL2 has its own virtual network, so the
phone cannot reach it directly. In an admin PowerShell on Windows, forward the port and allow it
through the firewall (get the WSL address with `wsl hostname -I`):

```
netsh interface portproxy add v4tov4 listenport=5173 listenaddress=0.0.0.0 connectport=5173 connectaddress=<WSL IP>
New-NetFirewallRule -DisplayName "vite 5173" -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow
```

The WSL address changes after a restart, so redo the portproxy line then. (Or set
`networkingMode=mirrored` in `%UserProfile%\.wslconfig` and skip the forwarding.) The dev server
is plain HTTP, so there is no install prompt or offline cache there.
