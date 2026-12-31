# Timed runs and verification

- Deal one puzzle from each of ten difficulty bands. Keep the first puzzle random.
  Follow the original turn tree through `src/rules.ts`. Accept every legal winning line,
  including repeated moves by one piece. The review example is only one possible solution.
- Play allows 10,000 ms per round. A capture earns `10000 - floor(elapsedMs)` before
  the deadline. At 9,999 ms it earns one point. At 10,000 ms expiry wins even if a click
  beats the next animation frame. A miss or timeout scores zero. Advance exactly once.
- Keep `src/run.ts` and `worker/replay.ts` consistent. Ready and feedback pauses count
  towards wall time only. Verify against the issued puzzle order and catalog version.
- Only explicit posting publishes verified results. Rank by best total with shared places
  for ties. A strictly faster eligible time can earn a puzzle record even on a weaker run.
  A timed retry stays local and cannot improve a personal best.
