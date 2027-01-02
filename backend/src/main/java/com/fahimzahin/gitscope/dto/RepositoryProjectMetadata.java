package com.fahimzahin.gitscope.dto;

import java.util.List;

public record RepositoryProjectMetadata(String asOf, License license, String defaultBranch, String homepage,
        boolean empty, boolean template, boolean issuesEnabled, boolean pullRequestsEnabled,
        boolean wikiEnabled, boolean discussionsEnabled, int topicCount, boolean topicsTruncated, List<String> topics) {
    public record License(String name, String spdxId, boolean pseudoLicense) {}
}
