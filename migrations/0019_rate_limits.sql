-- rate_limits: fixed-window counters for the shared rate limiter (`utils/limit`),
-- kept in D1 so every Worker instance counts against the same window. A new
-- table only: no existing row is read, changed or removed.

CREATE TABLE rate_limits (
  key          TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL
);

CREATE INDEX idx_rate_limits_window ON rate_limits (window_start);
