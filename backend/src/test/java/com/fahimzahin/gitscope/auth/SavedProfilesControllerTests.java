package com.fahimzahin.gitscope.auth;

import com.fahimzahin.gitscope.persistence.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import static org.junit.jupiter.api.Assertions.*;

class SavedProfilesControllerTests {
    @Test
    void onlyAnAuthenticatedSessionWithMatchingCsrfCanAccessItsOwnRecords() {
        var owner = new AtomicLong();
        var store = new AccountStore("jdbc:postgresql://localhost/db", "", "") {
            @Override public List<SavedProfile> list(long id) { owner.set(id); return List.of(); }
            @Override public List<SavedProfile> save(long id, ProfileSnapshot snapshot) {
                owner.set(id);
                assertEquals("octocat", snapshot.key());
                return List.of();
            }
            @Override public List<SavedProfile> remove(long id, String key) { owner.set(id); return List.of(); }
        };
        var controller = new SavedProfilesController(store);
        var request = new MockHttpServletRequest();
        try {
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
            assertEquals(401, assertThrows(DatabaseException.class, () -> controller.list("csrf")).status());
            var signedIn = new MockHttpServletRequest();
            var account = new OAuthAccount(123, "token", "developer", null, null);
            signedIn.getSession().setAttribute(GitHubCredentials.ACCOUNT, account);
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(signedIn));
            assertEquals(403, assertThrows(DatabaseException.class, () -> controller.remove("wrong", "Octocat")).status());
            controller.save(account.csrf(), "Octocat", new SavedProfilesController.SaveRequest("Octocat", null));
            assertEquals(123, owner.get());
            var other = new MockHttpServletRequest();
            var otherAccount = new OAuthAccount(456, "other", "another", null, null);
            other.getSession().setAttribute(GitHubCredentials.ACCOUNT, otherAccount);
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(other));
            assertEquals(403, assertThrows(DatabaseException.class, () -> controller.list(account.csrf())).status());
            controller.list(otherAccount.csrf());
            assertEquals(456, owner.get());
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
    }
}
