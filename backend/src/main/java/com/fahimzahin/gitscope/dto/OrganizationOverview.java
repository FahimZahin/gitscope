package com.fahimzahin.gitscope.dto;

public record OrganizationOverview(
        String login, String name, String description, Integer publicRepos,
        RepositoryOverview repositoryOverview
) {}
