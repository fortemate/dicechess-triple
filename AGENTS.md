# Triple Rush

Read the relevant part of [README.md](README.md) and the closest test before editing.
Keep code, game text, documentation and PRs in English. Use a focused branch and PR.

## Find the owner

- `src/main.ts` connects the screens. Keep game rules in `src/rules.ts` and rendering in
  `src/view.ts`. Preserve touch, drag, keyboard input, reduced motion and both color schemes.
- [Catalog selection](CATALOG.md) uses private audit inputs. Work with the public DFEN strings
  in `src/catalog.json` for tests. Never hand-edit the catalog or commit raw game histories,
  identifiers, credentials, agent logs or generated builds.
- Keep the engine in the browser and the build. The Worker replays issued sets against a
  compiled graph. Check `scripts/version.ts` when changing puzzle order or replay semantics.

## Behavior to preserve

- [Competition](.junie/rules/scoring.md) awards milliseconds left. [Practice](.junie/rules/practice.md)
  has no deadline. Keep retries, hints and walkthroughs out of competitive records.
- [Booth mode](.junie/rules/booth.md) works offline on one screen. Keep the optional
  spectator read-only and the station's standings separate from personal records.
- [Offline play](.junie/rules/offline.md) includes the installed app and portable HTML.
  Preserve existing profiles and scores across upgrades.

## Verify locally

Use Node.js 26. Run `npm ci --ignore-scripts` in a fresh checkout. Run `npm run check`
for formatting, Node tests, type checking, builds, deployment dry run and local Worker tests.
After building, run `npm run test:e2e` with Chrome and Playwright WebKit installed.
See [test guidance](.junie/rules/testing.md) for focused checks. Report commands and any gaps.
Use local Miniflare for D1 checks. Migrations, merging and production changes are separate
maintainer actions.
