package com.fahimzahin.gitscope.dto;

import java.util.List;

public record RepositoryLanguageComposition(String asOf, int totalCount, int totalBytes, boolean truncated, List<Language> languages) {
    public record Language(String name, int bytes) {}
}
