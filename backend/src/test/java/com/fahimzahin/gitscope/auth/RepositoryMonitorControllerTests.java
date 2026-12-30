package com.fahimzahin.gitscope.auth;

import com.fahimzahin.gitscope.persistence.DatabaseException;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import static org.junit.jupiter.api.Assertions.*;

class RepositoryMonitorControllerTests {
    @Test
    void rejectsAnonymousAndWrongCsrfBeforeStorageOrUpstreamWork() {
        var controller = new RepositoryMonitorController(null,null,null,null);
        try {
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
            assertEquals(401,assertThrows(DatabaseException.class,()->controller.get("x")).status());
            var request = new MockHttpServletRequest();
            var account = new OAuthAccount(1,"token","example",null,null);
            request.getSession().setAttribute(GitHubCredentials.ACCOUNT,account);
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
            assertEquals(403,assertThrows(DatabaseException.class,()->controller.add("x","example",42)).status());
            assertEquals(403,assertThrows(DatabaseException.class,()->controller.check("x",42)).status());
            assertEquals(403,assertThrows(DatabaseException.class,()->controller.readAll("x")).status());
            assertEquals(403,assertThrows(DatabaseException.class,()->controller.automatic("x",42,"true")).status());
        } finally { RequestContextHolder.resetRequestAttributes(); }
    }
}
