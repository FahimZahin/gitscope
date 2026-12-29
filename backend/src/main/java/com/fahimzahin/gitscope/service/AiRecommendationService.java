package com.fahimzahin.gitscope.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fahimzahin.gitscope.dto.RecommendationFacts;
import com.fahimzahin.gitscope.exception.AdviceException;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Semaphore;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Service
public class AiRecommendationService {
    private static final String INSTRUCTIONS = """
            You give practical, optional maintenance advice for a developer's public repository portfolio.
            Use only the supplied aggregate metadata. Counts apply to loaded public repositories;
            reviewable means non-archived original repositories. Open items combine issues and pull requests.
            Unknown push dates and unknown backlog counts are not zero. Inactivity is not abandonment.
            Never infer code quality, skill, productivity, working hours, security, or employment suitability.
            Do not invent repository names or facts. Do not encourage meaningless commits or gaming metrics.
            Return a concise summary and 2–4 actionable, prioritized suggestions in plain text, under 180 words.
            If no reviewable repositories exist, explain the limited evidence and suggest next steps without speculation.
            """;
    private static final int DAILY_LIMIT = 10;
    private final RestClient client;
    private final String key, owner, model;
    private final Clock clock;
    private final Semaphore slot = new Semaphore(1);
    private LocalDate day;
    private int attempts;

    @Autowired
    public AiRecommendationService(@Value("${GITSCOPE_OPENAI_API_KEY:}") String key,
            @Value("${GITSCOPE_AI_OWNER:}") String owner,
            @Value("${GITSCOPE_AI_MODEL:gpt-6.1-terra}") String model) {
        this(key, owner, model, openAiClient(), Clock.systemUTC());
    }

    AiRecommendationService(String key, String owner, String model, RestClient client, Clock clock) {
        this.key = key.trim();
        this.owner = owner.trim();
        this.model = model.trim();
        this.client = client;
        this.clock = clock;
    }

    private static RestClient openAiClient() {
        var factory = new JdkClientHttpRequestFactory(java.net.http.HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5)).followRedirects(java.net.http.HttpClient.Redirect.NEVER).build());
        factory.setReadTimeout(Duration.ofSeconds(30));
        return RestClient.builder().baseUrl("https://api.openai.com").requestFactory(factory).build();
    }

    public boolean enabledFor(String signedInUsername, String target) {
        return !key.isBlank() && !owner.isBlank() && model.matches("[A-Za-z0-9._-]{1,80}")
                && signedInUsername != null && owner.equalsIgnoreCase(signedInUsername)
                && owner.equalsIgnoreCase(target);
    }

    private synchronized void reserve() {
        LocalDate today = LocalDate.now(clock);
        if (!today.equals(day)) { day = today; attempts = 0; }
        if (attempts >= DAILY_LIMIT) throw new AdviceException(503, "Daily AI request limit reached. Try again tomorrow UTC.");
        attempts++; // Charge attempts, even provider failures, to prevent retry storms.
    }

    public String generate(String signedInUsername, String target, RecommendationFacts facts) {
        if (!enabledFor(signedInUsername, target)) throw new AdviceException(403, "AI is not enabled for this account and profile.");
        if (!slot.tryAcquire()) throw new AdviceException(503, "An AI request is already running. Try again later.");
        try {
            reserve();
            // The facts record contains only numeric and boolean aggregate fields, never user-controlled text.
            String input = "Loaded public repository aggregate: " + facts;
            Response response = client.post().uri("/v1/responses")
                    .headers(headers -> headers.setBearerAuth(key))
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("model", model, "instructions", INSTRUCTIONS, "input", input,
                            "store", false, "max_output_tokens", 750))
                    .retrieve().body(Response.class);
            return extract(response);
        } catch (RestClientException failure) {
            // Provider response bodies may contain sensitive configuration details; never return or log them.
            throw new AdviceException(502, "AI provider unavailable or request rejected. Rule-based advice remains available.");
        } finally {
            slot.release();
        }
    }

    static String extract(Response response) {
        if (response == null || !"completed".equals(response.status()) || response.output() == null)
            throw new AdviceException(502, "AI did not return a complete response. Rule-based advice remains available.");
        var text = new StringBuilder();
        for (Output output : response.output()) {
            if (output == null || !"message".equals(output.type()) || !"assistant".equals(output.role()) || output.content() == null) continue;
            for (Content content : output.content()) {
                if (content != null && "output_text".equals(content.type()) && content.text() != null) {
                    if (text.length() + content.text().length() > 3000)
                        throw new AdviceException(502, "AI response was too long. Rule-based advice remains available.");
                    text.append(content.text()).append('\n');
                }
            }
        }
        String result = text.toString().strip();
        if (result.isEmpty() || result.length() > 3000)
            throw new AdviceException(502, "No usable AI advice returned. Rule-based advice remains available.");
        return result;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Response(String status, List<Output> output) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Output(String type, String role, List<Content> content) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Content(String type, String text) {}
}
