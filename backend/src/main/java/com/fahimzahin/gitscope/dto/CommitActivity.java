package com.fahimzahin.gitscope.dto;

import java.util.List;

public record CommitActivity(String asOf, List<Month> months) {
    public record Month(String month, int commits, int repositories, int restrictedContributions, boolean partial) {}
}
