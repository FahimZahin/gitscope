package com.fahimzahin.gitscope.dto;

import java.util.List;

public record RepositoryCommitHistory(String branch, String asOf, boolean truncated, List<Entry> commits) {
    public record Entry(String sha, String headline, String committedAt, String authorLogin) {}
}
