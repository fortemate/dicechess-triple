CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  player TEXT NOT NULL,
  started INTEGER NOT NULL,
  deck TEXT NOT NULL,
  score INTEGER,
  kings INTEGER
) STRICT;

CREATE INDEX sessions_started ON sessions(started);

CREATE INDEX sessions_player_started ON sessions(player, started);

CREATE TABLE leaderboard (
  player TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 16),
  name_key TEXT NOT NULL UNIQUE,
  score INTEGER NOT NULL CHECK (score > 0),
  kings INTEGER NOT NULL,
  posted INTEGER NOT NULL
) STRICT;

CREATE INDEX leaderboard_order ON leaderboard(score DESC, posted, player);
