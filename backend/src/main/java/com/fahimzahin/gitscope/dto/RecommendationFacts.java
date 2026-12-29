package com.fahimzahin.gitscope.dto;

import java.time.Instant;
import java.time.Duration;
import java.time.format.DateTimeParseException;

/** Only aggregate public repository metadata. Safe to send without repository names or account identity. */
public record RecommendationFacts(
        int loaded, boolean truncated, int original, int archived,
        int reviewable, int inactive, int unknownPush, int missingDescriptions,
        int knownBacklogs, long openItems
) {
    public static RecommendationFacts from(RepositoryOverview overview, Instant now) {
        int original = 0, archived = 0, reviewable = 0, inactive = 0, unknownPush = 0, missingDescriptions = 0, knownBacklogs = 0;
        long openItems = 0;
        for (var repo : overview.repositories()) {
            if (!repo.fork()) original++;
            if (repo.archived()) archived++;
            if (repo.fork() || repo.archived()) continue;
            reviewable++;
            if (repo.description() == null || repo.description().isBlank()) missingDescriptions++;
            if (repo.openItems() != null && repo.openItems() >= 0) {
                knownBacklogs++;
                openItems += repo.openItems();
            }
            try {
                if (repo.pushedAt() == null) unknownPush++;
                else {
                    Instant pushed = Instant.parse(repo.pushedAt());
                    if (pushed.isAfter(now)) unknownPush++;
                    else if (Duration.between(pushed, now).toDays() >= 90) inactive++;
                }
            } catch (DateTimeParseException invalid) { unknownPush++; }
        }
        return new RecommendationFacts(overview.repositories().size(), overview.truncated(), original, archived,
                reviewable, inactive, unknownPush, missingDescriptions, knownBacklogs, openItems);
    }
}
