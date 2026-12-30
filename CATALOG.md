# The Triple Rush catalog

Each round draws from a different group of 400 positions. Every puzzle requires all three dice to capture the black king. They come from 4,000 different games in which the recorded player missed that opportunity. Exactly one turn in each game offered a winning capture that the player did not take. A missed opportunity does not tell us what the player saw, why they chose another move or how much time was left.

## Selection

The input is a previously audited sample of games. The selector checks each candidate against the cached whole-game audit and the source position. It requires an error-free audit covering every recorded turn, exactly one miss, a matching turn, side, board and roll, and a shortest capture of three moves. It also excludes known replay inconsistencies. The starting clock must be positive and at most five minutes. Games must last at least eight turns, with the missed win on turn five or later and before the final turn. A turn here means a single player's roll.

Black-to-move positions were normalized to White by reversing the ranks and swapping colors. A board and its left–right mirror count as one layout, even with different dice. This left 5,093 eligible positions. Taking one position per roll combination at a time until reaching 4,000 reduced the most common roll, two bishops and a pawn, to 967 puzzles. The catalog contains 41 distinct roll combinations.

The Dice Chess engine traverses the full legal turn tree of each selected position. A position fails validation if any branch includes promotion, if the shortest capture takes fewer or more than three moves, or if every branch wins. The exported file contains only normalized boards and rolls in DFEN. It contains no player or match identifiers, clocks or game histories.

## Difficulty

The order estimates how hard a solution is to spot. The score used for sorting is independent of the player's time score. It uses two measures of how narrow the solution is.

- Opening difficulty is the base-two logarithm of legal first moves divided by first moves that allow a win.
- Line difficulty is the base-two logarithm of all completed legal sequences divided by winning sequences. A path counts once, regardless of how many choices appeared along it.

For the initial playtest we add opening difficulty, 55% of line difficulty and 0.05 per piece. Each additional distinct face adds 2.5. If no single piece can win by moving three times, add 1. Subtract 3 when a single queen, bishop or rook can win on three matching dice.

The resulting order deliberately brings straightforward routes forward. In round one, 323 positions use three queens, bishops or rooks on the dice. All 400 have a single-piece solution. In the last round, 384 have only one winning line. Only 46 puzzles in the entire set use three distinct faces. The hardest puzzle can still be a two-face roll with just one narrow route.

| Round | Identical dice | Two faces | Three faces | One winning line | Mean legal first moves |
| ----- | -------------: | --------: | ----------: | ---------------: | ---------------------: |
| 1     |            400 |         0 |           0 |              169 |                    4.5 |
| 2     |            400 |         0 |           0 |              240 |                    5.8 |
| 3     |            398 |         2 |           0 |              226 |                    6.6 |
| 4     |            216 |       184 |           0 |              210 |                    5.4 |
| 5     |             29 |       368 |           3 |              143 |                    6.6 |
| 6     |              0 |       398 |           2 |              131 |                    9.9 |
| 7     |              0 |       393 |           7 |              132 |                   12.5 |
| 8     |              0 |       394 |           6 |              156 |                   14.2 |
| 9     |              0 |       382 |          18 |              310 |                   14.5 |
| 10    |              0 |       390 |          10 |              384 |                   16.3 |

These are structural estimates. A player may spot a familiar pattern faster than a lower-ranked one. Compare solve times and timeout rates across rounds before changing the weights.

## Verification

Run `node --test tests/catalog.test.ts` to check the checked-in catalog, including legal trees and difficulty order. No private inputs are needed.

Maintainers can rebuild the catalog from the original audit snapshot. Keep the snapshot outside the repository. From the directory containing `valid48.json`, `audit48-0.json` through `audit48-5.json`, `source48.tsv` and `ep-reject.json`, run the selector by its absolute path.

```sh
node /path/to/dicechess-triple/scripts/catalog.ts
```

The selector reads these fixed filenames from the working directory and writes `src/catalog.json` in the project that contains the script. The same snapshot produces the same catalog. The public file alone cannot prove the one-miss history of a game.
