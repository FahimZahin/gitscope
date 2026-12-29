package com.fahimzahin.gitscope.auth;

import com.fahimzahin.gitscope.persistence.*;
import com.fahimzahin.gitscope.service.GitHubRepositoryService;
import com.fahimzahin.gitscope.service.GitHubUsername;
import java.time.Instant;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/repository-monitor")
public class RepositoryMonitorController {
    private final AccountStore accounts;
    private final RepositoryMonitorStore monitor;
    private final GitHubRepositoryService repositories;

    public RepositoryMonitorController(AccountStore accounts, RepositoryMonitorStore monitor, GitHubRepositoryService repositories) {
        this.accounts = accounts; this.monitor = monitor; this.repositories = repositories;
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
        return monitor.get(owner(csrf));
    }

    @PostMapping("/watch/{username}/{repositoryId}")
    public RepositoryMonitorStore.MonitorView add(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf,
            @PathVariable("username") String username, @PathVariable("repositoryId") long repositoryId) {
        long id = owner(csrf);
        String key = GitHubUsername.normalize(username);
        return monitor.add(id, key, repositoryId, observe(key, repositoryId, Instant.now()));
    }

    @PostMapping("/watch/{watchId}/check")
    public RepositoryMonitorStore.MonitorView check(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf,
            @PathVariable("watchId") long watchId) {
        long id = owner(csrf);
        var watch = monitor.getWatch(id, watchId); // authorization before upstream requests
        Instant now = Instant.now();
        RepositoryMonitorStore.checkCooldown(watch, now);
        return monitor.check(id, watchId, observe(watch.username(), watch.repositoryId(), now));
    }

    @DeleteMapping("/watch/{watchId}")
    public RepositoryMonitorStore.MonitorView remove(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf,
            @PathVariable("watchId") long watchId) {
        return monitor.remove(owner(csrf), watchId);
    }

    @PostMapping("/alerts/{alertId}/read")
    public RepositoryMonitorStore.MonitorView read(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf,
            @PathVariable("alertId") long alertId) {
        return monitor.markRead(owner(csrf), alertId);
    }

    @PostMapping("/alerts/read-all")
    public RepositoryMonitorStore.MonitorView readAll(@RequestHeader(value="X-GitScope-CSRF", required=false) String csrf) {
        return monitor.markRead(owner(csrf), null);
    }

    private RepositoryWatchObservation observe(String username, long repositoryId, Instant now) {
        if (repositoryId <= 0) throw new IllegalArgumentException("Invalid repository ID.");
        var overview = repositories.getRepositories(username);
        var repo = overview.repositories().stream().filter(value -> value.id() == repositoryId).findFirst()
                .orElseThrow(() -> new DatabaseException(409, "Repository not found in the loaded public list. Previous observation retained."));
        return RepositoryWatchObservation.capture(repo, now);
    }
}
