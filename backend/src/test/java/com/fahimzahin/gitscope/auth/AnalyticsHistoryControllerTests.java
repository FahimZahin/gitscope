package com.fahimzahin.gitscope.auth;

import com.fahimzahin.gitscope.persistence.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import static org.junit.jupiter.api.Assertions.*;

class AnalyticsHistoryControllerTests {
    @Test
    void requiresSessionAndMatchingCsrfBeforeAnyAccess() {
        var accounts = new AccountStore("jdbc:postgresql://localhost/db", "", "");
        var owner = new AtomicLong();
        var history = new AnalyticsHistoryStore(accounts) {
            @Override public HistoryView get(long id, String username) {
                owner.set(id);
                return new HistoryView(List.of(), List.of());
            }
        };
        var controller = new AnalyticsHistoryController(accounts, history, null, null);
        try {
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
            assertEquals(401, assertThrows(DatabaseException.class, () -> controller.get("csrf", "octocat")).status());
            assertEquals(401, assertThrows(DatabaseException.class, () -> controller.capture("csrf", "octocat")).status());
            assertEquals(401, assertThrows(DatabaseException.class, () -> controller.delete("csrf", "octocat")).status());
            var request = new MockHttpServletRequest();
            var account = new OAuthAccount(12, "token", "owner", null, null);
            request.getSession().setAttribute(GitHubCredentials.ACCOUNT, account);
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
            assertEquals(403, assertThrows(DatabaseException.class, () -> controller.capture("wrong", "octocat")).status());
            controller.get(account.csrf(), "octocat");
            assertEquals(12, owner.get());
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
    }
}
