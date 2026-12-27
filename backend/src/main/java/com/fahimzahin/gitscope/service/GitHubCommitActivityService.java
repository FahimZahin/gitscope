package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.dto.CommitActivity;
import com.fahimzahin.gitscope.dto.GitHubCommitActivityResponse;
import com.fahimzahin.gitscope.exception.ContributionApiException;
import com.fahimzahin.gitscope.config.GitHubRateLimitGuard;
import org.springframework.http.ResponseEntity;
import com.github.benmanes.caffeine.cache.Cache;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.cache.CaffeineCacheMetrics;
import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;

import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Service
public class GitHubCommitActivityService {
    private static final int MONTHS = 12;
    private final RestClient client;
    private final GitHubCredentials credentials;
    private final GitHubRateLimitGuard rateLimitGuard;
    private final Clock clock;
    private final Cache<String, CommitActivity> cache = Caffeine.newBuilder()
            .maximumSize(100)
            .expireAfterWrite(Duration.ofMinutes(5))
            .recordStats()
            .build();

    @Autowired
    public GitHubCommitActivityService(RestClient githubRestClient,
                                      GitHubCredentials credentials, GitHubRateLimitGuard rateLimitGuard) {
        this(githubRestClient, credentials, Clock.systemUTC(), rateLimitGuard);
    }

    GitHubCommitActivityService(RestClient client, String token, Clock clock) {
        this(client, GitHubCredentials.local(token), clock, new GitHubRateLimitGuard());
    }

    private GitHubCommitActivityService(RestClient client, GitHubCredentials credentials, Clock clock, GitHubRateLimitGuard rateLimitGuard) {
        this.client = client;
        this.credentials = credentials;
        this.rateLimitGuard = rateLimitGuard;
        this.clock = clock;
    }

    public CommitActivity getActivity(String username) {
        String key = GitHubUsername.normalize(username);
        if (!credentials.authenticated()) {
            throw new ContributionApiException(503, "Commit analytics require GitHub sign-in or authenticated local backend startup.");
        }
        Instant now = clock.instant().truncatedTo(ChronoUnit.SECONDS);
        YearMonth current = YearMonth.from(now.atOffset(ZoneOffset.UTC));
        return cache.get(GitHubCredentials.cacheKey(key) + ":" + current, ignored -> fetchActivity(key, now, current));
    }

    private CommitActivity fetchActivity(String login, Instant now, YearMonth current) {
        List<YearMonth> months = new ArrayList<>();
        Map<String, String> variables = new LinkedHashMap<>();
        variables.put("login", login);
        StringBuilder arguments = new StringBuilder("$login: String!");
        StringBuilder selections = new StringBuilder();
        for (int i = 0; i < MONTHS; i++) {
            YearMonth month = current.minusMonths(MONTHS - 1L - i);
            months.add(month);
            Instant from = month.atDay(1).atStartOfDay(ZoneOffset.UTC).toInstant();
            // GitHub's to bound is inclusive; commit timestamps use second precision.
            Instant to = i == MONTHS - 1 ? now
                    : month.plusMonths(1).atDay(1).atStartOfDay(ZoneOffset.UTC).toInstant().minusSeconds(1);
            variables.put("from" + i, from.toString());
            variables.put("to" + i, to.toString());
            arguments.append(", $from").append(i).append(": DateTime!, $to").append(i).append(": DateTime!");
            selections.append("m").append(i).append(": contributionsCollection(from: $from")
                    .append(i).append(", to: $to").append(i).append(") { ")
                    .append("totalCommitContributions totalRepositoriesWithContributedCommits restrictedContributionsCount } ");
        }
        String query = "query CommitActivity(" + arguments + ") { user(login: $login) { " + selections + " } }";
        ResponseEntity<GitHubCommitActivityResponse> response;
        try {
            response = client.post().uri("/graphql").contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("query", query, "variables", variables))
                    .retrieve().toEntity(GitHubCommitActivityResponse.class);
        } catch (HttpClientErrorException.Unauthorized exception) {
            throw new ContributionApiException(503, "GitHub authentication failed. Sign in again or reauthenticate GitHub CLI and restart the local backend.");
        }
        GitHubCommitActivityResponse result = response.getBody();
        if (result == null) throw invalidActivity();
        if (result.errors() != null && !result.errors().isEmpty()) {
            if (result.errors().stream().anyMatch(error -> "RATE_LIMITED".equals(error.type()))) {
                throw rateLimitGuard.graphQlLimited(response.getHeaders());
            }
            if (result.errors().stream().anyMatch(error -> "NOT_FOUND".equals(error.type()))) {
                throw new ContributionApiException(404, "GitHub user not found.");
            }
            throw new ContributionApiException(502, "GitHub could not provide complete commit activity.");
        }
        if (result.data() == null) throw invalidActivity();
        if (result.data().user() == null) throw new ContributionApiException(404, "GitHub user not found.");

        List<CommitActivity.Month> rows = new ArrayList<>();
        for (int i = 0; i < MONTHS; i++) {
            var counts = result.data().user().get("m" + i);
            if (counts == null || !nonNegative(counts.totalCommitContributions())
                    || !nonNegative(counts.totalRepositoriesWithContributedCommits())
                    || !nonNegative(counts.restrictedContributionsCount())) {
                throw invalidActivity();
            }
            rows.add(new CommitActivity.Month(months.get(i).toString(), counts.totalCommitContributions(),
                    counts.totalRepositoriesWithContributedCommits(), counts.restrictedContributionsCount(),
                    i == MONTHS - 1));
        }
        return new CommitActivity(now.toString(), List.copyOf(rows));
    }

    private boolean nonNegative(Integer value) {
        return value != null && value >= 0;
    }

    private ContributionApiException invalidActivity() {
        return new ContributionApiException(502, "GitHub returned invalid or incomplete commit activity data.");
    }

    void bindCacheMetrics(MeterRegistry registry) {
        CaffeineCacheMetrics.monitor(registry, cache, "github.commits");
    }
}
