# Crew playbook: One Hand Golf

A portrait, mobile-web golf game played with one thumb: endless procedurally generated holes
(par 3-5) and a Golden Tee style pull-back-and-flick swing. TypeScript (strict) + Vite + Canvas
2D, no runtime dependencies, Vitest for tests. `DESIGN.md` is the spec: read the sections your
task names, not the whole file. `crew.md` is the build queue (the master's, not yours).

Folders: `src/core` shared types, rng, vec. `src/gen` hole generator. `src/sim` ball physics and
clubs. `src/input` swing gesture. `src/game` round rules, scoring, saving. `src/bot` test golfer.
`src/render` canvas drawing. `src/ui` DOM controls and sheets. `src/audio`. `src/main.ts` wiring.

## How to run
Git and Node exist only in WSL. From PowerShell, with WT as a /mnt/c/... path:
- Check: `wsl -e bash -lc "cd '<WT>' && npm run -s check"` (type check, seconds)
- One test file: `wsl -e bash -lc "cd '<WT>' && npx vitest run src/gen/hole.test.ts"`
- Tests: `npm test` (type check + all tests; rounds run it, you don't)
- Build: `wsl -e bash -lc "cd '<WT>' && npm run -s build"` (run it if you touched index.html, vite config or main.ts)
- Git: `wsl -e git -C '<WT>' ...`
- Before phase 1 merges there is no package.json; the commands above then do not apply.
- New dependency: avoid. If truly needed (dev only), `npm install -D <pkg>` in WSL and commit the lockfile.

## Rules
- **One hand, always** (DESIGN.md pillar 1 and section 4.1): every interactive control in the
  bottom 45% of a portrait screen, at least 48 CSS px, single touch, nothing time-critical.
  Register controls in `src/ui/layout.ts` so the thumb-zone test covers them.
- `gen`, `sim`, `input`, `game`, `bot` are pure: no DOM, no canvas, no `Math.random`, no
  `Date.now` inside logic. Randomness comes from the seeded Rng in `src/core/rng.ts`.
- Units are yards (height too); putts are shown in feet. Angles are radians in code.
- Every tunable number lives in its area's tuning file (`src/<area>/tuning.ts`, colours in
  `src/render/palette.ts`) with a one-line comment. No magic numbers in logic.
- Tests sit beside the code as `*.test.ts`. Keep each test file under about 10 seconds.
- Look: natural and slightly desaturated, soft shadows, no outlines, nothing cartoonish (8.1).
- First playable, not perfect: finish the task's list, skip gold-plating, note rough edges in
  your report under Unsure.

## Hot spots
- `src/core/types.ts`: shared contracts. Add fields or types; never rename or remove. Put types
  only one area uses in that area.
- `src/main.ts`: wiring only. Put new code in its own file and add one import and one call line.
- `src/ui/layout.ts` and the main stylesheet: add your own entries or blocks; don't reorder others'.
- When a conflict is two additions at one spot, keep both.

## Model guide
- One number in a tuning file or a wording change: haiku low.
- A contained feature or bug with a clear spec: sonnet medium.
- Feel, look, anything the user describes by sensation ("twitchy", "floaty", "ugly"): opus medium.
- A new system or a change across several areas: opus high.

## Lessons
(Newest last, at most 12. The crew retro appends here and folds old lines into the sections above.)
