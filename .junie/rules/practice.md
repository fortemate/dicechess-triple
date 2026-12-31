# Untimed practice

- Keep `src/practice.ts` independent of competition clocks, scores, records and network calls.
  Advance only on request. After ten puzzles start another difficulty wave.
- Undo restores the previous board and die. Hint follows a winning continuation from the
  current board. When none exists, let the player undo. Solution starts at the opening.
- Pause elapsed time while hidden, showing a hint or demonstrating a solution. Overlapping
  pauses must count only once. Show time after solving or in the recap.
- A viewed solution stays viewed even after Try yourself. Only independent and assisted
  solves contribute to fastest and average times. Preserve a skipped puzzle in the recap.
