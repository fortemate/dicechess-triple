# Regression checks

- Use fixed positions, injected randomness and independent expected outcomes.
  Distinguish winning paths from distinct winning first moves. A single replay proves
  one solution exists. Check all legal branches when asserting shortest length.
- For time boundaries use controlled clocks just before and at expiry. Include late
  input and pending callbacks. Assert what the player can do next. Avoid real sleeps.
- Run a focused Node test such as `node --test tests/catalog.test.ts`. Rebuild before
  browser tests, for example `npm run build && npm run test:e2e -- e2e/booth.spec.ts`.
  Playwright uses the built site on port 5276 in desktop Chromium and touch WebKit.
- For server changes use `npm run check` to build the site before packaging the Worker.
  Keep private inputs and production services out of test fixtures. For extended
  station checks follow BOOTH-TESTING.md.
