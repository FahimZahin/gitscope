package com.fahimzahin.gitscope.persistence;

import com.fahimzahin.gitscope.service.GitHubUsername;
import java.sql.*;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Component;

@Component
public class RepositoryMonitorStore {
    static final int MAX_WATCHES = 20;
    static final int MAX_ALERTS = 200;
    public static final long AUTOMATIC_INTERVAL_SECONDS = 6 * 3600L;
    private final AccountStore accounts;
    public RepositoryMonitorStore(AccountStore accounts) { this.accounts = accounts; }

    public record Watch(long id, String username, long repositoryId, String name, int stars, int forks,
                        Integer openItems, String pushedAt, boolean archived, String checkedAt, boolean automatic, String lastAutomaticAttemptAt) {
        RepositoryWatchObservation observation() {
            return new RepositoryWatchObservation(name, stars, forks, openItems,
                    pushedAt == null ? null : Instant.parse(pushedAt), archived, Instant.parse(checkedAt));
        }
    }
    public record Alert(long id, long watchId, String username, String repositoryName, String message, String observedAt, boolean read) {}
    public record MonitorView(List<Watch> watches, List<Alert> alerts, boolean automationAvailable, boolean emailAvailable) {
        public MonitorView(List<Watch> watches, List<Alert> alerts) { this(watches, alerts, false, false); }
    }
    public record ScheduledAlert(String username, String repositoryName, String message) {}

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
        var attempted = rows.getObject("last_scheduled_attempt_at", OffsetDateTime.class);
        return new Watch(rows.getLong("id"), rows.getString("username_key"), rows.getLong("repository_id"),
                rows.getString("repository_name"), rows.getInt("stars"), rows.getInt("forks"),
                rows.getObject("open_items", Integer.class), pushed == null ? null : pushed.toInstant().toString(),
                rows.getBoolean("archived"), rows.getObject("checked_at", OffsetDateTime.class).toInstant().toString(),
                rows.getBoolean("automatic"), attempted == null ? null : attempted.toInstant().toString());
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
            applyObservation(connection, owner, watchId, current, observation);
            return read(connection, owner);
        });
    }

    private String applyObservation(Connection connection, long owner, long watchId, Watch current,
                                    RepositoryWatchObservation observation) throws SQLException {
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
            pruneAlerts(connection, owner);
        }
        return changes.isEmpty() ? null : String.join(" · ", changes);
    }

    private static void pruneAlerts(Connection connection, long owner) throws SQLException {
        try (var prune = connection.prepareStatement("""
                DELETE FROM gitscope_repository_alert WHERE owner_id=? AND id IN
                (SELECT id FROM gitscope_repository_alert WHERE owner_id=? ORDER BY observed_at DESC,id DESC OFFSET ?)
                """)) {
            prune.setLong(1, owner); prune.setLong(2, owner); prune.setInt(3, MAX_ALERTS); prune.executeUpdate();
        }
    }

    public enum WebhookOutcome { ACCEPTED, DUPLICATE, UNWATCHED }

    /** Store the receipt and alert atomically, without changing periodic observation baselines. */
    public WebhookOutcome recordWebhook(long owner, long repositoryId, String delivery, String digest,
                                        String message, Instant receivedAt) {
        try {
            return accounts.withOwnerTransaction(owner, connection -> {
                long watchId;
                try (var query = connection.prepareStatement("""
                        SELECT id FROM gitscope_repository_watch WHERE owner_id=? AND repository_id=?
                        ORDER BY id LIMIT 1
                        """)) {
                    query.setLong(1, owner); query.setLong(2, repositoryId);
                    try (var rows = query.executeQuery()) {
                        if (!rows.next()) return WebhookOutcome.UNWATCHED;
                        watchId = rows.getLong(1);
                    }
                }
                try (var insert = connection.prepareStatement("""
                        INSERT INTO gitscope_webhook_receipt(owner_id,delivery_id,payload_digest)
                        VALUES(?,?,?) ON CONFLICT DO NOTHING
                        """)) {
                    insert.setLong(1, owner); insert.setString(2, delivery); insert.setString(3, digest);
                    if (insert.executeUpdate() == 0) return WebhookOutcome.DUPLICATE;
                }
                try (var insert = connection.prepareStatement("""
                        INSERT INTO gitscope_repository_alert(owner_id,watch_id,message,observed_at) VALUES(?,?,?,?)
                        """)) {
                    insert.setLong(1, owner); insert.setLong(2, watchId);
                    insert.setString(3, message); insert.setObject(4, receivedAt.atOffset(ZoneOffset.UTC));
                    insert.executeUpdate();
                }
                pruneAlerts(connection, owner);
                // Bound replay history independently of the smaller visible alert inbox.
                try (var prune = connection.prepareStatement("""
                        DELETE FROM gitscope_webhook_receipt WHERE owner_id=? AND id IN
                        (SELECT id FROM gitscope_webhook_receipt WHERE owner_id=? ORDER BY id DESC OFFSET 2000)
                        """)) {
                    prune.setLong(1, owner); prune.setLong(2, owner); prune.executeUpdate();
                }
                return WebhookOutcome.ACCEPTED;
            });
        } catch (DatabaseException ex) {
            if (ex.status() == 401) return WebhookOutcome.UNWATCHED;
            throw ex;
        }
    }

    public MonitorView setAutomatic(long owner, long watchId, boolean enabled) {
        return accounts.withOwnerTransaction(owner, connection -> {
            find(connection, owner, watchId);
            try (var update = connection.prepareStatement("UPDATE gitscope_repository_watch SET automatic=? WHERE owner_id=? AND id=?")) {
                update.setBoolean(1, enabled); update.setLong(2, owner); update.setLong(3, watchId);
                update.executeUpdate();
            }
            return read(connection, owner);
        });
    }

    /** Claim before network work; a failed request still consumes the retry interval. */
    public Optional<Watch> claimDue(long owner, Instant now) {
        return accounts.withOwnerTransaction(owner, connection -> {
            try (var query = connection.prepareStatement("""
                    SELECT * FROM gitscope_repository_watch
                    WHERE owner_id=? AND automatic=true AND checked_at<=?
                      AND (last_scheduled_attempt_at IS NULL OR last_scheduled_attempt_at<=?)
                      AND NOT EXISTS (SELECT 1 FROM gitscope_repository_watch
                          WHERE owner_id=? AND last_scheduled_attempt_at>?)
                    ORDER BY COALESCE(last_scheduled_attempt_at,checked_at),id LIMIT 1
                    """)) {
                var cutoff = now.minusSeconds(AUTOMATIC_INTERVAL_SECONDS).atOffset(ZoneOffset.UTC);
                query.setLong(1, owner); query.setObject(2, cutoff); query.setObject(3, cutoff);
                query.setLong(4, owner); query.setObject(5, now.minusSeconds(900).atOffset(ZoneOffset.UTC));
                Watch selected;
                try (var rows = query.executeQuery()) {
                    if (!rows.next()) return Optional.empty();
                    selected = watch(rows);
                }
                try (var update = connection.prepareStatement("UPDATE gitscope_repository_watch SET last_scheduled_attempt_at=? WHERE owner_id=? AND id=?")) {
                    update.setObject(1, now.atOffset(ZoneOffset.UTC)); update.setLong(2, owner); update.setLong(3, selected.id());
                    update.executeUpdate();
                }
                return Optional.of(find(connection, owner, selected.id()));
            }
        });
    }

    /** Recheck persisted consent and baseline under the owner transaction lock after network work. */
    public Optional<ScheduledAlert> finishScheduled(long owner, long watchId, Instant claimedAt,
                                                   RepositoryWatchObservation observation) {
        return accounts.withOwnerTransaction(owner, connection -> {
            Watch current;
            try { current = find(connection, owner, watchId); }
            catch (DatabaseException error) { if (error.status() == 404) return Optional.empty(); throw error; }
            if (!observation.checkedAt().equals(claimedAt) || !current.automatic() || current.lastAutomaticAttemptAt() == null
                    || !Instant.parse(current.lastAutomaticAttemptAt()).equals(claimedAt)
                    || Instant.parse(current.checkedAt()).isAfter(claimedAt.minusSeconds(AUTOMATIC_INTERVAL_SECONDS)))
                return Optional.empty();
            String message = applyObservation(connection, owner, watchId, current, observation);
            return message == null ? Optional.empty() : Optional.of(new ScheduledAlert(current.username(), observation.name(), message));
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
