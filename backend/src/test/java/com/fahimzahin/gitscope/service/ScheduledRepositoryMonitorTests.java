package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.fahimzahin.gitscope.dto.*;
import com.fahimzahin.gitscope.persistence.*;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import static org.junit.jupiter.api.Assertions.*;

class ScheduledRepositoryMonitorTests {
    private static final Instant NOW = Instant.parse("2026-12-30T00:00:00Z");
    private static final long OWNER = 123;
    private final AccountStore accounts = new AccountStore("jdbc:postgresql://fixture/test", "test", "test");
    private final RepositoryMonitorStore.Watch watch = new RepositoryMonitorStore.Watch(
            1,"example",42,"sample",1,0,null,null,false,NOW.minusSeconds(21600).toString(),true,NOW.toString());

    private class Store extends RepositoryMonitorStore {
        int claims, finishes;
        boolean changes = true;
        Store() { super(ScheduledRepositoryMonitorTests.this.accounts); }
        @Override public Optional<Watch> claimDue(long owner, Instant now) {
            assertEquals(OWNER,owner); claims++; return Optional.of(watch);
        }
        @Override public Optional<ScheduledAlert> finishScheduled(long owner, long id, Instant claimedAt, RepositoryWatchObservation observation) {
            assertEquals(OWNER,owner); assertEquals(1,id); assertEquals(NOW,claimedAt);
            assertEquals(NOW,observation.checkedAt()); finishes++;
            return changes ? Optional.of(new ScheduledAlert("example","sample","Stars increased")) : Optional.empty();
        }
    }

    private static class Mail extends MonitorEmailService {
        int sends;
        Mail() { super(true,"fixture","sender@example.com","owner@example.com",null); }
        @Override public boolean send(RepositoryMonitorStore.ScheduledAlert alert) { sends++; return true; }
    }

    private static GitHubRepositoryService repositories(boolean present) {
        return new GitHubRepositoryService(null) {
            @Override public RepositoryOverview getRepositories(String username) {
                assertEquals("example",username);
                return new RepositoryOverview(present ? List.of(new DeveloperRepository(42,"sample",null,null,2,0,null,null,false,false,null,null,null)) : List.of(),false);
            }
        };
    }

    @Test void disabledAndLocalTokenModesNeverClaimWork() {
        var store = new Store(); var mail = new Mail();
        var off = new ScheduledRepositoryMonitor(0,accounts,store,repositories(true),GitHubCredentials.local(""),mail);
        off.runAt(NOW);
        var local = new ScheduledRepositoryMonitor(OWNER,accounts,store,repositories(true),GitHubCredentials.local("private-token"),mail);
        local.runAt(NOW);
        assertEquals(0,store.claims);
        assertFalse(off.availableFor(OWNER));
        assertFalse(local.availableFor(OWNER));
    }

    @Test void backgroundCheckEmailsOnlyCommittedChangesAndNeverInfersDeletion() {
        var store = new Store(); var mail = new Mail();
        var service = new ScheduledRepositoryMonitor(OWNER,accounts,store,repositories(true),GitHubCredentials.local(""),mail);
        assertTrue(service.availableFor(OWNER));
        assertFalse(service.availableFor(OWNER+1));
        var view = new RepositoryMonitorStore.MonitorView(List.of(),List.of());
        assertFalse(service.decorate(OWNER+1,view).emailAvailable());
        assertTrue(service.decorate(OWNER,view).emailAvailable());
        service.runAt(NOW);
        assertEquals(1,store.finishes); assertEquals(1,mail.sends);
        store.changes = false;
        service.runAt(NOW);
        assertEquals(2,store.finishes); assertEquals(1,mail.sends);
        new ScheduledRepositoryMonitor(OWNER,accounts,store,repositories(false),GitHubCredentials.local(""),mail).runAt(NOW);
        assertEquals(2,store.finishes); assertEquals(1,mail.sends);
    }

    @Test void emailIsOptInFixedDestinationAndFailureDoesNotThrow() throws Exception {
        var calls = new AtomicInteger();
        var body = new AtomicReference<String>();
        var authorization = new AtomicReference<String>();
        var code = new AtomicInteger(200);
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/emails", exchange -> {
            calls.incrementAndGet();
            authorization.set(exchange.getRequestHeaders().getFirst("Authorization"));
            body.set(new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
            exchange.sendResponseHeaders(code.get(),-1); exchange.close();
        });
        server.start();
        try {
            var client = RestClient.builder().baseUrl("http://127.0.0.1:"+server.getAddress().getPort()).build();
            var alert = new RepositoryMonitorStore.ScheduledAlert("example","sample","Stars 1 → 2");
            assertFalse(new MonitorEmailService(false,"fixture","sender@example.com","owner@example.com",client).send(alert));
            assertFalse(new MonitorEmailService(true,"fixture","sender@example.com","a@example.com,b@example.com",client).send(alert));
            assertEquals(0,calls.get());
            var email = new MonitorEmailService(true,"fixture","sender@example.com","owner@example.com",client);
            assertTrue(email.send(alert));
            assertEquals("Bearer fixture",authorization.get());
            assertTrue(body.get().contains("owner@example.com"));
            assertTrue(body.get().contains("Stars 1 → 2"));
            code.set(503);
            assertFalse(email.send(alert));
            assertEquals(2,calls.get());
        } finally { server.stop(0); }
    }
}
