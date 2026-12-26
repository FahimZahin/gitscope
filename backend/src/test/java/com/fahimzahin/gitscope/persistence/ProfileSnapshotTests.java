package com.fahimzahin.gitscope.persistence;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ProfileSnapshotTests {
    @Test
    void validatesAndNormalizesSnapshotWithoutStoringCredentials() {
        var profile = ProfileSnapshot.create("OctoCat", "  Octocat  ", "https://avatars.githubusercontent.com/u/1?v=4");
        assertEquals("octocat", profile.key());
        assertEquals("Octocat", profile.name());
        assertNotNull(profile.avatarUrl());
        assertNull(ProfileSnapshot.create("Octocat", null, "https://evil.example/a").avatarUrl());
        assertNull(ProfileSnapshot.create("Octocat", "", "https://user:pass@avatars.githubusercontent.com/a").avatarUrl());
        assertEquals("Octocat", ProfileSnapshot.create("Octocat", "", null).name());
        assertThrows(IllegalArgumentException.class, () -> ProfileSnapshot.create("../bad", null, null));
        String longName = "😀".repeat(125);
        String shortened = ProfileSnapshot.create("Octocat", longName, null).name();
        assertEquals(120, shortened.codePointCount(0, shortened.length()));
    }
}
