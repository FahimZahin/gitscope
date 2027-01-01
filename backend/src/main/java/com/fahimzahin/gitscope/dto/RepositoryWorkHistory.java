package com.fahimzahin.gitscope.dto;

import java.util.List;

public record RepositoryWorkHistory(String asOf, Counts counts, boolean issuesTruncated, boolean pullsTruncated, List<Entry> items) {
    public record Counts(int openIssues, int closedIssues, int openPulls, int closedPulls, int mergedPulls) {}
    public record Entry(int number, String kind, String title, String state, boolean draft, String createdAt, String finishedAt) {}
}
