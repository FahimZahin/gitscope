package com.fahimzahin.gitscope.auth;

import com.fahimzahin.gitscope.persistence.*;
import com.fahimzahin.gitscope.service.GitHubUsername;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/saved-profiles")
public class SavedProfilesController {
    private final AccountStore store;
    public SavedProfilesController(AccountStore store) { this.store = store; }

    private long owner(String csrf) {
        OAuthAccount account = GitHubCredentials.currentAccount();
        if (account == null) throw new DatabaseException(401, "Sign in with GitHub to access account bookmarks.");
        if (!OAuthFlow.matches(account.csrf(), csrf)) throw new DatabaseException(403, "Session changed. Refresh the dashboard and retry.");
        if (!store.enabled()) throw new DatabaseException(503, "PostgreSQL storage is not configured.");
        return account.githubId();
    }

    @GetMapping
    public List<SavedProfile> list(@RequestHeader(value = "X-GitScope-CSRF", required = false) String csrf) {
        return store.list(owner(csrf));
    }

    public record SaveRequest(String name, String avatarUrl) {}

    @PutMapping("/{username}")
    public List<SavedProfile> save(@RequestHeader(value = "X-GitScope-CSRF", required = false) String csrf,
                                   @PathVariable("username") String username, @RequestBody SaveRequest body) {
        long owner = owner(csrf);
        return store.save(owner, ProfileSnapshot.create(username, body.name(), body.avatarUrl()));
    }

    @DeleteMapping("/{username}")
    public List<SavedProfile> remove(@RequestHeader(value = "X-GitScope-CSRF", required = false) String csrf,
                                     @PathVariable("username") String username) {
        return store.remove(owner(csrf), GitHubUsername.normalize(username));
    }
}
