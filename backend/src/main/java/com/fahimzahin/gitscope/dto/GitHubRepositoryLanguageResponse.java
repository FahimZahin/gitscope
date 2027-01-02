package com.fahimzahin.gitscope.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record GitHubRepositoryLanguageResponse(Data data, List<GitHubContributionResponse.GraphQlError> errors) {
    public record Data(Repository repository) {}
    public record Repository(String nameWithOwner, Boolean isPrivate, String visibility, Connection languages) {}
    public record Connection(Integer totalCount, Integer totalSize, PageInfo pageInfo, List<Edge> edges) {}
    public record PageInfo(Boolean hasNextPage) {}
    public record Edge(Integer size, Node node) {}
    public record Node(String name) {}
}
