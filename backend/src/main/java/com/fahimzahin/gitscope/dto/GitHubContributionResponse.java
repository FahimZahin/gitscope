package com.fahimzahin.gitscope.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record GitHubContributionResponse(Data data, List<GraphQlError> errors) {
    public record Data(User user) {}
    public record User(Collection contributionsCollection) {}
    public record Collection(Calendar contributionCalendar) {}
    public record Calendar(Integer totalContributions, List<Week> weeks) {}
    public record Week(List<Day> contributionDays) {}
    public record Day(String date, Integer contributionCount, String contributionLevel) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record GraphQlError(String type) {}
}
