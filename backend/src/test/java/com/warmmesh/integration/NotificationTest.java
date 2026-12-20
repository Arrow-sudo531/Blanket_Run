package com.warmmesh.integration;

import com.amazonaws.services.lambda.runtime.events.DynamodbEvent;
import com.amazonaws.services.lambda.runtime.events.models.dynamodb.AttributeValue;
import com.amazonaws.services.lambda.runtime.events.models.dynamodb.StreamRecord;
import com.fasterxml.jackson.databind.JsonNode;
import com.sun.net.httpserver.HttpServer;
import com.warmmesh.handler.NotificationHandler;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.DeliveryRepository;
import com.warmmesh.repository.DeviceRepository;
import com.warmmesh.repository.DynamoGateway;
import com.warmmesh.repository.VolunteerRepository;
import com.warmmesh.service.NotificationService;
import com.warmmesh.service.PushSender.Message;
import com.warmmesh.service.aws.ExpoPush;
import com.warmmesh.support.DispatchApiTest;
import org.junit.jupiter.api.Test;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

class NotificationTest extends DispatchApiTest {

    private final List<Message> sent = new ArrayList<>();
    private Set<String> gone = Set.of();
    private boolean down;

    private final NotificationService notifications = service();

    private NotificationService service() {
        DynamoGateway gateway = new DynamoGateway(DB);
        return new NotificationService(new AuditRepository(gateway, CONFIG.auditEventsTable()),
                new DeliveryRepository(gateway, CONFIG.deliveriesTable()),
                new VolunteerRepository(gateway, CONFIG.volunteersTable()),
                new DeviceRepository(gateway, CONFIG.devicesTable()), messages -> {
            if (down) {
                throw new IllegalStateException("Down");
            }
            sent.addAll(messages);
            return gone;
        }, Clock.systemUTC());
    }

    private static String token(int n) {
        return "ExponentPushToken[test-device-" + n + "-" + java.util.UUID.randomUUID() + "]";
    }

    private static Reply device(Map<String, String> user, String path, String token) {
        return send("POST", path, Map.of("token", token), null, user);
    }

    /** Handles every event of the entity, oldest first, as the stream would. */
    private void stream(String entityId) {
        List<JsonNode> events = allPages("/audit-events?entityId=" + entityId);
        events.reversed().forEach(e -> notifications.handle(e.get("eventId").asText()));
    }

    private List<String> titles() {
        return sent.stream().map(Message::title).toList();
    }

    @Test
    void aVolunteerHearsOnceAboutWhatOthersDid() {
        Map<String, String> volunteer = volunteer(50);
        String token = token(1);
        assertEquals(200, device(volunteer, "/devices", token).status());
        String id = collected(volunteer, 40);
        stream(id);
        stream(id);
        // Nothing about the order itself, which they have already claimed, nor about their own claim.
        assertEquals(List.of("Pickup confirmed"), titles());
        assertEquals(token, sent.getFirst().token());
        assertEquals("40 blankets for Shelter A", sent.getFirst().body());
        assertEquals(Map.of("type", "DELIVERY", "deliveryId", id), sent.getFirst().data());
    }

    @Test
    void newOrdersReachOnlyThoseWhoCouldClaimThem() {
        Map<String, String> fits = volunteer(50);
        Map<String, String> tooSmall = volunteer(10);
        Map<String, String> away = volunteer(50);
        send("PATCH", "/volunteers/me", Map.of("availability", "UNAVAILABLE", "version", 1), null, away);
        String token = token(1);
        device(fits, "/devices", token);
        device(tooSmall, "/devices", token(2));
        device(away, "/devices", token(3));
        stream(order(40));
        assertEquals(List.of(token), sent.stream().map(Message::token).toList());
        assertEquals("New delivery available", sent.getFirst().title());
    }

    @Test
    void aFailedSendIsTriedAgainAndDeadTokensAreForgotten() {
        Map<String, String> volunteer = volunteer(50);
        device(volunteer, "/devices", token(1));
        String id = collected(volunteer, 40);
        down = true;
        assertThrows(IllegalStateException.class, () -> stream(id));
        down = false;
        gone = Set.copyOf(List.of(tokenOf(volunteer)));
        stream(id);
        assertEquals(1, sent.size());
        step(volunteer, id, "report-disruption", Map.of("reason", "Flat tyre on the way"));
        step(administrator(), id, "resolve", Map.of("reason", "Tyre replaced"));
        stream(id);
        assertEquals(1, sent.size());
    }

    private String tokenOf(Map<String, String> volunteer) {
        return new DeviceRepository(new DynamoGateway(DB), CONFIG.devicesTable()).tokens(volunteer.get("sub")).getFirst();
    }

    @Test
    void aTokenBelongsToWhoeverUsedThePhoneLast() {
        Map<String, String> first = volunteer(50);
        Map<String, String> second = volunteer(50);
        String token = token(1);
        device(first, "/devices", token);
        device(second, "/devices", token);
        assertEquals(200, device(first, "/devices/remove", token).status());
        stream(collected(first, 20));
        assertFalse(titles().contains("Pickup confirmed"));
        stream(order(10));
        assertEquals(token, sent.getLast().token());
        device(second, "/devices/remove", token);
        int before = sent.size();
        stream(order(10));
        assertEquals(before, sent.size());
        assertEquals(400, device(first, "/devices", "not-a-token").status());
        assertEquals(401, device(null, "/devices", token).status());
    }

    @Test
    void theStreamHandlerReportsTheRecordItStoppedAt() {
        List<String> handled = new ArrayList<>();
        var handler = new NotificationHandler(id -> {
            if (id.equals("EVT-2")) {
                throw new IllegalStateException("Down");
            }
            handled.add(id);
        });
        DynamodbEvent event = new DynamodbEvent();
        event.setRecords(IntStream.rangeClosed(1, 3).mapToObj(i -> {
            var record = new DynamodbEvent.DynamodbStreamRecord();
            record.setDynamodb(new StreamRecord().withSequenceNumber("seq-" + i)
                    .withKeys(Map.of("eventId", new AttributeValue("EVT-" + i))));
            return record;
        }).toList());
        var failures = handler.handleRequest(event, null).getBatchItemFailures();
        assertEquals(List.of("EVT-1"), handled);
        assertEquals("seq-2", failures.getFirst().getItemIdentifier());
    }

    @Test
    void expoIsSentBatchesAndItsTicketsAreRead() throws Exception {
        List<String> bodies = new ArrayList<>();
        HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            bodies.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] reply = """
                    {"data":[{"status":"ok","id":"1"},
                    {"status":"error","message":"x","details":{"error":"DeviceNotRegistered"}}]}"""
                    .getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(bodies.size() == 3 ? 500 : 200, reply.length);
            exchange.getResponseBody().write(reply);
            exchange.close();
        });
        server.start();
        try {
            ExpoPush push = new ExpoPush(URI.create("http://localhost:" + server.getAddress().getPort() + "/"));
            List<Message> many = IntStream.range(0, 101)
                    .mapToObj(i -> new Message("token-" + i, "Title", "Body", Map.of("type", "ACCOUNT"))).toList();
            assertEquals(Set.of("token-1"), push.send(many));
            assertEquals(2, bodies.size());
            assertThrows(IllegalStateException.class, () -> push.send(many.subList(0, 2)));
        } finally {
            server.stop(0);
        }
    }
}
