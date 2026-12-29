package com.fahimzahin.gitscope.persistence;

import com.fahimzahin.gitscope.service.GitHubUsername;
import java.sql.*;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class RepositoryMonitorStore {
    static final int MAX_WATCHES = 20;
    static final int MAX_ALERTS = 200;
    private final AccountStore accounts;
    public RepositoryMonitorStore(AccountStore accounts) { this.accounts = accounts; }

    public record Watch(long id, String username, long repositoryId, String name, int stars, int forks,
                        Integer openItems, String pushedAt, boolean archived, String checkedAt) {
        RepositoryWatchObservation observation() {
            return new RepositoryWatchObservation(name, stars, forks, openItems,
                    pushedAt == null ? null : Instant.parse(pushedAt), archived, Instant.parse(checkedAt));
        }
    }
    public record Alert(long id, long watchId, String username, String repositoryName, String message, String observedAt, boolean read) {}
    public record MonitorView(List<Watch> watches, List<Alert> alerts) {}

    public MonitorView get(long owner) {
        try (var connection = accounts.connect()) {
            connection.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
            connection.setAutoCommit(false);
            var view = read(connection, owner);
            connection.commit();
            return view;
        } catch (SQLException exception) { throw AccountStore.unavailable(); }
    }

    public Watch getWatch(long owner, long id) {
        try (var connection = accounts.connect()) {
            return find(connection, owner, id);
        } catch (SQLException exception) { throw AccountStore.unavailable(); }
    }

    private static Watch watch(ResultSet rows) throws SQLException {
        var pushed = rows.getObject("pushed_at", OffsetDateTime.class);
        return new Watch(rows.getLong("id"), rows.getString("username_key"), rows.getLong("repository_id"),
                rows.getString("repository_name"), rows.getInt("stars"), rows.getInt("forks"),
                rows.getObject("open_items", Integer.class), pushed == null ? null : pushed.toInstant().toString(),
                rows.getBoolean("archived"), rows.getObject("checked_at", OffsetDateTime.class).toInstant().toString());
    }

    private Watch find(Connection connection, long owner, long id) throws SQLException {
        try (var query = connection.prepareStatement("SELECT * FROM gitscope_repository_watch WHERE owner_id=? AND id=?")) {
            query.setLong(1, owner); query.setLong(2, id);
            try (var rows = query.executeQuery()) {
                if (rows.next()) return watch(rows);
                throw new DatabaseException(404, "Watched repository not found.");
            }
        }
    }

    private MonitorView read(Connection connection, long owner) throws SQLException {
        var watches = new ArrayList<Watch>();
        var alerts = new ArrayList<Alert>();
        try (var query = connection.prepareStatement("SELECT * FROM gitscope_repository_watch WHERE owner_id=? ORDER BY checked_at DESC,id DESC LIMIT 20")) {
            query.setLong(1, owner);
            try (var rows = query.executeQuery()) { while (rows.next()) watches.add(watch(rows)); }
        }
        try (var query = connection.prepareStatement("""
                SELECT a.id,a.watch_id,w.username_key,w.repository_name,a.message,a.observed_at,a.is_read
                FROM gitscope_repository_alert a JOIN gitscope_repository_watch w ON w.owner_id=a.owner_id AND w.id=a.watch_id
                WHERE a.owner_id=? ORDER BY a.observed_at DESC,a.id DESC LIMIT 200
                """)) {
            query.setLong(1, owner);
            try (var rows = query.executeQuery()) {
                while (rows.next()) alerts.add(new Alert(rows.getLong(1), rows.getLong(2), rows.getString(3),
                        rows.getString(4), rows.getString(5), rows.getObject(6, OffsetDateTime.class).toInstant().toString(), rows.getBoolean(7)));
            }
        }
        return new MonitorView(List.copyOf(watches), List.copyOf(alerts));
    }

    public MonitorView add(long owner, String username, long repositoryId, RepositoryWatchObservation observation) {
        String key = GitHubUsername.normalize(username);
        if (repositoryId <= 0) throw new IllegalArgumentException("Invalid repository ID.");
        return accounts.withOwnerTransaction(owner, connection -> {
            try (var query = connection.prepareStatement("""
                    SELECT EXISTS (SELECT 1 FROM gitscope_repository_watch WHERE owner_id=? AND username_key=? AND repository_id=?),
                        (SELECT count(*) FROM gitscope_repository_watch WHERE owner_id=?)
                    """)) {
                query.setLong(1, owner); query.setString(2, key); query.setLong(3, repositoryId); query.setLong(4, owner);
                try (var rows = query.executeQuery()) {
                    rows.next();
                    if (rows.getBoolean(1)) return read(connection, owner); // never overwrite baseline on duplicate add
                    if (rows.getLong(2) >= MAX_WATCHES) throw new DatabaseException(409, "Watchlist is limited to 20 repositories.");
                }
            }
            try (var insert = connection.prepareStatement("""
                    INSERT INTO gitscope_repository_watch(owner_id,username_key,repository_id,repository_name,stars,forks,open_items,pushed_at,archived,checked_at)
                    VALUES(?,?,?,?,?,?,?,?,?,?)
                    """)) {
                insert.setLong(1, owner); insert.setString(2,key); insert.setLong(3,repositoryId);
                bind(insert, 4, observation); insert.executeUpdate();
            }
            return read(connection, owner);
        });
    }

    public static void checkCooldown(Watch current, Instant now) {
        if (now.isBefore(Instant.parse(current.checkedAt()).plusSeconds(60)))
            throw new DatabaseException(409, "Wait at least 60 seconds between checks for this repository.");
    }

    public MonitorView check(long owner, long watchId, RepositoryWatchObservation observation) {
        return accounts.withOwnerTransaction(owner, connection -> {
            Watch current = find(connection, owner, watchId);
            checkCooldown(current, observation.checkedAt());
            var changes = observation.changesFrom(current.observation());
            try (var update = connection.prepareStatement("""
                    UPDATE gitscope_repository_watch SET repository_name=?,stars=?,forks=?,open_items=?,pushed_at=?,archived=?,checked_at=?
                    WHERE owner_id=? AND id=?
                    """)) {
                bind(update, 1, observation); update.setLong(8, owner); update.setLong(9, watchId);
                update.executeUpdate();
            }
            if (!changes.isEmpty()) {
                try (var insert = connection.prepareStatement("INSERT INTO gitscope_repository_alert(owner_id,watch_id,message,observed_at) VALUES(?,?,?,?)")) {
                    insert.setLong(1, owner); insert.setLong(2, watchId); insert.setString(3, String.join(" · ", changes));
                    insert.setObject(4, observation.checkedAt().atOffset(ZoneOffset.UTC)); insert.executeUpdate();
                }
                try (var prune = connection.prepareStatement("""
                        DELETE FROM gitscope_repository_alert WHERE owner_id=? AND id IN
                        (SELECT id FROM gitscope_repository_alert WHERE owner_id=? ORDER BY observed_at DESC,id DESC OFFSET ?)
                        """)) {
                    prune.setLong(1, owner); prune.setLong(2, owner); prune.setInt(3, MAX_ALERTS); prune.executeUpdate();
                }
            }
            return read(connection, owner);
        });
    }

    private static void bind(PreparedStatement statement, int start, RepositoryWatchObservation observation) throws SQLException {
        statement.setString(start, observation.name()); statement.setInt(start+1, observation.stars()); statement.setInt(start+2, observation.forks());
        statement.setObject(start+3, observation.openItems(), Types.INTEGER);
        statement.setObject(start+4, observation.pushedAt() == null ? null : observation.pushedAt().atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE);
        statement.setBoolean(start+5, observation.archived()); statement.setObject(start+6, observation.checkedAt().atOffset(ZoneOffset.UTC));
    }

    public MonitorView remove(long owner, long watchId) {
        return accounts.withOwnerTransaction(owner, connection -> {
            try (var delete = connection.prepareStatement("DELETE FROM gitscope_repository_watch WHERE owner_id=? AND id=?")) {
                delete.setLong(1, owner); delete.setLong(2, watchId); delete.executeUpdate();
            }
            return read(connection, owner);
        });
    }

    public MonitorView markRead(long owner, Long alertId) {
        return accounts.withOwnerTransaction(owner, connection -> {
            String sql = "UPDATE gitscope_repository_alert SET is_read=true WHERE owner_id=?" + (alertId == null ? "" : " AND id=?");
            try (var update = connection.prepareStatement(sql)) {
                update.setLong(1, owner);
                if (alertId != null) update.setLong(2, alertId);
                update.executeUpdate();
            }
            return read(connection, owner);
        });
    }
}
