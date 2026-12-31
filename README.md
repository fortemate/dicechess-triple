# Dice Chess · Triple Rush

[Play Triple Rush](https://rush.fortemate.com/) in your browser. Ten rounds, ten chances to find a three-move capture that a player missed in a real game. Race the clock, then replay any solution. Play offline or post a verified score to the global leaderboard.

Triple Rush is independent of [Dice Chess Blitz](https://blitz.fortemate.com/). Each game has its own site, codebase and records.

## Play

**Play** starts a competition run of ten rounds with **10 seconds per round**. **Practice** lets you solve at your own pace, with no deadline or score.

Each of the ten boards has a new roll and a fresh clock. Take the black king with White in exactly three moves. Tap a piece and a target, drag, or use arrow keys and Enter. Matching dice can move one piece multiple times. Any legal winning sequence counts.

A capture earns one point per full millisecond of budget remaining after truncating elapsed time to milliseconds. A 4,250 ms capture in a 10,000 ms round earns 5,750 points. A perfect competition run has a theoretical ceiling of 100,000 points. A miss or a move at or after the deadline earns zero. The game advances after the legal turn ends or time runs out. The 1.15-second result animation costs no playing time.

The first run opens with three queens, bishops or rooks on the dice. All ten rounds sample successively harder bands. The draw favors unused roll combinations within a set. Online runs avoid the last 15 sets issued to this browser within the past hour. Local draws avoid the last 150 boards dealt in this tab. Later starts occasionally sample the full first band. See [the catalog notes](CATALOG.md) for the selection and ranking of 4,000 real missed wins.

Select **Enter fullscreen** beside the sound button to expand the entire game. Use the same button to exit. Fullscreen stays on across rounds, practice and results. The spectator window has its own control. Embedded games use the host’s control, and browsers without fullscreen support hide the button.

## Learn the first capture

Watch the welcome screen or choose **How to play → Try three moves without a timer**. The first example shows how three matching dice let the same rook move three times. Select the indicated rook and destination, drag it or follow the guided keyboard focus with Enter. The example uses its own board and does not reserve puzzles, start the clock or change any records. Press Escape or Play to leave at any time. An idle example resets after 30 seconds.

## Install and play offline

Open [Triple Rush](https://rush.fortemate.com/) and choose **How to play → Install & play offline**. Use **Install Triple Rush** where offered or your browser’s install menu. In Safari on iPhone, choose **Share → Add to Home Screen**. Open the installed app online once and check for **Ready to play offline** before disconnecting. On iPhone, the installed app can have a separate profile, preferences and local best. Keep your original Safari profile to manage its posted scores.

Play and Practice work offline. Only online runs can be verified and posted. No profile keys or scores are copied between sites. The hosted app caches only its versioned game files. An update waits for open games to close and never reloads a live round. Browser storage can be cleared or evicted. For an event without a connection, keep a copy of the [standalone HTML](https://rush.fortemate.com/Triple-Rush.html).

The portable HTML and the embedded itch.io edition do not register a service worker. The installation guide stays out of Booth mode. Run `node scripts/icons.mjs` to regenerate the app icons from the title stopwatch with Chrome installed.

## Practice

Choose **Practice** to start with a random puzzle from the easiest band. Each set of ten gets progressively harder. Choose **Next puzzle** when you’re ready, even if you haven’t solved the current one. After the tenth puzzle, a fresh wave starts. Continue for as long as you like.

- **Undo** takes back one move and restores its die. You can step all the way back to the start.
- **Hint** draws an arrow for one winning move from your current board. If you have already lost the chance to win, undo a move and try again. Tap Hint again to hide the arrow.
- **Solution** shows one complete capture from the opening. Pause or step through the moves, then choose **Try yourself** to replay the same puzzle. With reduced motion enabled, playback waits for you to start it.
- **Finish** opens a recap of every puzzle. Select a row to replay your capture or see a solution. The report separates independent solves, solves with hints, viewed solutions and skipped puzzles. Solving after a demonstration stays in the viewed group.

Time is shown only after a solve or in the recap. The clock pauses while a hint or demonstration is visible and while the tab is hidden. Average and best times include solves with or without hints and exclude viewed or skipped puzzles. Practice is local, works offline and leaves all records untouched.

## Booth mode

Select **Booth mode → Play on one screen**. The welcome screen has one Play button and the station’s top five for today. This also works from the downloaded [standalone HTML](https://rush.fortemate.com/Triple-Rush.html) with the network disconnected. Use one player window per station.

For two screens, choose **Booth mode → Open spectator screen**. Move the new window to the second display and use its fullscreen control. The audience sees the board, dice, timer, score, gap to first place and station standings. Only the player window handles moves and sound. No sign-in or connection between devices is needed. The display also works with the offline HTML. If the browser blocks pop-ups, allow one for this page or keep playing on the laptop. Closing the display leaves the game running. Reopen it from the welcome screen.

Visitors can scan **Play on your phone** below the top five. The QR code stays in place on the spectator display throughout the run. On the player screen it appears at welcome and after the run when the window is at least 960 × 580 CSS pixels. The code is built into both editions and opens [Triple Rush](https://rush.fortemate.com/) without a nickname, score or session ID. Only the phone needs a connection to load the site.

- Press **Play**, leave the nickname blank for a guest number or enter a name to show at the booth, then choose **Start run**. Use different nicknames for different people. Play ten rounds of ten seconds each.
- Every visitor gets a fresh draw, including the first puzzle. The station draws once from each difficulty band and deals all 4,000 positions before starting another cycle. Starting a run reserves all ten, even if the player leaves early.
- The station keeps each nickname’s highest positive score in a local top five and the fastest eligible time for each puzzle. Equal scores keep arrival order. Both boards reset at local midnight, based on the finish date. The puzzle rotation continues across days.
- Each visit lasts **at most three minutes from Play**, including nickname entry, all ten rounds and replays. Start within 45 seconds of pressing Play. At the deadline the booth closes any exit prompt and returns both screens to the demo. Completed scores stay on the board. Unfinished runs earn no records.
- Review a round or choose **Next player**. The welcome screen returns after ten idle seconds on the results screen. Selecting a replay renews that countdown up to the visit deadline. Moving the pointer alone does not. A hidden player tab or an abandoned exit prompt ends an unfinished run after ten seconds. Entry and settings dialogs close after 30 seconds of inactivity and the guide after 60.
- **Booth mode → Exit booth mode** returns to solo play. Reloading also returns to solo play. Scores and draw history survive in browser storage when available. With storage blocked, keep the tab open. Booth mode never sends runs to the API or changes a personal best.

For an unattended rehearsal with simulated visitors, use the [offline endurance test](BOOTH-TESTING.md). It checks both windows, standings, handoffs, puzzle rotation, frame timing and retained memory.

## Global leaderboard

Online, **Play** requests a fresh set from the server. After ten rounds the browser sends the moves and time spent on each puzzle for verification if you earned points. Your result stays private until you choose **Post score**, enter a nickname and confirm. If the connection or verification fails, you still get your local score, replays and CSV. Local scores cannot be uploaded later.

- One all-time table ranks each browser profile by its best posted score. The number of kings is shown for context. Equal scores share a place (1, 1, 3).
- **Leaderboard** shows the first 20 entries and your own place even when you are outside the top 20. It shows the points needed to beat the next higher score and your top percentage once there are at least ten players.
- You can edit your nickname or leave the leaderboard. Leaving removes your public record and invalidates earlier runs. Local personal bests survive. Clearing site data or switching browsers loses access to the profile. Remove your entry first if you want to delete it.

### Puzzle records

The crown beside the round number shows the fastest posted capture for that position and dice at the start of your run. Beat it to see the time you saved. This comparison fits in the normal 1.15-second pause. The game makes no requests between boards.

**Post score** enters your verified captures under your nickname, even if your total falls short of your personal best. The first posted time sets a benchmark. Only a strictly faster capture replaces it. A faster player can still get there before you post. Crowns in the final report show the records you hold for those times when the server responds. Select a round to see the holder and time. Renaming updates your records. Leaving clears them and opens those positions to new benchmarks.

Captures under three seconds, five consecutive captures, a perfect ten and a new personal best have distinct cues. These effects never change your points. The speaker button silences all sounds, including the last three ticks of each round. The animation respects reduced motion.

### Verification and storage

A Cloudflare Worker deals one puzzle per band and checks the catalog version. It replays every move against a compact graph compiled from the engine at build time, recognizes any legal winning line, enforces the 10-second deadlines and recalculates the total. The server compares the sum of the round times and unscored animations to the elapsed wall time. This catches implausible totals, but individual timings still come from the browser. Long background pauses can make a run ineligible.

D1 stores a hash of the random browser key, the issued set, start time, verified totals and eligible capture times for that session. Captures under 300 ms for all three moves are excluded from puzzle records as a basic timing check. Scoring is unchanged. Sessions expire for posting one hour after the start. New runs prune expired sessions in batches. The application stores neither raw moves nor IP addresses in D1.

Posting shares the chosen nickname, best score, kings captured and posting time. The current client also opts the run into puzzle records. Each position and dice roll (DFEN) has at most one public record, with its time in milliseconds and a reference to the holder. D1 updates it conditionally in the same transaction that claims the nickname. No login is required.

## Review a run

The report includes the actual time of each attempt, the total time spent playing, and successful captures before each applicable deadline. At 15 seconds, the report also shows which captures fit inside 5 and 10 seconds. That comparison describes the run just played. It cannot predict how someone might play under a shorter clock.

- Select a round to watch your winning line or a solution for a missed puzzle.
- **New run** starts another competition. Only fresh 10-second Play runs update the personal best on this device.
- **Retry set** repeats the same boards in order with a 5, 10 or 15 second clock. Timed retries stay local and leave all records untouched.
- **Save CSV** exports one row per round on this device. Puzzle numbers are local catalog indices. Timed retries keep the existing `practice` label in CSV files for compatibility.

## Run locally

Use Node.js 26. Run `npm ci --ignore-scripts`, then `npm run check`. Open `dist/Triple-Rush.html` in a browser to play entirely offline. To serve the built game on this computer, run `npm run preview -- --host 127.0.0.1 --port 5275 --strictPort`. Run `npm run test:e2e` with Chrome and Playwright WebKit installed. The tests use a separate loopback port.

The standalone HTML includes the catalog and engine and makes no ranking requests. Vite preview alone supports local play. The browser stores preferences, local records and the online profile key under `fortemate.triple.*`. The online tests use the prebuilt Worker and isolated Miniflare databases. No Cloudflare credentials or production data are required.

## Deployment

[GitHub Actions](https://github.com/fortemate/dicechess-triple/actions/workflows/ci.yml) checks pull requests and pushes to `main`. It validates the puzzle catalog, builds the browser and offline editions, runs Playwright in Chromium and WebKit and checks the Cloudflare configuration.

For a fresh deployment, create a dedicated Cloudflare D1 database and apply [0001](migrations/0001_leaderboard.sql) followed by [0002](migrations/0002_puzzle_records.sql). For an existing leaderboard, apply only 0002 once before deploying the new Worker. It preserves current scores. Historical totals cannot be used to reconstruct puzzle times.

Set the repository Actions variable `RUSH_DATABASE_ID` to the database UUID. Migrations are separate from CI. The `RANKINGS` binding is independent of Blitz. When the variable is missing, a placeholder allows local testing and production CI stops before deployment.

Only builds from `main` can deploy. The deployment job uses the tested artifact, verifies that the commit is still current, publishes to `rush.fortemate.com` and compares the live HTML, JavaScript and CSS with the build. Only the publish step receives `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The final health check reads the ranking schema without posting a score.

## Credits

[How we checked AI-assisted work](AI_SHOWCASE.md) follows three changes from board rendering to the final score, with a puzzle you can verify locally.

Wood, capture and crown sound effects were generated with ElevenLabs, trimmed and levelled for Triple Rush. Both editions embed the clips and play them locally with Web Audio.

Based on [Fortemate Dice Chess Blitz](https://github.com/fortemate/dicechess-blitz/tree/9bd7539d582bfef96c812e52360f02c368fd6b1b), including the board artwork, rules adapter and position analysis. Uses [Dice Chess Engine](https://github.com/fortemate/dicechess-engine) 0.19.3. Code under AGPL-3.0-only. See [LICENSE](LICENSE) and [notices](public/notices.txt).
