package com.fahimzahin.gitscope.dto;

public record DeveloperRepository(
        long id,
        String name,
        String description,
        String language,
        int stars,
        int forks,
        String createdAt,
        String updatedAt,
        boolean fork,
        boolean archived,
        String pushedAt,
        Boolean issuesEnabled,
        Integer openItems
) {}
