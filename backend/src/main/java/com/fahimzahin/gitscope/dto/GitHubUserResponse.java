package com.fahimzahin.gitscope.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

@JsonIgnoreProperties(ignoreUnknown = true)
public record GitHubUserResponse(

        long id,

        String login,

        String name,

        String bio,

        String location,

        String company,

        String blog,

        @JsonProperty("avatar_url")
        String avatarUrl,

        @JsonProperty("html_url")
        String profileUrl,

        @JsonProperty("public_repos")
        int publicRepos,

        @JsonProperty("public_gists")
        int publicGists,

        int followers,

        int following,

        @JsonProperty("created_at")
        String createdAt,

        @JsonProperty("updated_at")
        String updatedAt

) {}