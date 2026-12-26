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
