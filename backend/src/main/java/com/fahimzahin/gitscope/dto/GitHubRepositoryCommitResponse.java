package com.fahimzahin.gitscope.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record GitHubRepositoryCommitResponse(Data data, List<GitHubContributionResponse.GraphQlError> errors) {
    public record Data(Repository repository) {}
    public record Repository(String nameWithOwner, Boolean isPrivate, String visibility, Ref defaultBranchRef) {}
    public record Ref(String name, Target target) {}
    public record Target(History history) {}
    public record History(PageInfo pageInfo, List<Node> nodes) {}
    public record PageInfo(Boolean hasNextPage) {}
    public record Node(String oid, String messageHeadline, String committedDate, Author author) {}
    public record Author(User user) {}
    public record User(String login) {}
}
