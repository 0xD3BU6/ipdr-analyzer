-- IPDR Analyzer :: core schema
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ── Cases & provenance ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cases (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          TEXT NOT NULL,
  crime_no      TEXT,
  description   TEXT,
  created_by    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Every imported file is evidence: hash it, keep the raw header block.
CREATE TABLE IF NOT EXISTS source_files (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  case_id       BIGINT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  filename      TEXT NOT NULL,
  sha256        TEXT NOT NULL,
  byte_size     BIGINT NOT NULL,
  operator      TEXT,
  parser        TEXT NOT NULL,
  target_msisdn TEXT,
  period_start  TIMESTAMPTZ,
  period_end    TIMESTAMPTZ,
  preamble      TEXT,
  row_count     INTEGER DEFAULT 0,
  rejected_count INTEGER DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'pending',
  error         TEXT,
  imported_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (case_id, sha256)
);

-- ── Cell tower directory (accumulates across every case) ────────────
CREATE TABLE IF NOT EXISTS cells (
  cgi         TEXT PRIMARY KEY,
  mcc         SMALLINT,
  mnc         SMALLINT,
  lac         INTEGER,
  cell_id     BIGINT,
  lat         DOUBLE PRECISION,
  lon         DOUBLE PRECISION,
  geom        GEOGRAPHY(Point,4326),
  address     TEXT,
  azimuth     SMALLINT,
  circle      TEXT,
  first_seen  TIMESTAMPTZ,
  last_seen   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS cells_geom_idx ON cells USING GIST (geom);

-- ── IP intelligence: dest IP -> who/what/where ──────────────────────
CREATE TABLE IF NOT EXISTS ip_intel (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  network   CIDR NOT NULL,
  org       TEXT,
  app       TEXT,
  category  TEXT,
  country   TEXT,
  source    TEXT NOT NULL DEFAULT 'seed',  -- seed | officer | asn-feed
  notes     TEXT,
  UNIQUE (network, source)
);
-- inet_ops needed for CIDR containment (>>=) index support
CREATE INDEX IF NOT EXISTS ip_intel_net_idx ON ip_intel USING GIST (network inet_ops);

CREATE TABLE IF NOT EXISTS port_intel (
  port      INTEGER PRIMARY KEY,
  service   TEXT NOT NULL,
  category  TEXT,
  is_voip   BOOLEAN NOT NULL DEFAULT false,
  notes     TEXT
);

-- ── The fact table ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ipdr_events (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY,
  case_id            BIGINT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  file_id            BIGINT NOT NULL REFERENCES source_files(id) ON DELETE CASCADE,

  msisdn             TEXT NOT NULL,
  imei               TEXT,
  imsi               TEXT,

  event_start        TIMESTAMPTZ NOT NULL,
  session_start      TIMESTAMPTZ,
  session_end        TIMESTAMPTZ,
  duration_s         INTEGER,

  uplink_bytes       BIGINT,
  downlink_bytes     BIGINT,

  -- NAT translation tuple: the whole point of IPDR
  src_private_ip     INET,
  src_handset_port   INTEGER,
  src_public_ip      INET,     -- v4 or v6, whichever the TSP populated
  src_public_port    INTEGER,
  dest_ip            INET,
  dest_port          INTEGER,
  ip_version         SMALLINT,

  apn                TEXT,
  gw_ip              INET,
  access_type        TEXT,       -- 2G/4G/5G
  charging_id        TEXT,
  pre_post           TEXT,
  home_circle        TEXT,
  roaming_circle     TEXT,
  is_roaming         BOOLEAN,

  cgi                TEXT,
  lat                DOUBLE PRECISION,
  lon                DOUBLE PRECISION,

  raw                JSONB
) PARTITION BY RANGE (event_start);

-- Default partition catches anything outside declared ranges so ingest never fails.
CREATE TABLE IF NOT EXISTS ipdr_events_default PARTITION OF ipdr_events DEFAULT;

CREATE INDEX IF NOT EXISTS ev_case_time_idx  ON ipdr_events (case_id, event_start);
CREATE INDEX IF NOT EXISTS ev_msisdn_idx     ON ipdr_events (msisdn, event_start);
CREATE INDEX IF NOT EXISTS ev_dest_ip_idx    ON ipdr_events (dest_ip);
CREATE INDEX IF NOT EXISTS ev_dest_port_idx  ON ipdr_events (dest_port);
CREATE INDEX IF NOT EXISTS ev_cgi_idx        ON ipdr_events (cgi);
CREATE INDEX IF NOT EXISTS ev_pubip_idx      ON ipdr_events (src_public_ip, src_public_port);
CREATE INDEX IF NOT EXISTS ev_imei_idx       ON ipdr_events (imei);

-- ── Derived: reconstructed VoIP calls ───────────────────────────────
CREATE TABLE IF NOT EXISTS voip_sessions (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  case_id        BIGINT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  msisdn         TEXT NOT NULL,
  app            TEXT,
  started_at     TIMESTAMPTZ NOT NULL,
  ended_at       TIMESTAMPTZ NOT NULL,
  duration_s     INTEGER NOT NULL,
  packet_count   INTEGER NOT NULL,
  relay_ips      INET[],
  uplink_bytes   BIGINT,
  downlink_bytes BIGINT,
  cgi            TEXT,
  lat            DOUBLE PRECISION,
  lon            DOUBLE PRECISION,
  confidence     TEXT NOT NULL,   -- answered | attempt | signalling
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS voip_case_idx ON voip_sessions (case_id, started_at);

-- ── Chain of custody ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_log (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor      TEXT,
  action     TEXT NOT NULL,
  case_id    BIGINT,
  detail     JSONB,
  at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
