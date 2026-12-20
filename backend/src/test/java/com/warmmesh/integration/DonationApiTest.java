package com.warmmesh.integration;

import com.warmmesh.support.ApiTest;
import com.warmmesh.util.Ids;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DonationApiTest extends ApiTest {

    @Test
    void registeringStoresTheDonationStockAndAuditEvent() {
        String centreId = createCentre("Depot");
        Map<String, Object> body = donationBody(centreId, "BLANKETS", 40);
        body.put("donorName", "  Example Donor ");

        Reply reply = post("/donations", body, key());

        assertEquals(201, reply.status());
        assertEquals("Depot", reply.body().get("centreName").asText());
        assertEquals("Example Donor", reply.body().get("donorName").asText());
        assertEquals("Test ADMIN", reply.body().get("recordedByName").asText());
        String donationId = reply.body().get("donationId").asText();
        assertEquals(reply.body(), get("/donations/" + donationId).body());

        var item = stored(centreId, "BLANKETS");
        assertEquals(40, counter(item, "totalReceived"));
        assertEquals(40, counter(item, "available"));
        assertInvariant(item);

        var events = get("/audit-events?entityId=" + donationId).body().get("items");
        assertEquals(1, events.size());
        assertEquals("DONATION_REGISTERED", events.get(0).get("action").asText());
        assertEquals(40, events.get(0).at("/details/quantity").asInt());
        assertTrue(events.toString().indexOf("Example Donor") < 0, "donor names stay out of the audit trail");
    }

    @Test
    void laterDonationsAddToExistingStock() {
        String centreId = createCentre("Depot");
        donate(centreId, "JACKETS", 10);
        donate(centreId, "JACKETS", 5);
        donate(centreId, "SWEATERS", 7);

        assertEquals(15, counter(stored(centreId, "JACKETS"), "available"));
        assertEquals(2, counter(stored(centreId, "JACKETS"), "version"));
        assertEquals(7, counter(stored(centreId, "SWEATERS"), "available"));
    }

    @Test
    void retryingTheSameSubmissionDoesNotAddStockAgain() {
        String centreId = createCentre("Depot");
        Map<String, Object> body = donationBody(centreId, "BLANKETS", 25);
        String key = key();

        Reply first = post("/donations", body, key);
        Reply retry = post("/donations", body, key);

        assertEquals(201, first.status());
        assertEquals(200, retry.status());
        assertEquals("true", retry.headers().get("Idempotency-Replayed"));
        assertEquals(first.body(), retry.body());
        assertEquals(25, counter(stored(centreId, "BLANKETS"), "totalReceived"));
        assertEquals(1, get("/donations?centreId=" + centreId).body().get("items").size());
    }

    @Test
    void aRetryIsAnsweredEvenIfTheCentreWasDeactivatedMeanwhile() {
        String centreId = createCentre("Depot");
        Map<String, Object> body = donationBody(centreId, "BLANKETS", 25);
        String key = key();
        post("/donations", body, key);
        patch("/centres/" + centreId, Map.of("status", "INACTIVE"));

        assertEquals(200, post("/donations", body, key).status());
    }

    @Test
    void reusingAKeyForADifferentDonationIsRefused() {
        String centreId = createCentre("Depot");
        String key = key();
        post("/donations", donationBody(centreId, "BLANKETS", 25), key);

        Reply reply = post("/donations", donationBody(centreId, "BLANKETS", 26), key);

        assertEquals(409, reply.status());
        assertEquals("IDEMPOTENCY_KEY_REUSED", reply.errorCode());
        assertEquals(25, counter(stored(centreId, "BLANKETS"), "totalReceived"));
    }

    @Test
    void concurrentCopiesOfOneSubmissionAreRecordedOnce() throws Exception {
        String centreId = createCentre("Depot");
        Map<String, Object> body = donationBody(centreId, "BLANKETS", 30);
        String key = key();

        List<Reply> replies = inParallel(8, i -> post("/donations", body, key));

        assertEquals(1, replies.stream().filter(r -> r.status() == 201).count());
        assertEquals(7, replies.stream().filter(r -> r.status() == 200).count());
        assertEquals(30, counter(stored(centreId, "BLANKETS"), "totalReceived"));
    }

    @Test
    void concurrentDifferentDonationsAreAllCounted() throws Exception {
        String centreId = createCentre("Depot");

        List<Reply> replies = inParallel(12, i -> post("/donations", donationBody(centreId, "BLANKETS", i + 1), key()));

        long accepted = replies.stream().filter(r -> r.status() == 201)
                .mapToLong(r -> r.body().get("quantity").asLong()).sum();
        assertEquals(12, replies.stream().filter(r -> r.status() == 201).count());
        assertEquals(78, accepted);
        assertEquals(78, counter(stored(centreId, "BLANKETS"), "available"));
        assertInvariant(stored(centreId, "BLANKETS"));
    }

    @Test
    void aFailureInAnyWriteLeavesNothingBehind() {
        String centreId = createCentre("Depot");
        String key = key();
        String organizationId = get("/me").body().get("organizationId").asText();
        String donationId = Ids.derived("DON", "DON", organizationId, admin, key);
        // Occupy the audit event's ID so that the last write of the transaction fails.
        DB.putItem(r -> r.tableName(CONFIG.auditEventsTable()).item(Map.of(
                "eventId", AttributeValue.fromS(Ids.derived("EVT", donationId)))));

        Reply reply = post("/donations", donationBody(centreId, "BLANKETS", 10), key);

        assertEquals(500, reply.status());
        assertEquals("INTERNAL_ERROR", reply.errorCode());
        assertTrue(stored(centreId, "BLANKETS").isEmpty());
        assertEquals(404, get("/donations/" + donationId).status());
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-5", "100001", "1.5", "\"12\"", "null", "99999999999", "true"})
    void invalidQuantitiesAreRejected(String quantity) {
        String centreId = createCentre("Depot");
        String body = """
                {"centreId":"%s","itemType":"BLANKETS","quantity":%s,"condition":"GOOD","receivedAt":"%s"}
                """.formatted(centreId, quantity, TODAY);

        Reply reply = post("/donations", body, key());

        assertEquals(400, reply.status());
        assertNotNull(reply.fieldError("quantity"), reply.body().toString());
        assertTrue(stored(centreId, "BLANKETS").isEmpty());
    }

    @Test
    void everyInvalidFieldIsReportedTogether() {
        Reply reply = post("/donations", "{\"quantity\":3,\"receivedAt\":\"2026-02-30\"}", key());

        assertEquals(400, reply.status());
        for (String field : List.of("centreId", "itemType", "condition", "receivedAt")) {
            assertNotNull(reply.fieldError(field), field);
        }
    }

    @Test
    void futureDatesUnknownFieldsAndMalformedBodiesAreRejected() {
        String centreId = createCentre("Depot");
        Map<String, Object> future = donationBody(centreId, "BLANKETS", 1);
        future.put("receivedAt", "2026-01-17");
        assertNotNull(post("/donations", future, key()).fieldError("receivedAt"));

        Map<String, Object> unknown = donationBody(centreId, "BLANKETS", 1);
        unknown.put("recordedBy", "someone-else");
        assertNotNull(post("/donations", unknown, key()).fieldError("recordedBy"));

        assertEquals("MALFORMED_JSON", post("/donations", "{", key()).errorCode());
        assertEquals("MALFORMED_JSON", post("/donations", null, key()).errorCode());
        assertEquals("MALFORMED_JSON", post("/donations", "[]", key()).errorCode());
    }

    @Test
    void anIdempotencyKeyIsRequired() {
        String centreId = createCentre("Depot");
        Reply reply = post("/donations", donationBody(centreId, "BLANKETS", 1), null);
        assertEquals(400, reply.status());
        assertEquals("IDEMPOTENCY_KEY_REQUIRED", reply.errorCode());
    }

    @Test
    void inactiveAndUnknownCentresCannotReceiveDonations() {
        String centreId = createCentre("Depot");
        patch("/centres/" + centreId, Map.of("status", "INACTIVE"));

        Reply inactive = post("/donations", donationBody(centreId, "BLANKETS", 10), key());
        assertEquals(409, inactive.status());
        assertEquals("CENTRE_INACTIVE", inactive.errorCode());
        assertTrue(stored(centreId, "BLANKETS").isEmpty());

        assertEquals(404, post("/donations", donationBody("CTR-MISSING", "BLANKETS", 10), key()).status());
    }

    @Test
    void historyCanBeFilteredOrderedAndPaged() {
        String first = createCentre("First");
        String second = createCentre("Second");
        for (int day = 1; day <= 9; day++) {
            Map<String, Object> body = donationBody(day % 2 == 0 ? first : second,
                    day % 3 == 0 ? "JACKETS" : "BLANKETS", day);
            body.put("receivedAt", "2026-01-0" + day);
            assertEquals(201, post("/donations", body, key()).status());
        }

        var newestFirst = allPages("/donations?limit=2");
        assertEquals(List.of(9, 8, 7, 6, 5, 4, 3, 2, 1),
                newestFirst.stream().map(d -> d.get("quantity").asInt()).toList());
        Set<String> ids = new HashSet<>();
        newestFirst.forEach(d -> ids.add(d.get("donationId").asText()));
        assertEquals(9, ids.size());

        assertEquals(List.of(3, 4, 5), allPages("/donations?limit=2&from=2026-01-03&to=2026-01-05&order=asc")
                .stream().map(d -> d.get("quantity").asInt()).toList());
        assertEquals(List.of(6), allPages("/donations?limit=2&itemType=JACKETS&centreId=" + first)
                .stream().map(d -> d.get("quantity").asInt()).toList());

        assertEquals(400, get("/donations?limit=0").status());
        assertEquals(400, get("/donations?itemType=SOCKS").status());
        assertEquals(400, get("/donations?from=2026-01-05&to=2026-01-01").status());
        assertEquals("INVALID_CURSOR", get("/donations?cursor=nonsense").errorCode());
    }

    private static List<Reply> inParallel(int count, java.util.function.IntFunction<Reply> request) throws Exception {
        try (var pool = Executors.newFixedThreadPool(count)) {
            List<Callable<Reply>> calls = IntStream.range(0, count)
                    .<Callable<Reply>>mapToObj(i -> () -> request.apply(i)).toList();
            return pool.invokeAll(calls).stream().map(f -> {
                try {
                    return f.get();
                } catch (Exception e) {
                    throw new AssertionError(e);
                }
            }).toList();
        }
    }
}
