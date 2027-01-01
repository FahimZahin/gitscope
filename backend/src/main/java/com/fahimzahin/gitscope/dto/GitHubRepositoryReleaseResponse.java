package com.fahimzahin.gitscope.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record GitHubRepositoryReleaseResponse(Data data, List<GitHubContributionResponse.GraphQlError> errors) {
    public record Data(Repository repository) {}
    public record Repository(String nameWithOwner, Boolean isPrivate, String visibility, Releases releases) {}
    public record Releases(PageInfo pageInfo, List<Node> nodes) {}
    public record PageInfo(Boolean hasNextPage) {}
    public record Node(String tagName, String name, String publishedAt, Boolean isDraft, Boolean isPrerelease, Assets releaseAssets) {}
    public record Assets(Integer totalCount) {}
}
