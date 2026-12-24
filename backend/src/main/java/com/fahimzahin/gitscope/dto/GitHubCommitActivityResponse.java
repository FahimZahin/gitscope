package com.fahimzahin.gitscope.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;
import java.util.Map;

@JsonIgnoreProperties(ignoreUnknown = true)
public record GitHubCommitActivityResponse(Data data, List<GitHubContributionResponse.GraphQlError> errors) {
    public record Data(Map<String, Counts> user) {}
    public record Counts(Integer totalCommitContributions, Integer totalRepositoriesWithContributedCommits,
                         Integer restrictedContributionsCount) {}
}
