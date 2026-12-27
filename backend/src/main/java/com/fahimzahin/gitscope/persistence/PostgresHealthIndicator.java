package com.fahimzahin.gitscope.persistence;

import java.sql.SQLException;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.stereotype.Component;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;

@Component("postgres")
@ConditionalOnProperty(name = "gitscope.monitoring.database-health", havingValue = "true")
public class PostgresHealthIndicator implements HealthIndicator {
    private final AccountStore store;

    public PostgresHealthIndicator(AccountStore store) {
        this.store = store;
    }

    @Override
    public Health health() {
        if (!store.enabled()) {
            return Health.unknown().build();
        }
        try (var connection = store.connect(); var statement = connection.createStatement()) {
            statement.setQueryTimeout(2);
            try (var result = statement.executeQuery("SELECT 1")) {
                return result.next() && result.getInt(1) == 1 ? Health.up().build() : Health.down().build();
            }
        } catch (SQLException | RuntimeException exception) {
            // Never expose connection strings, database errors or credentials.
            return Health.down().build();
        }
    }
}
