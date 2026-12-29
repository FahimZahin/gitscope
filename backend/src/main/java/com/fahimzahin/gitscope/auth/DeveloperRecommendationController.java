package com.fahimzahin.gitscope.auth;

import com.fahimzahin.gitscope.dto.RecommendationFacts;
import com.fahimzahin.gitscope.exception.AdviceException;
import com.fahimzahin.gitscope.service.AiRecommendationService;
import com.fahimzahin.gitscope.service.GitHubRepositoryService;
import com.fahimzahin.gitscope.service.GitHubUsername;
import java.time.Instant;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/github/users/{username}/recommendations")
public class DeveloperRecommendationController {
    private final GitHubRepositoryService repositories;
    private final AiRecommendationService ai;

    public DeveloperRecommendationController(GitHubRepositoryService repositories, AiRecommendationService ai) {
        this.repositories = repositories;
        this.ai = ai;
    }

    public record Snapshot(RecommendationFacts facts, boolean aiAvailable) {}
    public record AiResult(RecommendationFacts facts, String advice) {}

    @GetMapping
    public Snapshot get(@PathVariable("username") String username) {
        String target = GitHubUsername.normalize(username);
        OAuthAccount account = GitHubCredentials.currentAccount();
        return new Snapshot(facts(target), ai.enabledFor(account == null ? null : account.username(), target));
    }

    @PostMapping("/ai")
    public AiResult generate(@PathVariable("username") String username,
                             @RequestHeader(value = "X-GitScope-CSRF", required = false) String csrf) {
        OAuthAccount account = GitHubCredentials.currentAccount();
        if (account == null) throw new AdviceException(401, "Sign in with GitHub to generate AI advice.");
        if (!OAuthFlow.matches(account.csrf(), csrf)) throw new AdviceException(403, "Session changed. Refresh the dashboard.");
        String target = GitHubUsername.normalize(username);
        if (!ai.enabledFor(account.username(), target)) throw new AdviceException(403, "AI is not enabled for this account and profile.");
        var facts = facts(target);
        return new AiResult(facts, ai.generate(account.username(), target, facts));
    }

    private RecommendationFacts facts(String target) {
        return RecommendationFacts.from(repositories.getRepositories(target), Instant.now());
    }
}
