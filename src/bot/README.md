Bot golfer used by tests (pure).

- `bot.ts`: `planShot` (suggestShot aim and club, power sized to distance, small noise-free search over aim, power and club around hazards, near the pin and on the green), `playHole`, `playCourse`. Swings with tempo 1 and no shape.
- `bot.test.ts`: plays COURSE_SEEDS x HOLES_PER_COURSE holes (360), prints a score table and the worst holes, and fails on any hole over par + 2, any layout-forced penalty, or any impossible ball state.
- `tuning.ts`: sample size and search grids.
