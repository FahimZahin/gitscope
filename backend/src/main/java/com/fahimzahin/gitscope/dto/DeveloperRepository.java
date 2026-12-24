package com.fahimzahin.gitscope.dto;

public record DeveloperRepository(
        long id,
        String name,
        String description,
        String language,
        int stars,
        int forks,
        String updatedAt,
        boolean fork,
        boolean archived
) {}
