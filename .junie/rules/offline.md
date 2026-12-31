# Offline and embedded editions

- Keep Play and Practice usable without a connection. Recover from verification failures
  locally. Never queue offline runs for later publication.
- Cache only the versioned game files listed by `scripts/pwa.mjs`. Bypass the API,
  authorization headers, partial requests and downloads. Keep caches scoped to this game.
  A partial install must leave the previous version usable. Let open games finish on it.
- Keep `dist/Triple-Rush.html` self-contained, including audio, fonts and notices.
  The portable file and embedded edition skip service worker registration.
- Keep the install guide out of Booth mode. Show fullscreen only where supported.
  Embedded players use the host control. Exiting fullscreen must preserve the board.
