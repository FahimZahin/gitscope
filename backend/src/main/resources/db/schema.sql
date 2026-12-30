CREATE TABLE IF NOT EXISTS gitscope_users (
    github_id BIGINT PRIMARY KEY CHECK (github_id > 0),
    username VARCHAR(39) NOT NULL,
    display_name VARCHAR(120) NOT NULL,
    avatar_url VARCHAR(2048),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS gitscope_saved_profiles (
    owner_id BIGINT NOT NULL REFERENCES gitscope_users(github_id) ON DELETE CASCADE,
    username_key VARCHAR(39) NOT NULL,
    username VARCHAR(39) NOT NULL,
    display_name VARCHAR(120) NOT NULL,
    avatar_url VARCHAR(2048),
    saved_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (owner_id, username_key),
    CHECK (username_key = lower(username COLLATE "C"))
);

CREATE INDEX IF NOT EXISTS gitscope_saved_profiles_recent
    ON gitscope_saved_profiles (owner_id, saved_at DESC);

CREATE TABLE IF NOT EXISTS gitscope_analytics_history (
    owner_id BIGINT NOT NULL REFERENCES gitscope_users(github_id) ON DELETE CASCADE,
    username_key VARCHAR(39) NOT NULL,
    username VARCHAR(39) NOT NULL,
    snapshot_day DATE NOT NULL,
    captured_at TIMESTAMPTZ NOT NULL,
    followers INTEGER NOT NULL CHECK (followers >= 0),
    following INTEGER NOT NULL CHECK (following >= 0),
    public_repos INTEGER NOT NULL CHECK (public_repos >= 0),
    public_gists INTEGER NOT NULL CHECK (public_gists >= 0),
    total_stars BIGINT CHECK (total_stars >= 0),
    total_forks BIGINT CHECK (total_forks >= 0),
    PRIMARY KEY (owner_id, username_key, snapshot_day),
    CHECK (username_key = lower(username COLLATE "C")),
    CHECK ((total_stars IS NULL) = (total_forks IS NULL))
);

CREATE TABLE IF NOT EXISTS gitscope_repository_watch (
    id BIGSERIAL PRIMARY KEY,
    owner_id BIGINT NOT NULL REFERENCES gitscope_users(github_id) ON DELETE CASCADE,
    username_key VARCHAR(39) NOT NULL,
    repository_id BIGINT NOT NULL CHECK (repository_id > 0),
    repository_name VARCHAR(100) NOT NULL,
    stars INTEGER NOT NULL CHECK (stars >= 0),
    forks INTEGER NOT NULL CHECK (forks >= 0),
    open_items INTEGER CHECK (open_items >= 0),
    pushed_at TIMESTAMPTZ,
    archived BOOLEAN NOT NULL,
    checked_at TIMESTAMPTZ NOT NULL,
    UNIQUE (owner_id, username_key, repository_id),
    UNIQUE (owner_id, id)
);

CREATE TABLE IF NOT EXISTS gitscope_repository_alert (
    id BIGSERIAL PRIMARY KEY,
    owner_id BIGINT NOT NULL,
    watch_id BIGINT NOT NULL,
    message VARCHAR(600) NOT NULL,
    observed_at TIMESTAMPTZ NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    FOREIGN KEY (owner_id, watch_id) REFERENCES gitscope_repository_watch(owner_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS gitscope_repository_alert_recent
    ON gitscope_repository_alert(owner_id, observed_at DESC, id DESC);

-- Phase 26: existing watches remain manual until their owner opts in.
ALTER TABLE gitscope_repository_watch ADD COLUMN IF NOT EXISTS automatic BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE gitscope_repository_watch ADD COLUMN IF NOT EXISTS last_scheduled_attempt_at TIMESTAMPTZ;

-- Phase 28: replay history for accepted webhook deliveries, without storing payloads.
CREATE TABLE IF NOT EXISTS gitscope_webhook_receipt (
    id BIGSERIAL PRIMARY KEY,
    owner_id BIGINT NOT NULL REFERENCES gitscope_users(github_id) ON DELETE CASCADE,
    delivery_id VARCHAR(36) NOT NULL,
    payload_digest CHAR(64) NOT NULL,
    UNIQUE (owner_id, delivery_id),
    UNIQUE (owner_id, payload_digest)
);
CREATE INDEX IF NOT EXISTS gitscope_webhook_receipt_recent
    ON gitscope_webhook_receipt(owner_id, id DESC);
