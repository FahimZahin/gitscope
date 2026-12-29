package com.fahimzahin.gitscope.persistence;

import com.fahimzahin.gitscope.dto.DeveloperRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;

public record RepositoryWatchObservation(String name, int stars, int forks, Integer openItems,
                                         Instant pushedAt, boolean archived, Instant checkedAt) {
    public static RepositoryWatchObservation capture(DeveloperRepository repo, Instant now) {
        if (repo.name() == null || !repo.name().matches("[A-Za-z0-9_.-]{1,100}") ||
                ".".equals(repo.name()) || "..".equals(repo.name()) || repo.stars() < 0 || repo.forks() < 0)
            throw new IllegalStateException("Invalid public repository metadata.");
        Instant pushed = null;
        try {
            if (repo.pushedAt() != null) {
                Instant candidate = Instant.parse(repo.pushedAt());
                if (!candidate.isAfter(now)) pushed = candidate;
            }
        } catch (DateTimeParseException ignored) { /* unknown */ }
        return new RepositoryWatchObservation(repo.name(), repo.stars(), repo.forks(),
                repo.openItems() != null && repo.openItems() >= 0 ? repo.openItems() : null,
                pushed, repo.archived(), now);
    }

    public List<String> changesFrom(RepositoryWatchObservation previous) {
        if (!checkedAt.isAfter(previous.checkedAt())) return List.of();
        List<String> changes = new ArrayList<>();
        if (!name.equals(previous.name())) changes.add("Repository name changed from " + previous.name() + " to " + name);
        change(changes, "Stars", previous.stars(), stars);
        change(changes, "Forks", previous.forks(), forks);
        if (openItems != null && previous.openItems() != null) change(changes, "Open issues + PRs", previous.openItems(), openItems);
        if (pushedAt != null && previous.pushedAt() != null && pushedAt.isAfter(previous.pushedAt()))
            changes.add("GitHub reports a newer last push");
        if (archived != previous.archived()) changes.add(archived ? "Repository archived" : "Repository unarchived");
        if (!archived && !previous.archived() && pushedAt != null && pushedAt.equals(previous.pushedAt())
                && Duration.between(pushedAt, previous.checkedAt()).toDays() < 90
                && Duration.between(pushedAt, checkedAt).toDays() >= 90)
            changes.add("Last reported push is now at least 90 days old");
        return List.copyOf(changes);
    }

    private static void change(List<String> changes, String label, int before, int after) {
        if (before != after) {
            long delta = (long) after - before;
            changes.add(label + " " + before + " → " + after + " (" + (delta > 0 ? "+" : "") + delta + ")");
        }
    }
}
