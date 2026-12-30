package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.persistence.RepositoryMonitorStore.ScheduledAlert;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
public class MonitorEmailService {
    private static final Logger LOG = LoggerFactory.getLogger(MonitorEmailService.class);
    private final boolean enabled;
    private final String key, from, to;
    private final RestClient client;

    @Autowired
    public MonitorEmailService(@Value("${GITSCOPE_MONITOR_EMAIL_ENABLED:false}") boolean enabled,
            @Value("${GITSCOPE_MONITOR_EMAIL_API_KEY:}") String key,
            @Value("${GITSCOPE_MONITOR_EMAIL_FROM:}") String from,
            @Value("${GITSCOPE_MONITOR_EMAIL_TO:}") String to) {
        this(enabled, key, from, to, emailClient());
    }

    MonitorEmailService(boolean enabled, String key, String from, String to, RestClient client) {
        this.enabled = enabled; this.key = key.trim(); this.from = from.trim(); this.to = to.trim(); this.client = client;
    }

    private static RestClient emailClient() {
        var factory = new JdkClientHttpRequestFactory(java.net.http.HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5)).followRedirects(java.net.http.HttpClient.Redirect.NEVER).build());
        factory.setReadTimeout(Duration.ofSeconds(15));
        return RestClient.builder().baseUrl("https://api.resend.com").requestFactory(factory).build();
    }

    static boolean singleAddress(String value) {
        return value.length() <= 254 && value.matches("[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]+\\.[A-Za-z]{2,63}");
    }

    public boolean available() {
        return enabled && !key.isBlank() && singleAddress(from) && singleAddress(to);
    }

    // A fixed, operator-configured destination; no email address is accepted from a browser.
    Map<String,Object> payload(ScheduledAlert alert) {
        return Map.of("from", from, "to", List.of(to), "subject", "GitScope repository change",
                "text", alert.username() + "/" + alert.repositoryName() + "\n" + alert.message()
                        + "\n\nAn automatic public repository check observed this change. See your GitScope alert inbox.");
    }

    public boolean send(ScheduledAlert alert) {
        if (!available()) return false;
        try {
            var response = client.post().uri("/emails").headers(headers -> headers.setBearerAuth(key))
                    .contentType(MediaType.APPLICATION_JSON).body(payload(alert)).retrieve().toBodilessEntity();
            if (response.getStatusCode().is2xxSuccessful()) return true;
        } catch (RuntimeException ignored) {
            // Never log response bodies, addresses, API keys or repository details.
        }
        LOG.warn("Repository notification delivery attempt failed; saved alert remains available.");
        return false;
    }
}
