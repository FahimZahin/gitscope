package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.fahimzahin.gitscope.persistence.*;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class ScheduledRepositoryMonitor {
    private static final Logger LOG = LoggerFactory.getLogger(ScheduledRepositoryMonitor.class);
    private final long ownerId;
    private final AccountStore accounts;
    private final RepositoryMonitorStore store;
    private final GitHubRepositoryService repositories;
    private final GitHubCredentials credentials;
    private final MonitorEmailService email;

    public ScheduledRepositoryMonitor(@Value("${GITSCOPE_MONITOR_OWNER_ID:0}") long ownerId,
            AccountStore accounts, RepositoryMonitorStore store, GitHubRepositoryService repositories,
            GitHubCredentials credentials, MonitorEmailService email) {
        this.ownerId = ownerId; this.accounts = accounts; this.store = store;
        this.repositories = repositories; this.credentials = credentials; this.email = email;
    }

    public boolean availableFor(long owner) {
        return ownerId > 0 && owner == ownerId && accounts.enabled()
                && "anonymous".equals(credentials.anonymousMode());
    }

    public RepositoryMonitorStore.MonitorView decorate(long owner, RepositoryMonitorStore.MonitorView view) {
        boolean enabled = availableFor(owner);
        return new RepositoryMonitorStore.MonitorView(view.watches(), view.alerts(), enabled, enabled && email.available());
    }

    @Scheduled(initialDelay = 900000, fixedDelay = 900000)
    public void run() { runAt(Instant.now()); }

    void runAt(Instant now) {
        // No session OAuth token or local CLI token may be used by a background job.
        if (!availableFor(ownerId) || credentials.authenticated()) return;
        try {
            var claimed = store.claimDue(ownerId, now);
            if (claimed.isEmpty()) return;
            var watch = claimed.get();
            Instant claimTime = Instant.parse(watch.lastAutomaticAttemptAt());
            var repo = repositories.getRepositories(watch.username()).repositories().stream()
                    .filter(value -> value.id() == watch.repositoryId()).findFirst();
            // A missing, truncated or inaccessible repository is not a deletion.
            if (repo.isEmpty()) return;
            var observation = RepositoryWatchObservation.capture(repo.get(), claimTime);
            // Database transaction has committed before attempting external email delivery.
            store.finishScheduled(ownerId, watch.id(), claimTime, observation).ifPresent(email::send);
        } catch (RuntimeException ignored) {
            // A failed attempt does not replace a baseline. The claim suppresses immediate retry.
            LOG.warn("Scheduled repository check unavailable; previous observation retained.");
        }
    }
}
