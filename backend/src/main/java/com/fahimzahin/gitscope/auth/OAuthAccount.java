package com.fahimzahin.gitscope.auth;

// Server-side only. Do not serialize or log this class.
final class OAuthAccount {
    private final long githubId;
    private final String token;
    private final String namespace = OAuthFlow.randomValue();
    private final String csrf = OAuthFlow.randomValue();
    private final String username;
    private final String name;
    private final String avatarUrl;

    OAuthAccount(long githubId, String token, String username, String name, String avatarUrl) {
        this.githubId = githubId;
        this.token = token;
        this.username = username;
        this.name = name;
        this.avatarUrl = avatarUrl;
    }

    long githubId() { return githubId; }
    String token() { return token; }
    String namespace() { return namespace; }
    String csrf() { return csrf; }
    String username() { return username; }
    String name() { return name; }
    String avatarUrl() { return avatarUrl; }
}
