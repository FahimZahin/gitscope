package com.fahimzahin.gitscope.dto;

import java.util.List;

public record RepositoryReleaseHistory(String asOf, boolean truncated, List<Entry> releases) {
    public record Entry(String tag, String name, String publishedAt, boolean prerelease, int assetCount) {}
}
