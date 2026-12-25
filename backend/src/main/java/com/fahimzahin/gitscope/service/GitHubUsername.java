package com.fahimzahin.gitscope.service;

import java.util.Locale;
import java.util.regex.Pattern;

public final class GitHubUsername {

    private static final Pattern PATTERN =
            Pattern.compile("^[A-Za-z0-9](?:[A-Za-z0-9]|-(?!-)){0,38}$");

    private GitHubUsername() {}

    public static String normalize(String username) {
        if (username == null || !PATTERN.matcher(username).matches()
                || username.endsWith("-")) {
            throw new IllegalArgumentException("Invalid GitHub username.");
        }

        return username.toLowerCase(Locale.ROOT);
    }
}
