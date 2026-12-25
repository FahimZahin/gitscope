package com.fahimzahin.gitscope.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;

final class OAuthFlow {
    private static final SecureRandom RANDOM = new SecureRandom();
    private OAuthFlow() {}

    static String randomValue() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String challenge(String verifier) {
        try {
            return Base64.getUrlEncoder().withoutPadding().encodeToString(
                    MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 unavailable");
        }
    }

    static boolean matches(String expected, String supplied) {
        return supplied != null && MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                supplied.getBytes(StandardCharsets.UTF_8));
    }

    record Pending(String state, String verifier, Instant expiresAt) {
        static Pending create(Instant now) {
            return new Pending(randomValue(), randomValue(), now.plusSeconds(600));
        }

        boolean valid(String supplied, Instant now) {
            return now.isBefore(expiresAt) && matches(state, supplied);
        }
    }
}
