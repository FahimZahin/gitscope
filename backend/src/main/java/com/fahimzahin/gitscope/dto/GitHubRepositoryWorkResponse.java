package com.fahimzahin.gitscope.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record GitHubRepositoryWorkResponse(Data data, List<GitHubContributionResponse.GraphQlError> errors) {
    public record Data(Repository repository) {}
    public record Repository(String nameWithOwner, Boolean isPrivate, String visibility, Count openIssues, Count closedIssues,
                             Count openPulls, Count closedPulls, Count mergedPulls, Connection issues, Connection pulls) {}
    public record Count(Integer totalCount) {}
    public record Connection(PageInfo pageInfo, List<Node> nodes) {}
    public record PageInfo(Boolean hasNextPage) {}
    public record Node(Integer number, String title, String state, Boolean isDraft, String createdAt, String closedAt, String mergedAt) {}
}
