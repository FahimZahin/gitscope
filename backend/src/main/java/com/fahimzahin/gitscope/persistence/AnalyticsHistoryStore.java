package com.fahimzahin.gitscope.persistence;

import com.fahimzahin.gitscope.service.GitHubUsername;
import org.springframework.stereotype.Component;
import java.sql.*;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

@Component
public class AnalyticsHistoryStore {
    static final int MAX_TRACKED = 20;
    static final int MAX_SNAPSHOTS = 365;
    private final AccountStore accounts;

    public AnalyticsHistoryStore(AccountStore accounts) { this.accounts = accounts; }

    public record HistoryView(List<String> trackedUsers, List<AnalyticsSnapshot> snapshots) {}

    public HistoryView get(long owner, String username) {
        String key = GitHubUsername.normalize(username);
        try (var connection = accounts.connect()) {
            connection.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
            connection.setAutoCommit(false);
            HistoryView view = read(connection, owner, key);
            connection.commit();
            return view;
        } catch (SQLException exception) {
            throw AccountStore.unavailable();
        }
    }

    private HistoryView read(Connection connection, long owner, String key) throws SQLException {
        List<String> tracked = new ArrayList<>();
        try (var query = connection.prepareStatement("""
                SELECT username_key FROM gitscope_analytics_history WHERE owner_id = ?
                GROUP BY username_key ORDER BY username_key
                """)) {
            query.setLong(1, owner);
            try (var rows = query.executeQuery()) {
                while (rows.next()) tracked.add(rows.getString(1));
            }
        }
        List<AnalyticsSnapshot> snapshots = new ArrayList<>();
        try (var query = connection.prepareStatement("""
                SELECT username, snapshot_day, captured_at, followers, following, public_repos,
                       public_gists, total_stars, total_forks
                FROM gitscope_analytics_history WHERE owner_id = ? AND username_key = ?
                ORDER BY snapshot_day ASC
                """)) {
            query.setLong(1, owner);
            query.setString(2, key);
            try (var rows = query.executeQuery()) {
                while (rows.next()) snapshots.add(new AnalyticsSnapshot(rows.getString(1),
                        rows.getObject(2, LocalDate.class).toString(),
                        rows.getObject(3, OffsetDateTime.class).toInstant().toString(),
                        rows.getInt(4), rows.getInt(5), rows.getInt(6), rows.getInt(7),
                        rows.getObject(8, Long.class), rows.getObject(9, Long.class)));
            }
        }
        return new HistoryView(List.copyOf(tracked), List.copyOf(snapshots));
    }

    public HistoryView save(long owner, AnalyticsSnapshot snapshot) {
        String key = GitHubUsername.normalize(snapshot.username());
        return accounts.withOwnerTransaction(owner, connection -> {
            // The owner row lock serializes limit checks and writes across sessions.
            try (var query = connection.prepareStatement("""
                    SELECT CASE WHEN EXISTS (
                        SELECT 1 FROM gitscope_analytics_history WHERE owner_id = ? AND username_key = ?
                    ) THEN false ELSE (
                        SELECT count(DISTINCT username_key) >= ? FROM gitscope_analytics_history WHERE owner_id = ?
                    ) END
                    """)) {
                query.setLong(1, owner);
                query.setString(2, key);
                query.setInt(3, MAX_TRACKED);
                query.setLong(4, owner);
                try (var rows = query.executeQuery()) {
                    rows.next();
                    if (rows.getBoolean(1)) {
                        throw new DatabaseException(409, "History is limited to 20 developers. Delete a series before tracking another.");
                    }
                }
            }
            try (var statement = connection.prepareStatement("""
                    INSERT INTO gitscope_analytics_history
                      (owner_id, username_key, username, snapshot_day, captured_at, followers, following,
                       public_repos, public_gists, total_stars, total_forks)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT (owner_id, username_key, snapshot_day) DO UPDATE SET
                      username = EXCLUDED.username, captured_at = EXCLUDED.captured_at,
                      followers = EXCLUDED.followers, following = EXCLUDED.following,
                      public_repos = EXCLUDED.public_repos, public_gists = EXCLUDED.public_gists,
                      total_stars = EXCLUDED.total_stars, total_forks = EXCLUDED.total_forks
                    WHERE gitscope_analytics_history.captured_at <= EXCLUDED.captured_at
                    """)) {
                statement.setLong(1, owner);
                statement.setString(2, key);
                statement.setString(3, snapshot.username());
                statement.setObject(4, LocalDate.parse(snapshot.day()));
                statement.setObject(5, OffsetDateTime.parse(snapshot.capturedAt()));
                statement.setInt(6, snapshot.followers());
                statement.setInt(7, snapshot.following());
                statement.setInt(8, snapshot.publicRepos());
                statement.setInt(9, snapshot.publicGists());
                statement.setObject(10, snapshot.totalStars(), Types.BIGINT);
                statement.setObject(11, snapshot.totalForks(), Types.BIGINT);
                statement.executeUpdate();
            }
            // Keep the latest 365 captured days, not 365 fabricated calendar entries.
            try (var statement = connection.prepareStatement("""
                    DELETE FROM gitscope_analytics_history WHERE owner_id = ? AND username_key = ?
                    AND snapshot_day IN (SELECT snapshot_day FROM gitscope_analytics_history
                      WHERE owner_id = ? AND username_key = ? ORDER BY snapshot_day DESC OFFSET ?)
                    """)) {
                statement.setLong(1, owner);
                statement.setString(2, key);
                statement.setLong(3, owner);
                statement.setString(4, key);
                statement.setInt(5, MAX_SNAPSHOTS);
                statement.executeUpdate();
            }
            return read(connection, owner, key);
        });
    }

    public HistoryView delete(long owner, String username) {
        String key = GitHubUsername.normalize(username);
        return accounts.withOwnerTransaction(owner, connection -> {
            try (var statement = connection.prepareStatement(
                    "DELETE FROM gitscope_analytics_history WHERE owner_id = ? AND username_key = ?")) {
                statement.setLong(1, owner);
                statement.setString(2, key);
                statement.executeUpdate();
            }
            return read(connection, owner, key);
        });
    }
}
