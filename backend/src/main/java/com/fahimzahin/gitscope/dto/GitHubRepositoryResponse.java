package com.fahimzahin.gitscope.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

@JsonIgnoreProperties(ignoreUnknown = true)
public record GitHubRepositoryResponse(
        long id,
        String name,
        String description,
        String language,
        @JsonProperty("stargazers_count") int stars,
        @JsonProperty("forks_count") int forks,
        @JsonProperty("created_at") String createdAt,
        @JsonProperty("updated_at") String updatedAt,
        boolean fork,
        boolean archived,
        @JsonProperty("private") boolean privateRepository,
        @JsonProperty("pushed_at") String pushedAt,
        @JsonProperty("has_issues") Boolean issuesEnabled,
        @JsonProperty("open_issues_count") Integer openItems,
        String visibility
) {}
