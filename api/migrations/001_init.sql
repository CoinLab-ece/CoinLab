CREATE TABLE users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  totp_secret TEXT,
  totp_enabled BOOLEAN NOT NULL DEFAULT false,
  kyc_status TEXT NOT NULL DEFAULT 'none' CHECK (kyc_status IN ('none', 'pending', 'approved', 'rejected')),
  frozen BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE login_challenges (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE kyc_requests (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  birth_date DATE NOT NULL,
  address_line TEXT NOT NULL,
  postcode TEXT NOT NULL,
  city TEXT NOT NULL,
  country TEXT NOT NULL,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('cni', 'passeport')),
  doc_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES users (id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ledger_accounts (
  id BIGSERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES users (id),
  asset TEXT NOT NULL CHECK (asset IN ('EUR', 'BTC', 'ETH', 'SOL')),
  kind TEXT NOT NULL CHECK (kind IN ('user', 'house', 'fees', 'external')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ledger_tx (
  id UUID PRIMARY KEY,
  kind TEXT NOT NULL,
  ref TEXT,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ledger_lines (
  id BIGSERIAL PRIMARY KEY,
  tx_id UUID NOT NULL REFERENCES ledger_tx (id),
  account_id BIGINT NOT NULL REFERENCES ledger_accounts (id),
  asset TEXT NOT NULL CHECK (asset IN ('EUR', 'BTC', 'ETH', 'SOL')),
  debit BIGINT NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit BIGINT NOT NULL DEFAULT 0 CHECK (credit >= 0),
  CHECK (debit = 0 OR credit = 0),
  CHECK (debit > 0 OR credit > 0)
);

CREATE INDEX ledger_lines_account_idx ON ledger_lines (account_id);
CREATE INDEX ledger_lines_tx_idx ON ledger_lines (tx_id);

CREATE TABLE quotes (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id),
  side TEXT NOT NULL CHECK (side IN ('buy', 'sell')),
  asset TEXT NOT NULL CHECK (asset IN ('BTC', 'ETH', 'SOL')),
  price_cents BIGINT NOT NULL CHECK (price_cents > 0),
  cash_eur BIGINT NOT NULL CHECK (cash_eur > 0),
  fee_eur BIGINT NOT NULL CHECK (fee_eur >= 0),
  crypto_amount BIGINT NOT NULL CHECK (crypto_amount > 0),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'used', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE trades (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id),
  side TEXT NOT NULL CHECK (side IN ('buy', 'sell')),
  asset TEXT NOT NULL CHECK (asset IN ('BTC', 'ETH', 'SOL')),
  crypto_amount BIGINT NOT NULL CHECK (crypto_amount > 0),
  cash_eur BIGINT NOT NULL CHECK (cash_eur > 0),
  fee_eur BIGINT NOT NULL CHECK (fee_eur >= 0),
  price_cents BIGINT NOT NULL CHECK (price_cents > 0),
  ledger_tx_id UUID NOT NULL REFERENCES ledger_tx (id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX trades_user_idx ON trades (user_id, created_at);

CREATE TABLE deposits (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  status TEXT NOT NULL CHECK (status IN ('pending', 'completed', 'failed')),
  provider TEXT NOT NULL CHECK (provider IN ('stripe', 'dev')),
  stripe_session_id TEXT UNIQUE,
  stripe_payment_intent TEXT,
  ledger_tx_id UUID REFERENCES ledger_tx (id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE stripe_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE price_cache (
  asset TEXT PRIMARY KEY CHECK (asset IN ('BTC', 'ETH', 'SOL')),
  price_cents BIGINT NOT NULL CHECK (price_cents > 0),
  source TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE candles (
  asset TEXT NOT NULL CHECK (asset IN ('BTC', 'ETH', 'SOL')),
  interval TEXT NOT NULL,
  open_time TIMESTAMPTZ NOT NULL,
  open_cents BIGINT NOT NULL,
  high_cents BIGINT NOT NULL,
  low_cents BIGINT NOT NULL,
  close_cents BIGINT NOT NULL,
  PRIMARY KEY (asset, interval, open_time)
);

CREATE TABLE alerts (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id),
  asset TEXT NOT NULL CHECK (asset IN ('BTC', 'ETH', 'SOL')),
  direction TEXT NOT NULL CHECK (direction IN ('above', 'below')),
  threshold_cents BIGINT NOT NULL CHECK (threshold_cents > 0),
  active BOOLEAN NOT NULL DEFAULT true,
  triggered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX alerts_active_idx ON alerts (asset) WHERE active = true;

CREATE TABLE notifications (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

INSERT INTO ledger_accounts (code, asset, kind) VALUES
  ('external:stripe:EUR', 'EUR', 'external'),
  ('house:EUR', 'EUR', 'house'),
  ('fees:EUR', 'EUR', 'fees'),
  ('house:BTC', 'BTC', 'house'),
  ('house:ETH', 'ETH', 'house'),
  ('house:SOL', 'SOL', 'house');
