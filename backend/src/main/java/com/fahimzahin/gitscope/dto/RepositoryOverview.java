package com.fahimzahin.gitscope.dto;

import java.util.List;

public record RepositoryOverview(
        List<DeveloperRepository> repositories,
        boolean truncated
) {}
