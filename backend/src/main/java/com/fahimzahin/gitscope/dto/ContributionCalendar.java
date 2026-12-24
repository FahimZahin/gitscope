package com.fahimzahin.gitscope.dto;

import java.util.List;

public record ContributionCalendar(int totalContributions, List<ContributionDay> days) {}
