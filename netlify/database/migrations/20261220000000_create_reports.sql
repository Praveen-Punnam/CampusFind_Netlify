CREATE TABLE IF NOT EXISTS reports (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('Lost','Found')),
  name VARCHAR(100) NOT NULL,
  category VARCHAR(50) NOT NULL,
  event_date DATE NOT NULL,
  location VARCHAR(120) NOT NULL,
  collection_point VARCHAR(120) NOT NULL DEFAULT '',
  description VARCHAR(400) NOT NULL DEFAULT '',
  photo BYTEA,
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Collected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (kind <> 'Found' OR (photo IS NOT NULL AND length(collection_point) > 0)),
  CHECK (photo IS NULL OR octet_length(photo) <= 1000000)
);
CREATE INDEX IF NOT EXISTS reports_status_kind_id ON reports(status,kind,id DESC);
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  bucket BIGINT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (key,bucket)
);
