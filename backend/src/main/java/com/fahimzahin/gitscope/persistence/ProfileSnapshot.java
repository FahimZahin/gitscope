package com.fahimzahin.gitscope.persistence;

import com.fahimzahin.gitscope.service.GitHubUsername;
import java.net.URI;
import java.util.Locale;

public record ProfileSnapshot(String username, String key, String name, String avatarUrl) {
    public static ProfileSnapshot create(String username, String name, String avatarUrl) {
        String key = GitHubUsername.normalize(username);
        String display = name == null ? "" : name.replace(String.valueOf((char) 0), "").strip();
        if (display.isEmpty()) display = username;
        // PostgreSQL VARCHAR counts Unicode characters, not UTF-16 units.
        if (display.codePointCount(0, display.length()) > 120) {
            display = display.substring(0, display.offsetByCodePoints(0, 120));
        }
        return new ProfileSnapshot(username, key, display, safeAvatar(avatarUrl));
    }

    private static String safeAvatar(String value) {
        if (value == null || value.length() > 2048) return null;
        try {
            URI uri = URI.create(value);
            String host = uri.getHost();
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getUserInfo() == null
                    && uri.getPort() == -1 && host != null
                    && host.toLowerCase(Locale.ROOT).matches("avatars[0-9]*\\.githubusercontent\\.com")
                    && uri.toASCIIString().length() <= 2048
                    ? uri.toASCIIString() : null;
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }
}
