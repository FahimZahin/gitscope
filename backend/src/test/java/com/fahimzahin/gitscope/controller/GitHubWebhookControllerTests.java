package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.persistence.AccountStore;
import com.fahimzahin.gitscope.persistence.RepositoryMonitorStore;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class GitHubWebhookControllerTests {
    private static final String SECRET = "test-secret-not-used-outside-unit-tests";
    private static final String DELIVERY = "a12b3456-c789-4def-8123-456789abcdef";
    private static final String REPO = "\"repository\":{\"id\":42,\"private\":false,\"visibility\":\"public\"}";
    private static final String PUSH = "{" + REPO + ",\"ref\":\"refs/heads/main\",\"before\":\"a\",\"after\":\"b\"}";

    private static class Store extends RepositoryMonitorStore {
        int calls;
        long owner, repository;
        String message, digest;
        Store(AccountStore accounts) { super(accounts); }
        @Override
        public WebhookOutcome recordWebhook(long owner, long repo, String delivery, String digest, String message, Instant at) {
            calls++;
            this.owner = owner;
            repository = repo;
            this.message = message;
            this.digest = digest;
            return WebhookOutcome.ACCEPTED;
        }
    }
    private final AccountStore accounts = new AccountStore("jdbc:postgresql:unused", "", "");
    private final Store store = new Store(accounts);
    private final SimpleMeterRegistry metrics = new SimpleMeterRegistry();
    private final GitHubWebhookController controller = new GitHubWebhookController(accounts, store, metrics, 17, SECRET);

    private static byte[] bytes(String value) { return value.getBytes(StandardCharsets.UTF_8); }
    private static String sign(byte[] body) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(bytes(SECRET), "HmacSHA256"));
        return "sha256=" + HexFormat.of().formatHex(mac.doFinal(body));
    }
    private int send(String event, String body) throws Exception {
        byte[] data = bytes(body);
        return controller.receive(sign(data), DELIVERY, event, data).getStatusCode().value();
    }
    @Test void disabledAndTamperedDeliveriesNeverReachPersistence() throws Exception {
        byte[] body = bytes(PUSH);
        assertEquals(503, new GitHubWebhookController(accounts, store, metrics, 17, "short")
                .receive(sign(body), DELIVERY, "push", body).getStatusCode().value());
        assertEquals(401, controller.receive(null, DELIVERY, "push", body).getStatusCode().value());
        assertEquals(401, controller.receive(sign(body), DELIVERY, "push", bytes(PUSH + " ")).getStatusCode().value());
        assertEquals(400, controller.receive(sign(body), "invalid", "push", body).getStatusCode().value());
        assertEquals(0, store.calls);
    }
    @Test void acceptsOnlyRecognizedPublicEventsAndUsesFixedMessages() throws Exception {
        assertEquals(204, send("push", PUSH));
        assertEquals(17, store.owner);
        assertEquals(42, store.repository);
        assertEquals("GitHub event: Push received.", store.message);
        assertTrue(store.digest.matches("[a-f0-9]{64}"));
        assertEquals(204, send("issues", "{" + REPO + ",\"action\":\"opened\",\"issue\":{\"title\":\"secret text\"}}"));
        assertEquals("GitHub event: Issue opened.", store.message);
        assertEquals(204, send("pull_request", "{" + REPO + ",\"action\":\"closed\",\"pull_request\":{}}"));
        assertEquals("GitHub event: Pull request closed.", store.message);
        assertEquals(204, send("release", "{" + REPO + ",\"action\":\"published\",\"release\":{}}"));
        assertEquals("GitHub event: Release published.", store.message);
        assertEquals(4, store.calls);
        assertEquals(204, send("push", PUSH.replace("false", "true")));
        assertEquals(204, send("push", PUSH.replace("public", "internal")));
        assertEquals(204, send("push", PUSH.replace(",\"visibility\":\"public\"", "")));
        assertEquals(204, send("issues", PUSH));
        assertEquals(204, send("star", PUSH));
        assertEquals(204, send("ping", "{}"));
        assertEquals(4, store.calls);
    }
    @Test void rejectsMalformedOrAmbiguousJsonAfterSignatureValidation() throws Exception {
        assertEquals(400, send("push", "{"));
        assertEquals(400, send("push", "[]"));
        assertEquals(400, send("push", PUSH + "{}"));
        assertEquals(400, send("push", PUSH.replace("\"id\":42", "\"id\":42,\"id\":43")));
        assertEquals(0, store.calls);
    }
    @Test void signedHttpPingTraversesSecurityFilterAndByteArrayConverter() throws Exception {
        var mvc = org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup(controller)
                .addFilters(new com.fahimzahin.gitscope.security.ApiSecurityFilter(metrics, false)).build();
        byte[] data = bytes("{\"zen\":\"local ping\"}");
        var request = org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/webhooks/github")
                .contentType("application/json").content(data)
                .header("X-GitHub-Delivery", DELIVERY).header("X-GitHub-Event", "ping")
                .header("X-Hub-Signature-256", sign(data));
        assertEquals(204, mvc.perform(request).andReturn().getResponse().getStatus());
        assertEquals(0, store.calls);
    }
}
