package com.fahimzahin.gitscope.persistence;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.sql.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;

@Component
public class AccountStore {
    private static final int LIMIT = 100;
    private final String url;
    private final String user;
    private final String password;

    public AccountStore(@Value("${GITSCOPE_DATABASE_URL:}") String url,
                        @Value("${GITSCOPE_DATABASE_USER:gitscope}") String user,
                        @Value("${GITSCOPE_DATABASE_PASSWORD:}") String password) {
        this.url = url.strip();
        this.user = user;
        this.password = password;
    }

    public boolean enabled() { return !url.isBlank(); }

    @PostConstruct
    public void initialize() {
        if (!enabled()) return;
        if (!url.startsWith("jdbc:postgresql:")) {
            throw new IllegalStateException("GITSCOPE_DATABASE_URL must be a PostgreSQL JDBC URL.");
        }
        try (Connection connection = connect()) {
            connection.setAutoCommit(false);
            try (var statement = connection.createStatement();
                 var input = new ClassPathResource("db/schema.sql").getInputStream()) {
                // Serialize schema initialization if multiple local instances start together.
                statement.execute("SELECT pg_advisory_xact_lock(735184260)");
                String schema = new String(input.readAllBytes(), StandardCharsets.UTF_8);
                for (String sql : schema.split(";")) {
                    if (!sql.isBlank()) statement.execute(sql);
                }
                connection.commit();
            } catch (SQLException | IOException exception) {
                connection.rollback();
                throw exception;
            }
        } catch (SQLException | IOException exception) {
            // Do not include URLs, credentials, SQL parameters or driver exception messages in logs.
            throw new IllegalStateException("GitScope database initialization failed. Check PostgreSQL availability, credentials and schema permissions.");
        }
    }

    Connection connect() throws SQLException {
        if (!enabled()) throw new DatabaseException(503, "PostgreSQL storage is not configured.");
        var properties = new Properties();
        properties.setProperty("user", user);
        properties.setProperty("password", password);
        properties.setProperty("connectTimeout", "5");
        properties.setProperty("socketTimeout", "15");
        return DriverManager.getConnection(url, properties);
    }

    public void recordLogin(long githubId, ProfileSnapshot profile) {
        if (!enabled()) return;
        if (githubId <= 0) throw new IllegalArgumentException("Invalid GitHub account ID.");
        String sql = """
                INSERT INTO gitscope_users (github_id, username, display_name, avatar_url)
                VALUES (?, ?, ?, ?)
                ON CONFLICT (github_id) DO UPDATE SET username = EXCLUDED.username,
                    display_name = EXCLUDED.display_name, avatar_url = EXCLUDED.avatar_url,
                    last_login_at = CURRENT_TIMESTAMP
                """;
        try (var connection = connect(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, githubId);
            statement.setString(2, profile.username());
            statement.setString(3, profile.name());
            statement.setString(4, profile.avatarUrl());
            statement.executeUpdate();
        } catch (SQLException exception) {
            throw unavailable();
        }
    }

    public List<SavedProfile> list(long owner) {
        try (var connection = connect()) {
            return list(connection, owner);
        } catch (SQLException exception) {
            throw unavailable();
        }
    }

    private List<SavedProfile> list(Connection connection, long owner) throws SQLException {
        String sql = """
                SELECT username, display_name, avatar_url, saved_at FROM gitscope_saved_profiles
                WHERE owner_id = ? ORDER BY saved_at DESC, username_key ASC
                """;
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, owner);
            try (var rows = statement.executeQuery()) {
                List<SavedProfile> profiles = new ArrayList<>();
                while (rows.next()) profiles.add(new SavedProfile(rows.getString(1), rows.getString(2),
                        rows.getString(3), rows.getObject(4, java.time.OffsetDateTime.class).toInstant().toString()));
                return List.copyOf(profiles);
            }
        }
    }

    public List<SavedProfile> save(long owner, ProfileSnapshot profile) {
        return mutate(owner, connection -> {
            // Existing bookmarks can be refreshed at the limit. The owner lock serializes writes.
            try (var check = connection.prepareStatement("""
                    SELECT CASE WHEN EXISTS (
                        SELECT 1 FROM gitscope_saved_profiles WHERE owner_id = ? AND username_key = ?
                    ) THEN false ELSE (
                        SELECT count(*) >= ? FROM gitscope_saved_profiles WHERE owner_id = ?
                    ) END
                    """)) {
                check.setLong(1, owner);
                check.setString(2, profile.key());
                check.setInt(3, LIMIT);
                check.setLong(4, owner);
                try (var rows = check.executeQuery()) {
                    rows.next();
                    if (rows.getBoolean(1)) {
                        throw new DatabaseException(409, "You can save up to 100 profiles. Remove one before adding another.");
                    }
                }
            }
            try (var statement = connection.prepareStatement("""
                    INSERT INTO gitscope_saved_profiles (owner_id, username_key, username, display_name, avatar_url)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT (owner_id, username_key) DO UPDATE SET username = EXCLUDED.username,
                        display_name = EXCLUDED.display_name, avatar_url = EXCLUDED.avatar_url
                    """)) {
                statement.setLong(1, owner);
                statement.setString(2, profile.key());
                statement.setString(3, profile.username());
                statement.setString(4, profile.name());
                statement.setString(5, profile.avatarUrl());
                statement.executeUpdate();
            }
        });
    }

    public List<SavedProfile> remove(long owner, String usernameKey) {
        return mutate(owner, connection -> {
            try (var statement = connection.prepareStatement("""
                    DELETE FROM gitscope_saved_profiles WHERE owner_id = ? AND username_key = ?
                    """)) {
                statement.setLong(1, owner);
                statement.setString(2, usernameKey);
                statement.executeUpdate();
            }
        });
    }

    private List<SavedProfile> mutate(long owner, Mutation mutation) {
        return withOwnerTransaction(owner, connection -> {
            mutation.run(connection);
            return list(connection, owner);
        });
    }

    <T> T withOwnerTransaction(long owner, Transaction<T> transaction) {
        try (var connection = connect()) {
            connection.setAutoCommit(false);
            try {
                try (var lock = connection.prepareStatement("SELECT github_id FROM gitscope_users WHERE github_id = ? FOR UPDATE")) {
                    lock.setLong(1, owner);
                    try (var rows = lock.executeQuery()) {
                        if (!rows.next()) throw new DatabaseException(401, "Sign in again to synchronize your account.");
                    }
                }
                T result = transaction.run(connection);
                connection.commit();
                return result;
            } catch (SQLException | RuntimeException exception) {
                connection.rollback();
                throw exception;
            }
        } catch (SQLException exception) {
            throw unavailable();
        }
    }

    static DatabaseException unavailable() {
        return new DatabaseException(503, "PostgreSQL is temporarily unavailable. Check the database and retry.");
    }

    @FunctionalInterface
    interface Transaction<T> { T run(Connection connection) throws SQLException; }

    @FunctionalInterface
    private interface Mutation { void run(Connection connection) throws SQLException; }
}
