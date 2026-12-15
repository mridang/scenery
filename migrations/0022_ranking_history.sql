-- History that is only added to. An answer is an event (a NULL answer takes it
-- back), and each ranking keeps its own scores and the input it was made from.
-- Nothing references movies: removing a film must not remove its history.
-- film_answers and ranking_scores are no longer used; they are copied here and
-- left in place.

CREATE TABLE answer_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  imdb_id     TEXT NOT NULL,
  answer      INTEGER CHECK (answer IN (0, 1, 2)),
  answered_at TEXT NOT NULL
);

-- The latest answer of each film.
CREATE INDEX answer_events_film_idx ON answer_events (imdb_id, id);

CREATE TABLE ranking_runs (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  scorer          TEXT NOT NULL,
  ranked_at       TEXT NOT NULL,
  version         TEXT,
  settings        TEXT,
  answers_through INTEGER,
  input           BLOB
);

-- The latest run of a scorer.
CREATE INDEX ranking_runs_scorer_idx ON ranking_runs (scorer, id);

CREATE TABLE ranking_run_scores (
  run_id  INTEGER NOT NULL REFERENCES ranking_runs (id),
  imdb_id TEXT NOT NULL,
  score   REAL NOT NULL,
  PRIMARY KEY (run_id, imdb_id)
) WITHOUT ROWID;

INSERT INTO answer_events (imdb_id, answer, answered_at)
SELECT imdb_id, answer, answered_at FROM film_answers ORDER BY answered_at, imdb_id;

INSERT INTO ranking_runs (scorer, ranked_at)
SELECT scorer, MAX(ranked_at) FROM ranking_scores GROUP BY scorer;

INSERT INTO ranking_run_scores (run_id, imdb_id, score)
SELECT r.id, s.imdb_id, s.score
  FROM ranking_scores s
  JOIN ranking_runs r ON r.scorer = s.scorer;
