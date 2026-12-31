# Offline booth endurance test

Build once with `npm run build`. The test opens `dist/Triple-Rush.html` in a fresh offline browser context. It uses installed Chrome when available, with Playwright Chromium as a fallback. For a machine without Chrome, run `npx --no-install playwright install chromium` before disconnecting.

```sh
# Two visitors on one screen. Let one clock expire.
node scripts/booth-soak.mjs --runs 2 --timeout

# One hour, with a second window mirroring the station.
mkdir -p .tmp
node scripts/booth-soak.mjs --spectator --timeout > .tmp/booth.log
```

The default duration is 60 minutes. The test finishes the current visitor before stopping. Use either `--minutes N` or `--runs N` to change the stopping condition. Both views default to 1920 × 1080 CSS pixels. Pass `--width 1280 --height 720` to check the available space at 150% scaling on a 1080p screen.

Each visitor plays all ten rounds. The script reads the displayed board and dice, solves the position with the engine and clicks each move. With `--timeout` it leaves the first visitor's final position untouched. It alternates **Next player** with the automatic return and checks for repeated puzzles within one catalog cycle, incorrect standings, viewport overflow, console errors and network requests. There is no clock acceleration.

Each line of output is JSON. Visitor rows include animation frame intervals during play, in player and then spectator order. These measure requestAnimationFrame callbacks while the play screen is visible, including pauses between rounds. They do not measure display refreshes or GPU throughput. Memory samples measure Chromium's shared JavaScript heap and DOM counters after handoff. The script forces garbage collection only at checkpoints. The last line reports completed visits, captures and elapsed time.

## Check the QR code at the venue

Open the standalone file with the station offline. Scan **Play on your phone** from the queue using a phone with mobile data. Check that the camera shows exactly `https://rush.fortemate.com/` and opens a fresh game. Repeat on the spectator display during a run. The code should stay still while the score changes and remain visible when the next visitor takes over.
