ALTER TABLE sessions ADD COLUMN puzzles TEXT;

CREATE TABLE puzzle_records (
  dfen TEXT PRIMARY KEY,
  player TEXT NOT NULL REFERENCES leaderboard(player) ON DELETE CASCADE,
  ms INTEGER NOT NULL CHECK (ms BETWEEN 1 AND 9999)
) STRICT;

CREATE INDEX puzzle_records_player ON puzzle_records(player);
