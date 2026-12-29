package com.fahimzahin.gitscope.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.fahimzahin.gitscope.dto.*;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.cache.CaffeineCacheMetrics;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
public class GitHubOrganizationService {
    private static final int PAGE_SIZE = 100;
    private static final int REPOSITORY_PAGES = 3;
    private static final int MEMBER_PAGES = 2;
    private final RestClient github;
    private final Cache<String, OrganizationOverview> organizations = cache();
    private final Cache<String, OrganizationMembers> members = cache();

    private static <T> Cache<String, T> cache() {
        return Caffeine.newBuilder().maximumSize(100).expireAfterWrite(Duration.ofMinutes(5)).recordStats().build();
    }

    public GitHubOrganizationService(RestClient githubRestClient) {
        github = githubRestClient;
    }

    public OrganizationOverview getOrganization(String input) {
        String login = GitHubUsername.normalize(input);
        return organizations.get(GitHubCredentials.cacheKey(login), ignored -> loadOrganization(login));
    }

    public OrganizationMembers getPublicMembers(String input) {
        String login = GitHubUsername.normalize(input);
        return members.get(GitHubCredentials.cacheKey(login), ignored -> loadMembers(login));
    }

    private OrganizationOverview loadOrganization(String login) {
        Org profile = github.get().uri("/orgs/{org}", login).retrieve().body(Org.class);
        if (profile == null || profile.login() == null || !login.equalsIgnoreCase(profile.login())) {
            throw new IllegalStateException("Invalid organization response.");
        }
        var repositories = new LinkedHashMap<Long, DeveloperRepository>();
        boolean hasNext = false;
        for (int page = 1; page <= REPOSITORY_PAGES; page++) {
            int current = page;
            var response = github.get().uri(builder -> builder.path("/orgs/{org}/repos")
                    .queryParam("type", "public").queryParam("sort", "updated").queryParam("direction", "desc")
                    .queryParam("per_page", PAGE_SIZE).queryParam("page", current).build(login))
                    .retrieve().toEntity(new ParameterizedTypeReference<List<GitHubRepositoryResponse>>() {});
            if (response.getBody() == null) throw new IllegalStateException("Missing organization repositories.");
            for (var repository : response.getBody()) {
                if (!repository.privateRepository() && (repository.visibility() == null || "public".equals(repository.visibility()))) {
                    repositories.putIfAbsent(repository.id(), new DeveloperRepository(
                            repository.id(), repository.name(), repository.description(), repository.language(),
                            repository.stars(), repository.forks(), repository.createdAt(), repository.updatedAt(),
                            repository.fork(), repository.archived(), repository.pushedAt(), repository.issuesEnabled(),
                            repository.openItems() != null && repository.openItems() >= 0 ? repository.openItems() : null));
                }
            }
            hasNext = next(response);
            if (!hasNext) break;
        }
        Integer publicRepos = profile.publicRepos() != null && profile.publicRepos() >= 0 ? profile.publicRepos() : null;
        return new OrganizationOverview(profile.login(), profile.name(), profile.description(), publicRepos,
                new RepositoryOverview(List.copyOf(repositories.values()), hasNext));
    }

    private OrganizationMembers loadMembers(String login) {
        var users = new LinkedHashMap<String, String>();
        boolean hasNext = false;
        for (int page = 1; page <= MEMBER_PAGES; page++) {
            int current = page;
            var response = github.get().uri(builder -> builder.path("/orgs/{org}/public_members")
                    .queryParam("per_page", PAGE_SIZE).queryParam("page", current).build(login))
                    .retrieve().toEntity(new ParameterizedTypeReference<List<Member>>() {});
            if (response.getBody() == null) throw new IllegalStateException("Missing organization members.");
            for (Member member : response.getBody()) {
                // The existing comparison UI supports ordinary GitHub usernames.
                String key;
                try { key = GitHubUsername.normalize(member.login()); }
                catch (IllegalArgumentException unsupportedLogin) { continue; }
                users.putIfAbsent(key, member.login());
            }
            hasNext = next(response);
            if (!hasNext) break;
        }
        return new OrganizationMembers(List.copyOf(users.values()), hasNext);
    }

    private boolean next(ResponseEntity<?> response) {
        // Never follow upstream link URLs or redirects; request only fixed routes.
        return response.getHeaders().getOrEmpty("Link").stream().anyMatch(link -> link.contains("rel=\"next\""));
    }

    void bindCacheMetrics(MeterRegistry registry) {
        CaffeineCacheMetrics.monitor(registry, organizations, "github.organizations");
        CaffeineCacheMetrics.monitor(registry, members, "github.organization.members");
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Org(String login, String name, String description, @JsonProperty("public_repos") Integer publicRepos) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Member(String login) {}
}
