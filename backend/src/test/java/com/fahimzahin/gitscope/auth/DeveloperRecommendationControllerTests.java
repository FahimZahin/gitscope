package com.fahimzahin.gitscope.auth;

import com.fahimzahin.gitscope.exception.AdviceException;
import com.fahimzahin.gitscope.service.AiRecommendationService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import static org.junit.jupiter.api.Assertions.*;

class DeveloperRecommendationControllerTests {
    @Test
    void rejectsAnonymousWrongCsrfAndNonOwnerBeforeFetchingRepositories() {
        var controller = new DeveloperRecommendationController(null, new AiRecommendationService("fake-key", "owner", "gpt-6.1-terra"));
        try {
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
            assertEquals(401, assertThrows(AdviceException.class, () -> controller.generate("owner", "x")).status());
            var request = new MockHttpServletRequest();
            var account = new OAuthAccount(1L, "github-token", "owner", null, null);
            request.getSession().setAttribute(GitHubCredentials.ACCOUNT, account);
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
            assertEquals(403, assertThrows(AdviceException.class, () -> controller.generate("owner", "wrong")).status());
            assertEquals(403, assertThrows(AdviceException.class, () -> controller.generate("someone", account.csrf())).status());
        } finally { RequestContextHolder.resetRequestAttributes(); }
    }
}
