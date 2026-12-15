-- The owner's answer on a film (0 skip, 1 maybe, 2 want) and what each scorer
-- last thought of each film. Both are read by their primary key: all answers
-- (one row per answered film) and one scorer's scores.

CREATE TABLE film_answers (
  imdb_id     TEXT PRIMARY KEY REFERENCES movies (imdb_id) ON DELETE CASCADE,
  answer      INTEGER NOT NULL CHECK (answer IN (0, 1, 2)),
  answered_at TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE ranking_scores (
  scorer    TEXT NOT NULL,
  imdb_id   TEXT NOT NULL REFERENCES movies (imdb_id) ON DELETE CASCADE,
  score     REAL NOT NULL,
  ranked_at TEXT NOT NULL,
  PRIMARY KEY (scorer, imdb_id)
) WITHOUT ROWID;
