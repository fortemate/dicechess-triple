# Dice Chess · Triple Rush

A standalone, local time trial for experienced Dice Chess players. The original [Dice Chess Blitz](https://blitz.fortemate.com/) is a separate game. This prototype has no deployment workflow, server API, telemetry, service worker or online leaderboard.

## Play

Choose **15 seconds** for the first run. Each of the ten boards has a new roll and a fresh clock. Take the black king with White in exactly three moves. Tap a piece and a target, drag, or use arrow keys and Enter. Matching dice can move one piece multiple times. Any legal winning sequence counts.

A capture earns one point per full millisecond of budget remaining after truncating elapsed time to milliseconds. A 4,250 ms capture in a 15,000 ms round earns 10,750 points. A miss or a move at or after the deadline earns zero. The game advances after the legal turn ends or time runs out. The 1.15-second result animation costs no playing time.

The first run opens with three queens, bishops or rooks on the dice. All ten rounds sample successively harder bands. The draw favors unused roll combinations within a set and skips the last 150 dealt boards while this page is open. Later starts occasionally sample the full first band. See [the catalog notes](CATALOG.md) for the selection and ranking of 4,000 real missed wins.

## Calibrate the clock

The report includes the actual time of each attempt, the total time spent playing, and successful captures before each applicable deadline. At 15 seconds, the report also shows which captures fit inside 5 and 10 seconds. That comparison describes the run just played. It cannot predict how someone might play under a shorter clock.

- Select a round to watch your winning line or a solution for a missed puzzle.
- **New run** deals fresh puzzles at the original pace. Scores are local to this browser and origin. Each pace keeps its own best.
- **Retry set** repeats the same boards in order with any of the three clocks. Practice never changes a personal best.
- **Save CSV** exports one row per round on this device. Puzzle numbers are local catalog indices. Compare fresh runs separately from practice to avoid measuring memorization.

## Run locally

Use Node.js 26. Run `npm ci --ignore-scripts`, then `npm run check`. Open `dist/Triple-Rush.html` in a browser to play entirely offline. To serve the built game on this computer, run `npm run preview -- --host 127.0.0.1 --port 5275 --strictPort`. Run `npm run test:e2e` with Chrome and Playwright WebKit installed. The tests use a separate loopback port.

The catalog and engine are included in the offline HTML. No access to private data is needed to play, build or test. Only selected clock, sound preference and local records are stored, under `fortemate.triple.*`.

## Credits

Based on [Fortemate Dice Chess Blitz](https://github.com/fortemate/dicechess-blitz/tree/9bd7539d582bfef96c812e52360f02c368fd6b1b), including the board artwork, rules adapter and position analysis. Uses [Dice Chess Engine](https://github.com/fortemate/dicechess-engine) 0.19.3. Code under AGPL-3.0-only. See [LICENSE](LICENSE) and [notices](public/notices.txt).
