# Event station

- Start the three-minute visit at Play, including name entry and replays. A visitor has
  45 seconds to start a run. Recheck the deadline on input after sleep. Neither a dialog
  nor activity may extend the visit. Cancel pending callbacks when handing off.
- In `src/booth-store.ts`, reserve all ten positions at run start. Exhaust the catalog
  before repeating. The local top five and puzzle times reset at local midnight.
  Keep the draw history across days and fall back to memory when storage fails.
- Save a completed run once, before the final feedback animation. The hard deadline can
  interrupt feedback. Discard unfinished results. Keep the station off the leaderboard API.
- One player window owns input, time and sound. Return both screens to the demo together.
  A blocked or closed spectator must leave the player in control. The QR code carries
  only the public game URL.
