# Dice Chess · Triple Rush

[Play Triple Rush](https://rush.fortemate.com/) in your browser. Ten rounds, ten chances to find a three-move capture that a player missed in a real game. Race the clock, then replay any solution. Play offline or post a verified score to the global leaderboard.

Triple Rush is independent of [Dice Chess Blitz](https://blitz.fortemate.com/). Each game has its own site, codebase and records.

## Play

**Play** starts a competition run of ten rounds with **10 seconds per round**. **Practice** deals ten fresh puzzles at 5, 10 or 15 seconds per round. Practice and retries stay local and leave all records untouched.

Each of the ten boards has a new roll and a fresh clock. Take the black king with White in exactly three moves. Tap a piece and a target, drag, or use arrow keys and Enter. Matching dice can move one piece multiple times. Any legal winning sequence counts.

A capture earns one point per full millisecond of budget remaining after truncating elapsed time to milliseconds. A 4,250 ms capture in a 10,000 ms round earns 5,750 points. A perfect competition run has a theoretical ceiling of 100,000 points. A miss or a move at or after the deadline earns zero. The game advances after the legal turn ends or time runs out. The 1.15-second result animation costs no playing time.

The first run opens with three queens, bishops or rooks on the dice. All ten rounds sample successively harder bands. The draw favors unused roll combinations within a set. Online runs avoid the last 15 sets issued to this browser within the past hour. Local draws avoid the last 150 boards dealt in this tab. Later starts occasionally sample the full first band. See [the catalog notes](CATALOG.md) for the selection and ranking of 4,000 real missed wins.

## Global leaderboard

Online, **Play** requests a fresh set from the server. After ten rounds the browser sends the moves and time spent on each puzzle for verification if you earned points. Your result stays private until you choose **Post score**, enter a nickname and confirm. If the connection or verification fails, you still get your local score, replays and CSV. Local scores cannot be uploaded later.

- One all-time table ranks each browser profile by its best posted score. The number of kings is shown for context. Equal scores share a place (1, 1, 3).
- **Leaderboard** shows the first 20 entries and your own place even when you are outside the top 20. It shows the points needed to beat the next higher score and your top percentage once there are at least ten players.
- You can edit your nickname or leave the leaderboard. Leaving removes your public record and invalidates earlier runs. Local personal bests survive. Clearing site data or switching browsers loses access to the profile. Remove your entry first if you want to delete it.

### Verification and storage

A Cloudflare Worker deals one puzzle per band and checks the catalog version. It replays every move against a compact graph compiled from the engine at build time, recognizes any legal winning line, enforces the 10-second deadlines and recalculates the total. The server compares the sum of the round times and unscored animations to the elapsed wall time. This catches implausible totals, but individual timings still come from the browser. Long background pauses can make a run ineligible.

D1 stores a hash of the random browser key, the issued set, start time and verified totals. Runs expire for posting one hour after the start. New runs prune expired sessions in batches. The application stores neither raw moves nor IP addresses in D1. A posted record includes the chosen nickname, best score, kings captured and posting time. No login is required.

## Review a run

The report includes the actual time of each attempt, the total time spent playing, and successful captures before each applicable deadline. At 15 seconds, the report also shows which captures fit inside 5 and 10 seconds. That comparison describes the run just played. It cannot predict how someone might play under a shorter clock.

- Select a round to watch your winning line or a solution for a missed puzzle.
- **New run** starts another competition. **New practice** keeps the selected practice clock. Only fresh 10-second Play runs update the personal best on this device.
- **Retry set** repeats the same boards in order with any of the three clocks. Practice never changes a personal best.
- **Save CSV** exports one row per round on this device. Puzzle numbers are local catalog indices. Compare fresh runs separately from practice to avoid measuring memorization.

## Run locally

Use Node.js 26. Run `npm ci --ignore-scripts`, then `npm run check`. Open `dist/Triple-Rush.html` in a browser to play entirely offline. To serve the built game on this computer, run `npm run preview -- --host 127.0.0.1 --port 5275 --strictPort`. Run `npm run test:e2e` with Chrome and Playwright WebKit installed. The tests use a separate loopback port.

The standalone HTML includes the catalog and engine and makes no ranking requests. Vite preview alone supports local play. The browser stores preferences, local records and the online profile key under `fortemate.triple.*`. The online tests use the prebuilt Worker and isolated Miniflare databases. No Cloudflare credentials or production data are required.

## Deployment

[GitHub Actions](https://github.com/fortemate/dicechess-triple/actions/workflows/ci.yml) checks pull requests and pushes to `main`. It validates the puzzle catalog, builds the browser and offline editions, runs Playwright in Chromium and WebKit and checks the Cloudflare configuration.

Before the first deployment, create a dedicated Cloudflare D1 database and apply [the initial migration](migrations/0001_leaderboard.sql) once. Set the repository Actions variable `RUSH_DATABASE_ID` to its UUID. Migrations are separate from CI. The `RANKINGS` binding is independent of Blitz. When the variable is missing, a placeholder allows local testing and production CI stops before deployment.

Only builds from `main` can deploy. The deployment job uses the tested artifact, verifies that the commit is still current, publishes to `rush.fortemate.com` and compares the live HTML, JavaScript and CSS with the build. Only the publish step receives `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The final health check reads both D1 tables without posting a score.

## Credits

Based on [Fortemate Dice Chess Blitz](https://github.com/fortemate/dicechess-blitz/tree/9bd7539d582bfef96c812e52360f02c368fd6b1b), including the board artwork, rules adapter and position analysis. Uses [Dice Chess Engine](https://github.com/fortemate/dicechess-engine) 0.19.3. Code under AGPL-3.0-only. See [LICENSE](LICENSE) and [notices](public/notices.txt).
