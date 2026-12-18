package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.dto.DeveloperProfile;
import com.fahimzahin.gitscope.dto.GitHubUserResponse;

import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
public class GitHubProfileService {

    private static final Pattern USERNAME_PATTERN =
            Pattern.compile(
                    "^[A-Za-z0-9](?:[A-Za-z0-9]|-(?!-)){0,38}$"
            );

    private final RestClient githubRestClient;

    public GitHubProfileService(RestClient githubRestClient) {
        this.githubRestClient = githubRestClient;
    }

    public DeveloperProfile getProfile(String username) {

        if (username == null
                || !USERNAME_PATTERN.matcher(username).matches()
                || username.endsWith("-")) {

            throw new IllegalArgumentException(
                    "Invalid GitHub username."
            );
        }

        GitHubUserResponse user = githubRestClient
                .get()
                .uri("/users/{username}", username)
                .retrieve()
                .body(GitHubUserResponse.class);

        if (user == null || user.login() == null) {
            throw new IllegalStateException(
                    "GitHub returned an empty profile."
            );
        }

        String displayName =
                user.name() == null || user.name().isBlank()
                        ? user.login()
                        : user.name();

        return new DeveloperProfile(
                user.login(),
                displayName,
                user.bio(),
                user.location(),
                user.company(),
                user.blog(),
                user.avatarUrl(),
                user.profileUrl(),
                user.publicRepos(),
                user.publicGists(),
                user.followers(),
                user.following(),
                user.createdAt(),
                user.updatedAt()
        );
    }
}