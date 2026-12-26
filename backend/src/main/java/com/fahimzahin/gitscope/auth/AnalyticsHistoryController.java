package com.fahimzahin.gitscope.auth;

import com.fahimzahin.gitscope.persistence.*;
import com.fahimzahin.gitscope.service.*;
import org.springframework.web.bind.annotation.*;
import java.time.Instant;

@RestController
@RequestMapping("/api/analytics-history")
public class AnalyticsHistoryController {
    private final AccountStore accounts;
    private final AnalyticsHistoryStore history;
    private final GitHubProfileService profiles;
    private final GitHubRepositoryService repositories;

    public AnalyticsHistoryController(AccountStore accounts, AnalyticsHistoryStore history,
                                      GitHubProfileService profiles, GitHubRepositoryService repositories) {
        this.accounts = accounts;
        this.history = history;
        this.profiles = profiles;
        this.repositories = repositories;
    }

    private long owner(String csrf) {
        OAuthAccount account = GitHubCredentials.currentAccount();
        if (account == null) throw new DatabaseException(401, "Sign in with GitHub to access analytics history.");
        if (!OAuthFlow.matches(account.csrf(), csrf)) throw new DatabaseException(403, "Session changed. Refresh the dashboard and retry.");
        if (!accounts.enabled()) throw new DatabaseException(503, "PostgreSQL storage is not configured.");
        return account.githubId();
    }

    @GetMapping("/{username}")
    public AnalyticsHistoryStore.HistoryView get(@RequestHeader(value = "X-GitScope-CSRF", required = false) String csrf,
                                                  @PathVariable("username") String username) {
        return history.get(owner(csrf), username);
    }

    @PostMapping("/{username}")
    public AnalyticsHistoryStore.HistoryView capture(@RequestHeader(value = "X-GitScope-CSRF", required = false) String csrf,
                                                      @PathVariable("username") String username) {
        long owner = owner(csrf);
        String key = GitHubUsername.normalize(username);
        var profile = profiles.getProfile(key);
        var repos = repositories.getRepositories(key);
        // Do not attribute a renamed or mismatched GitHub response to the selected series.
        if (!GitHubUsername.normalize(profile.username()).equals(key)) {
            throw new DatabaseException(409, "GitHub returned a different username. Search for the current username.");
        }
        return history.save(owner, AnalyticsSnapshot.capture(profile, repos, Instant.now()));
    }

    @DeleteMapping("/{username}")
    public AnalyticsHistoryStore.HistoryView delete(@RequestHeader(value = "X-GitScope-CSRF", required = false) String csrf,
                                                      @PathVariable("username") String username) {
        return history.delete(owner(csrf), username);
    }
}
