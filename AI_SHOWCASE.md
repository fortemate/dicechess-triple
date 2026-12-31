# How we checked AI-assisted work in Triple Rush

A player rolls three queens. The first queen move spends one die. Which die disappears?
Does the same queen still have a legal move? If the last capture happens just before the
station resets, will the next visitor see the new score?

These questions led to three different checks. Junie Local helped with rendering and
the analysis we inherited from Blitz. CodeRabbit caught a timing problem during review.
The game itself uses the Dice Chess engine and works offline.

## Three matching dice, one visible change

In [PR #8](https://github.com/fortemate/dicechess-triple/pull/8), Junie Local drafted a
refactor of the board and dice renderer. With identical dice, a player should see the
leftmost unused copy spent first. A die with no legal move also needs to look different
from one already spent.

During review we simplified the counting logic and the arguments passed to each square.
We also completed the checks for interrupted drags. The [renderer](src/view.ts) matches
remaining copies from the right, which leaves spent dice on the left.

We compared **224 board and dice states per browser** against the previous renderer in
Chrome and WebKit. That comparison checked what the player would see across the refactor.
It could still preserve an old mistake. For puzzle answers we needed a separate check.

## Four ways to win, two ways to start

In [Dice Chess Blitz](https://github.com/fortemate/dicechess-blitz/blob/main/AI_SHOWCASE.md#five-wins-three-starts-one-best-move),
we asked JetBrains Junie CLI with a local Qwen model to count wins and distinguish their
first moves. We corrected an import, combined tree traversals and checked the result by
playing out the moves. Triple Rush reuses that
[Blitz analyzer](https://github.com/fortemate/dicechess-blitz/blob/9bd7539d582bfef96c812e52360f02c368fd6b1b/scripts/analyze.ts)
[unchanged](scripts/analyze.ts).

The [selector](scripts/catalog.ts) chooses positions from an audited pool of real games.
Our [ranking code](scripts/rank.ts) then uses the analyzer to check that the shortest
capture takes three moves and estimate difficulty. Choosing the games and setting the
difficulty weights were separate design decisions.

Consider this opening from the [catalog](CATALOG.md). White has a queen on e2 and three
queen dice. Black's king is on b8. Five first moves are legal. Only two lead to a win.

| First move | Winning continuations        |
| ---------- | ---------------------------- |
| e2 → c4    | c4 → b5 → b8 or c4 → c7 → b8 |
| e2 → e3    | e3 → a7 → b8 or e3 → b6 → b8 |

All four lines earn credit. Counting four promising openings would overstate the player's
options. Compare the analyzer's counts with the lines obtained by actually moving the
pieces. The analyzer checks destinations against the king's square. The replay checks
whether the king is still on the board after each move.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { analyze } from './scripts/analyze.ts'
import { winningLines } from './src/rules.ts'

const board = '1k2n2r/p1p2pp1/3B4/1p5p/2p1P2P/5P1N/P1PPQP2/1R2K3 w - - 0 1 QQQ'
const { firstMoves, winningStarts, wins, shortest } = analyze(board)
const lines = winningLines(board)
assert.deepEqual([firstMoves, winningStarts, wins, shortest], [5, 2, 4, 3])
assert.deepEqual(lines.map(line => line.join(' ')).sort(), [
  'e2c4 c4b5 b5b8',
  'e2c4 c4c7 c7b8',
  'e2e3 e3a7 a7b8',
  'e2e3 e3b6 b6b8',
])
console.table(lines)
JS
```

Both methods use the same engine for legal moves. This example checks the counting
logic. Verifying the original missed opportunity requires the private game history.

## Half a second to spare

[CodeRabbit flagged a race in PR #12](https://github.com/fortemate/dicechess-triple/pull/12#discussion_r5109036123).
A visitor could finish round ten just before the three-minute booth deadline.
The game showed the capture immediately but waited 1.15 seconds to save the run.
The station could reset during that animation and lose the score.

The review suggested saving on expiry. We chose to [save once at the end of round ten](https://github.com/fortemate/dicechess-triple/commit/f7f80b296495186568be61a30ee023f82f4851e4)
before starting the animation. Now a reset can interrupt the feedback safely.
The [regression test](e2e/booth.spec.ts) advances a controlled clock by 500 ms after
the final capture and checks the welcome screen, station score and puzzle record.

## Reproduce the checks

Use Node.js 26, Chrome and Playwright WebKit. Install dependencies before running the
example above. These checks cover the current catalog and booth behavior. The historical
renderer comparison is recorded in PR #8.

```sh
npm ci --ignore-scripts
node --test tests/catalog.test.ts
npm run build
npm run test:e2e -- e2e/booth.spec.ts -g 'a final capture just before handoff'
```

We collected these lessons in [AGENTS.md](AGENTS.md), the [Junie playbook](.junie/playbook.md)
and [CodeRabbit review instructions](.coderabbit.yaml) after the work described here.
