package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.persistence.AccountStore;
import com.fahimzahin.gitscope.persistence.RepositoryMonitorStore;
import io.micrometer.core.instrument.MeterRegistry;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Set;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** No session, GitHub API calls, payload logging or arbitrary event text. */
@RestController
public class GitHubWebhookController {
    private static final Set<String> EVENTS = Set.of("ping", "push", "issues", "pull_request", "release");
    private final JsonMapper json = JsonMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY, DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
    private final AccountStore accounts;
    private final RepositoryMonitorStore monitors;
    private final MeterRegistry metrics;
    private final long owner;
    private final byte[] secret;

    public GitHubWebhookController(AccountStore accounts, RepositoryMonitorStore monitors, MeterRegistry metrics,
            @Value("${GITSCOPE_MONITOR_OWNER_ID:0}") long owner,
            @Value("${GITSCOPE_WEBHOOK_SECRET:}") String secret) {
        this.accounts = accounts;
        this.monitors = monitors;
        this.metrics = metrics;
        this.owner = owner;
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
    }

    @PostMapping(path = "/api/webhooks/github", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Void> receive(
            @RequestHeader(value = "X-Hub-Signature-256", required = false) String signature,
            @RequestHeader(value = "X-GitHub-Delivery", required = false) String delivery,
            @RequestHeader(value = "X-GitHub-Event", required = false) String event,
            @RequestBody(required = false) byte[] body) {
        if (owner <= 0 || secret.length < 32 || !accounts.enabled()) return result(503, "disabled");
        if (body == null || body.length == 0 || !validSignature(signature, body)) return result(401, "signature");
        if (delivery == null || !delivery.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
                || event == null) return result(400, "invalid");
        if (!EVENTS.contains(event)) return result(204, "ignored");
        JsonNode payload;
        try { payload = json.readTree(body); }
        catch (RuntimeException ex) { return result(400, "invalid"); }
        if (payload == null || !payload.isObject()) return result(400, "invalid");
        if ("ping".equals(event)) return result(204, "ping");
        JsonNode repo = payload.path("repository");
        // Fail closed for private or internal repositories and absent identity.
        if (!repo.path("private").isBoolean() || repo.path("private").asBoolean()
                || !"public".equals(repo.path("visibility").asText())
                || !repo.path("id").isIntegralNumber() || !repo.path("id").canConvertToLong()
                || repo.path("id").asLong() <= 0) return result(204, "ignored");
        String message = eventMessage(event, payload);
        if (message == null) return result(204, "ignored");
        String digest;
        try { digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(body)); }
        catch (NoSuchAlgorithmException ex) { throw new IllegalStateException("SHA-256 unavailable."); }
        var outcome = monitors.recordWebhook(owner, repo.path("id").asLong(), delivery.toLowerCase(java.util.Locale.ROOT),
                digest, message, Instant.now());
        return result(204, outcome.name().toLowerCase(java.util.Locale.ROOT));
    }

    private boolean validSignature(String signature, byte[] body) {
        if (signature == null || !signature.matches("sha256=[0-9a-f]{64}")) return false;
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return MessageDigest.isEqual(mac.doFinal(body), HexFormat.of().parseHex(signature.substring(7)));
        } catch (java.security.GeneralSecurityException ex) {
            throw new IllegalStateException("HMAC unavailable.");
        }
    }

    private static String eventMessage(String event, JsonNode payload) {
        String action = payload.path("action").asText();
        return switch (event) {
            case "push" -> payload.path("ref").isString() && payload.path("after").isString()
                    && payload.path("before").isString() ? "GitHub event: Push received." : null;
            case "issues" -> payload.path("issue").isObject() && Set.of("opened", "closed", "reopened").contains(action)
                    ? "GitHub event: Issue " + action + "." : null;
            case "pull_request" -> payload.path("pull_request").isObject() && Set.of("opened", "closed", "reopened").contains(action)
                    ? "GitHub event: Pull request " + action + "." : null;
            case "release" -> payload.path("release").isObject() && "published".equals(action)
                    ? "GitHub event: Release published." : null;
            default -> null;
        };
    }

    private ResponseEntity<Void> result(int status, String outcome) {
        metrics.counter("gitscope.webhook.deliveries", "outcome", outcome).increment();
        return ResponseEntity.status(status).build();
    }
}
