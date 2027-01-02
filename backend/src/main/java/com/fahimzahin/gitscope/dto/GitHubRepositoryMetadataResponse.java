package com.fahimzahin.gitscope.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record GitHubRepositoryMetadataResponse(Data data, List<GitHubContributionResponse.GraphQlError> errors) {
    public record Data(Repository repository) {}
    public record Repository(String nameWithOwner, Boolean isPrivate, String visibility, License licenseInfo,
            Branch defaultBranchRef, String homepageUrl, Boolean isEmpty, Boolean isTemplate,
            Boolean hasIssuesEnabled, Boolean hasPullRequestsEnabled, Boolean hasWikiEnabled,
            Boolean hasDiscussionsEnabled, Topics repositoryTopics) {}
    public record License(String name, String spdxId, Boolean pseudoLicense) {}
    public record Branch(String name) {}
    public record Topics(Integer totalCount, PageInfo pageInfo, List<TopicNode> nodes) {}
    public record PageInfo(Boolean hasNextPage) {}
    public record TopicNode(Topic topic) {}
    public record Topic(String name) {}
}
