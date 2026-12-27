package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.dto.ContributionCalendar;
import com.fahimzahin.gitscope.dto.ContributionDay;
import com.fahimzahin.gitscope.dto.GitHubContributionResponse;
import com.fahimzahin.gitscope.exception.ContributionApiException;
import com.fahimzahin.gitscope.config.GitHubRateLimitGuard;
import org.springframework.http.ResponseEntity;
import com.github.benmanes.caffeine.cache.Cache;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.cache.CaffeineCacheMetrics;
import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Duration;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Service
public class GitHubContributionService {
    // GitHub can include leading days to align its annual calendar to whole weeks.
    // Bound the response to 54 weeks, including leap years and week padding.
    private static final int MAX_CALENDAR_DAYS = 54 * 7;
    private static final String QUERY = """
            query ContributionCalendar($login: String!) {
              user(login: $login) {
                contributionsCollection {
                  contributionCalendar {
                    totalContributions
                    weeks {
                      contributionDays { date contributionCount contributionLevel }
                    }
                  }
                }
              }
            }
            """;

    private final RestClient client;
    private final GitHubCredentials credentials;
    private final GitHubRateLimitGuard rateLimitGuard;
    private final Cache<String, ContributionCalendar> cache = Caffeine.newBuilder()
            .maximumSize(100)
            .expireAfterWrite(Duration.ofMinutes(5))
            .recordStats()
            .build();

    @org.springframework.beans.factory.annotation.Autowired
    public GitHubContributionService(RestClient githubRestClient, GitHubCredentials credentials, GitHubRateLimitGuard rateLimitGuard) {
        this.client = githubRestClient;
        this.credentials = credentials;
        this.rateLimitGuard = rateLimitGuard;
    }

    GitHubContributionService(RestClient client, String token) {
        this(client, GitHubCredentials.local(token), new GitHubRateLimitGuard());
    }

    public ContributionCalendar getContributions(String username) {
        String key = GitHubUsername.normalize(username);
        if (!credentials.authenticated()) {
            throw new ContributionApiException(503,
                    "Contribution analytics require GitHub sign-in or authenticated local backend startup.");
        }
        return cache.get(GitHubCredentials.cacheKey(key), ignored -> fetchCalendar(key));
    }

    private ContributionCalendar fetchCalendar(String login) {
        ResponseEntity<GitHubContributionResponse> response;
        try {
            response = client.post()
                    .uri("/graphql")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("query", QUERY, "variables", Map.of("login", login)))
                    .retrieve()
                    .toEntity(GitHubContributionResponse.class);
        } catch (HttpClientErrorException.Unauthorized exception) {
            throw new ContributionApiException(503, "GitHub authentication failed. Sign in again or reauthenticate GitHub CLI and restart the local backend.");
        }

        GitHubContributionResponse result = response.getBody();
        if (result == null) throw invalidCalendar();
        if (result.errors() != null && !result.errors().isEmpty()) {
            if (result.errors().stream().anyMatch(error -> "RATE_LIMITED".equals(error.type()))) {
                throw rateLimitGuard.graphQlLimited(response.getHeaders());
            }
            if (result.errors().stream().anyMatch(error -> "NOT_FOUND".equals(error.type()))) {
                throw new ContributionApiException(404, "GitHub user not found.");
            }
            throw new ContributionApiException(502, "GitHub could not provide contribution data.");
        }
        if (result.data() == null) throw invalidCalendar();
        if (result.data().user() == null) {
            throw new ContributionApiException(404, "GitHub user not found.");
        }
        var collection = result.data().user().contributionsCollection();
        if (collection == null || collection.contributionCalendar() == null) throw invalidCalendar();
        var calendar = collection.contributionCalendar();
        if (calendar.weeks() == null || calendar.totalContributions() == null
                || calendar.totalContributions() < 0) throw invalidCalendar();

        var days = new TreeMap<LocalDate, ContributionDay>();
        for (var week : calendar.weeks()) {
            if (week == null || week.contributionDays() == null) throw invalidCalendar();
            for (var day : week.contributionDays()) {
                if (day == null || day.date() == null || day.contributionCount() == null
                        || day.contributionCount() < 0 || day.contributionLevel() == null) throw invalidCalendar();
                LocalDate date;
                try {
                    date = LocalDate.parse(day.date());
                } catch (DateTimeParseException exception) {
                    throw invalidCalendar();
                }
                int level = switch (day.contributionLevel()) {
                    case "NONE" -> 0;
                    case "FIRST_QUARTILE" -> 1;
                    case "SECOND_QUARTILE" -> 2;
                    case "THIRD_QUARTILE" -> 3;
                    case "FOURTH_QUARTILE" -> 4;
                    default -> throw invalidCalendar();
                };
                if ((day.contributionCount() == 0) != (level == 0)) throw invalidCalendar();
                if (days.putIfAbsent(date, new ContributionDay(date.toString(), day.contributionCount(), level)) != null) {
                    throw invalidCalendar();
                }
            }
        }
        if (days.isEmpty() || days.size() > MAX_CALENDAR_DAYS
                || ChronoUnit.DAYS.between(days.firstKey(), days.lastKey()) >= MAX_CALENDAR_DAYS
                || days.values().stream().mapToLong(ContributionDay::count).sum() != calendar.totalContributions()) {
            throw invalidCalendar();
        }
        return new ContributionCalendar(calendar.totalContributions(), List.copyOf(days.values()));
    }

    private ContributionApiException invalidCalendar() {
        return new ContributionApiException(502, "GitHub returned invalid contribution calendar data.");
    }

    void bindCacheMetrics(MeterRegistry registry) {
        CaffeineCacheMetrics.monitor(registry, cache, "github.contributions");
    }
}
