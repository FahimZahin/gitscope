package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.fahimzahin.gitscope.config.GitHubRateLimitGuard;
import com.fahimzahin.gitscope.dto.GitHubRepositoryMetadataResponse;
import com.fahimzahin.gitscope.dto.RepositoryProjectMetadata;
import com.fahimzahin.gitscope.exception.ContributionApiException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.cache.CaffeineCacheMetrics;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Service
public class GitHubRepositoryMetadataService {
    private static final int LIMIT = 20;
    private static final String QUERY = """
            query RepositoryProjectMetadata($owner: String!, $name: String!) {
              repository(owner: $owner, name: $name) {
                nameWithOwner isPrivate visibility
                licenseInfo { name spdxId pseudoLicense }
                defaultBranchRef { name }
                homepageUrl isEmpty isTemplate
                hasIssuesEnabled hasPullRequestsEnabled hasWikiEnabled hasDiscussionsEnabled
                repositoryTopics(first: 20) { totalCount pageInfo { hasNextPage } nodes { topic { name } } }
              }
            }
            """;
    private final RestClient client;
    private final GitHubCredentials credentials;
    private final GitHubRateLimitGuard guard;
    private final Cache<String, RepositoryProjectMetadata> cache = Caffeine.newBuilder()
            .maximumSize(100).expireAfterWrite(Duration.ofMinutes(5)).recordStats().build();

    public GitHubRepositoryMetadataService(RestClient githubRestClient, GitHubCredentials credentials, GitHubRateLimitGuard guard) {
        this.client = githubRestClient;
        this.credentials = credentials;
        this.guard = guard;
    }

    public RepositoryProjectMetadata getMetadata(String owner, String repository) {
        String login = GitHubUsername.normalize(owner);
        if (repository == null || !repository.matches("[A-Za-z0-9_.-]{1,100}")
                || repository.equals(".") || repository.equals("..")) {
            throw new ContributionApiException(400, "Invalid repository name.");
        }
        if (!credentials.authenticated()) {
            throw new ContributionApiException(503, "Repository metadata analytics require GitHub sign-in or authenticated local backend startup.");
        }
        String name = repository.toLowerCase(Locale.ROOT);
        return cache.get(GitHubCredentials.cacheKey(login + "/" + name), ignored -> fetch(login, name));
    }

    private RepositoryProjectMetadata fetch(String owner, String name) {
        ResponseEntity<GitHubRepositoryMetadataResponse> response;
        try {
            response = client.post().uri("/graphql").contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("query", QUERY, "variables", Map.of("owner", owner, "name", name)))
                    .retrieve().toEntity(GitHubRepositoryMetadataResponse.class);
        } catch (HttpClientErrorException.Unauthorized exception) {
            throw new ContributionApiException(503, "GitHub authentication failed. Sign in again.");
        }
        var body = response.getBody();
        if (body == null) throw invalid();
        if (body.errors() != null && !body.errors().isEmpty()) {
            if (body.errors().stream().anyMatch(error -> error != null && "RATE_LIMITED".equals(error.type()))) {
                throw guard.graphQlLimited(response.getHeaders());
            }
            if (body.errors().stream().anyMatch(error -> error != null && "NOT_FOUND".equals(error.type()))) throw notFound();
            throw invalid();
        }
        if (body.data() == null) throw invalid();
        var repo = body.data().repository();
        if (repo == null || !Boolean.FALSE.equals(repo.isPrivate()) || !"PUBLIC".equals(repo.visibility())
                || !(owner + "/" + name).equalsIgnoreCase(repo.nameWithOwner())) throw notFound();
        if (repo.isEmpty() == null || repo.isTemplate() == null || repo.hasIssuesEnabled() == null
                || repo.hasPullRequestsEnabled() == null || repo.hasWikiEnabled() == null
                || repo.hasDiscussionsEnabled() == null) throw invalid();
        var license = repo.licenseInfo();
        RepositoryProjectMetadata.License detected = null;
        if (license != null) {
            String spdx = license.spdxId();
            if (spdx != null && spdx.isBlank()) spdx = null;
            if (!validText(license.name(), 256) || license.pseudoLicense() == null
                    || (spdx != null && !validText(spdx, 128))) throw invalid();
            detected = new RepositoryProjectMetadata.License(license.name(), spdx, license.pseudoLicense());
        }
        String branch = repo.defaultBranchRef() == null ? null : repo.defaultBranchRef().name();
        if (repo.defaultBranchRef() != null && !validText(branch, 1024)) throw invalid();
        // The owner-supplied homepage is returned as plain text; no server-side requests or redirects.
        String homepage = repo.homepageUrl();
        if (homepage != null && homepage.isBlank()) homepage = null;
        if (homepage != null && !validText(homepage, 2048)) throw invalid();
        var topics = repo.repositoryTopics();
        if (topics == null || topics.totalCount() == null || topics.totalCount() < 0
                || topics.pageInfo() == null || topics.pageInfo().hasNextPage() == null
                || topics.nodes() == null || topics.nodes().size() > LIMIT) throw invalid();
        var names = new ArrayList<String>();
        var seen = new HashSet<String>();
        for (var node : topics.nodes()) {
            if (node == null || node.topic() == null || !validText(node.topic().name(), 128)
                    || !seen.add(node.topic().name().toLowerCase(Locale.ROOT))) throw invalid();
            names.add(node.topic().name());
        }
        boolean truncated = topics.pageInfo().hasNextPage();
        if (truncated ? names.size() != LIMIT || topics.totalCount() <= LIMIT : names.size() != topics.totalCount()) throw invalid();
        names.sort(String.CASE_INSENSITIVE_ORDER);
        return new RepositoryProjectMetadata(Instant.now().toString(), detected, branch, homepage,
                repo.isEmpty(), repo.isTemplate(), repo.hasIssuesEnabled(), repo.hasPullRequestsEnabled(),
                repo.hasWikiEnabled(), repo.hasDiscussionsEnabled(), topics.totalCount(), truncated, List.copyOf(names));
    }

    private boolean validText(String value, int max) {
        return value != null && !value.isBlank() && value.length() <= max
                && value.codePoints().noneMatch(Character::isISOControl);
    }

    private ContributionApiException invalid() {
        return new ContributionApiException(502, "GitHub returned invalid or incomplete repository metadata.");
    }

    private ContributionApiException notFound() {
        return new ContributionApiException(404, "Public repository not found.");
    }

    void bindCacheMetrics(MeterRegistry registry) {
        CaffeineCacheMetrics.monitor(registry, cache, "github.repository.metadata");
    }
}
