package com.fahimzahin.gitscope.auth;

import com.fahimzahin.gitscope.persistence.*;
import com.fahimzahin.gitscope.service.GitHubRepositoryService;
import com.fahimzahin.gitscope.service.GitHubUsername;
import com.fahimzahin.gitscope.service.ScheduledRepositoryMonitor;
import java.time.Instant;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/repository-monitor")
public class RepositoryMonitorController {
    private final AccountStore accounts;
    private final RepositoryMonitorStore monitor;
    private final GitHubRepositoryService repositories;
    private final ScheduledRepositoryMonitor automation;

    public RepositoryMonitorController(AccountStore accounts, RepositoryMonitorStore monitor, GitHubRepositoryService repositories, ScheduledRepositoryMonitor automation) {
        this.accounts = accounts; this.monitor = monitor; this.repositories = repositories; this.automation = automation;
    }

    private long owner(String csrf) {
        OAuthAccount account = GitHubCredentials.currentAccount();
        if (account == null) throw new DatabaseException(401, "Sign in with GitHub to access repository monitoring.");
        if (!OAuthFlow.matches(account.csrf(), csrf)) throw new DatabaseException(403, "Session changed. Refresh and retry.");
        if (!accounts.enabled()) throw new DatabaseException(503, "PostgreSQL storage is not configured.");
        return account.githubId();
    }

    @GetMapping
    public RepositoryMonitorStore.MonitorView get(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf) {
        long id = owner(csrf);
        return automation.decorate(id, monitor.get(id));
    }

    @PostMapping("/watch/{username}/{repositoryId}")
    public RepositoryMonitorStore.MonitorView add(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf,
            @PathVariable("username") String username, @PathVariable("repositoryId") long repositoryId) {
        long id = owner(csrf);
        String key = GitHubUsername.normalize(username);
        return automation.decorate(id, monitor.add(id, key, repositoryId, observe(key, repositoryId, Instant.now())));
    }

    @PostMapping("/watch/{watchId}/check")
    public RepositoryMonitorStore.MonitorView check(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf,
            @PathVariable("watchId") long watchId) {
        long id = owner(csrf);
        var watch = monitor.getWatch(id, watchId); // authorization before upstream requests
        Instant now = Instant.now();
        RepositoryMonitorStore.checkCooldown(watch, now);
        return automation.decorate(id, monitor.check(id, watchId, observe(watch.username(), watch.repositoryId(), now)));
    }

    @PostMapping("/watch/{watchId}/automatic/{enabled}")
    public RepositoryMonitorStore.MonitorView automatic(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf,
            @PathVariable("watchId") long watchId, @PathVariable("enabled") String enabled) {
        long id = owner(csrf);
        if (!"true".equals(enabled) && !"false".equals(enabled)) throw new DatabaseException(400, "Invalid automatic check preference.");
        boolean active = Boolean.parseBoolean(enabled);
        if (active && !automation.availableFor(id)) throw new DatabaseException(403, "Automatic monitoring is not enabled for this account.");
        return automation.decorate(id, monitor.setAutomatic(id, watchId, active));
    }

    @DeleteMapping("/watch/{watchId}")
    public RepositoryMonitorStore.MonitorView remove(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf,
            @PathVariable("watchId") long watchId) {
        long id = owner(csrf);
        return automation.decorate(id, monitor.remove(id, watchId));
    }

    @PostMapping("/alerts/{alertId}/read")
    public RepositoryMonitorStore.MonitorView read(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf,
            @PathVariable("alertId") long alertId) {
        long id = owner(csrf);
        return automation.decorate(id, monitor.markRead(id, alertId));
    }

    @PostMapping("/alerts/read-all")
    public RepositoryMonitorStore.MonitorView readAll(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf) {
        long id = owner(csrf);
        return automation.decorate(id, monitor.markRead(id, null));
    }

    private RepositoryWatchObservation observe(String username, long repositoryId, Instant now) {
        if (repositoryId <= 0) throw new IllegalArgumentException("Invalid repository ID.");
        var overview = repositories.getRepositories(username);
        var repo = overview.repositories().stream().filter(value -> value.id() == repositoryId).findFirst()
                .orElseThrow(() -> new DatabaseException(409, "Repository not found in the loaded public list. Previous observation retained."));
        return RepositoryWatchObservation.capture(repo, now);
    }
}
