-- Scores and vote counts change in a film's first weeks, so a film is asked
-- again until one refresh has happened 30 days after its release.
-- refresh_due_at is when the next one is due; NULL means the film is finished.
ALTER TABLE tmdb_movies ADD COLUMN refresh_due_at TEXT;

-- Films last asked before day 30 are due at once, the oldest data first.
UPDATE tmdb_movies
SET refresh_due_at = COALESCE(omdb_fetched_at, fetched_at)
WHERE status = 'found'
  AND (
    julianday(release_date) IS NULL
    OR julianday(COALESCE(omdb_fetched_at, fetched_at)) < julianday(release_date, '+30 days')
  );

-- The daily refresh reads only the due films, in due order. Partial: a
-- finished film drops out of the index.
CREATE INDEX tmdb_movies_refresh_due_idx ON tmdb_movies(refresh_due_at)
  WHERE refresh_due_at IS NOT NULL;
