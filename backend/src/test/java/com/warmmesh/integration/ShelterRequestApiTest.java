package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.support.ShelterApiTest;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ShelterRequestApiTest extends ShelterApiTest {

    @Test
    void aNewRequestIsOpenAndFullyOutstanding() {
        String shelterId = registerShelter("Hall");
        Map<String, Object> body = requestBody(shelterId, "BLANKETS", 80);
        body.put("requiredBy", "2026-01-20T06:00:00Z");

        Reply reply = post("/requests", body, key());

        assertEquals(201, reply.status(), reply.body().toString());
        JsonNode request = reply.body().at("/items/0");
        assertEquals("OPEN", request.get("status").asText());
        assertEquals(80, request.get("requestedQuantity").asInt());
        assertEquals(80, request.get("openQuantity").asInt());
        assertEquals(0, request.get("committedQuantity").asInt());
        assertEquals(0, request.get("fulfilledQuantity").asInt());
        assertEquals("2026-01-20T06:00:00.000Z", request.get("requiredBy").asText());
        assertEquals("Hall", request.get("shelterName").asText());
        assertEquals(request, get("/requests/" + request.get("requestId").asText()).body());
    }

    @Test
    void severalItemsBecomeSeparateRequestsInOneBatch() {
        String shelterId = registerShelter("Hall");
        Map<String, Object> body = requestBody(shelterId, "BLANKETS", 10);
        body.put("items", List.of(Map.of("itemType", "BLANKETS", "requestedQuantity", 10),
                Map.of("itemType", "JACKETS", "requestedQuantity", 4)));
        String key = key();

        Reply first = post("/requests", body, key);
        Reply retry = post("/requests", body, key);

        assertEquals(201, first.status());
        assertEquals(2, first.body().get("items").size());
        assertEquals(first.body().get("requestBatchId"), first.body().at("/items/1/requestBatchId"));
        assertEquals(200, retry.status());
        assertEquals("true", retry.headers().get("Idempotency-Replayed"));
        assertEquals(first.body(), retry.body());
        assertEquals(2, get("/requests").body().get("items").size());

        // The same key for other items must not slip through as a new request.
        assertEquals("IDEMPOTENCY_KEY_REUSED",
                post("/requests", requestBody(shelterId, "SWEATERS", 10), key).errorCode());
        assertEquals(2, get("/requests").body().get("items").size());
    }

    @Test
    void invalidRequestsAreRefused() {
        String shelterId = registerShelter("Hall");
        for (Object quantity : List.of(0, -5, 100_001, 1.5, "5")) {
            Map<String, Object> body = requestBody(shelterId, "BLANKETS", 1);
            body.put("items", List.of(Map.of("itemType", "BLANKETS", "requestedQuantity", quantity)));
            assertEquals(400, post("/requests", body, key()).status(), String.valueOf(quantity));
        }
        Map<String, Object> body = requestBody(shelterId, "BLANKETS", 1);
        body.put("items", List.of(Map.of("itemType", "BLANKETS", "requestedQuantity", 1),
                Map.of("itemType", "BLANKETS", "requestedQuantity", 2)));
        body.put("requiredBy", "2026-01-01T00:00:00Z");
        body.put("reason", "");
        body.remove("urgency");
        Reply reply = post("/requests", body, key());
        for (String field : List.of("items", "requiredBy", "reason", "urgency")) {
            assertNotNull(reply.fieldError(field), field);
        }
        assertEquals(400, post("/requests", requestBody(shelterId, "BLANKETS", 1), null).status());
        assertEquals(404, post("/requests", requestBody("SHL-NONE", "BLANKETS", 1), key()).status());
        assertEquals(0, get("/requests").body().get("items").size());
    }

    @Test
    void inactiveSheltersCannotRequestButCanStillCancel() {
        String shelterId = registerShelter("Hall");
        String requestId = request(shelterId, "BLANKETS", 10);
        patch("/shelters/" + shelterId, Map.of("status", "INACTIVE", "version", 1));

        assertEquals("SHELTER_INACTIVE", post("/requests", requestBody(shelterId, "BLANKETS", 5), key()).errorCode());
        assertEquals("SHELTER_INACTIVE",
                patch("/requests/" + requestId, Map.of("requestedQuantity", 5, "version", 1)).errorCode());
        assertEquals(1, get("/requests").body().get("items").size());
        assertEquals(200, post("/requests/" + requestId + "/cancel", Map.of("version", 1), key()).status());
    }

    @Test
    void changingTheQuantityRecalculatesWhatIsOutstandingAndKeepsTheHistory() {
        String requestId = request(registerShelter("Hall"), "BLANKETS", 80);

        Reply reply = patch("/requests/" + requestId, Map.of("requestedQuantity", 50, "urgency", "CRITICAL",
                "requiredBy", "2026-01-20T06:00:00Z", "notes", "Two wards closed", "version", 1));

        assertEquals(200, reply.status(), reply.body().toString());
        assertEquals(50, reply.body().get("requestedQuantity").asInt());
        assertEquals(50, reply.body().get("openQuantity").asInt());
        assertEquals(2, reply.body().get("version").asInt());
        assertEquals(reply.body(), get("/requests/" + requestId).body());

        Reply cleared = patch("/requests/" + requestId, Map.of("requiredBy", "", "notes", "", "version", 2));
        assertTrue(cleared.body().get("requiredBy").isNull());
        assertTrue(get("/requests/" + requestId).body().get("notes").isNull());

        JsonNode history = get("/requests/" + requestId + "/history").body().get("items");
        assertEquals(3, history.size());
        JsonNode change = null;
        for (JsonNode event : history) {
            if (event.at("/details/changes/requestedQuantity").isObject()) {
                change = event.at("/details/changes");
            }
        }
        assertNotNull(change);
        assertEquals(80, change.at("/requestedQuantity/from").asInt());
        assertEquals(50, change.at("/requestedQuantity/to").asInt());
        assertEquals(80, change.at("/openQuantity/from").asInt());
        assertEquals("CRITICAL", change.at("/urgency/to").asText());
    }

    @Test
    void outdatedChangesAreRefused() {
        String requestId = request(registerShelter("Hall"), "BLANKETS", 80);
        patch("/requests/" + requestId, Map.of("requestedQuantity", 50, "version", 1));

        Reply stale = patch("/requests/" + requestId, Map.of("requestedQuantity", 60, "version", 1));
        assertEquals(409, stale.status());
        assertEquals("STALE_VERSION", stale.errorCode());
        assertEquals("STALE_VERSION", post("/requests/" + requestId + "/cancel", Map.of("version", 1), key()).errorCode());
        assertEquals(400, patch("/requests/" + requestId, Map.of("requestedQuantity", 60)).status());
        assertEquals(50, get("/requests/" + requestId).body().get("openQuantity").asInt());
    }

    @Test
    void onlyOneOfSeveralSimultaneousChangesSucceeds() throws Exception {
        String requestId = request(registerShelter("Hall"), "BLANKETS", 80);
        List<Callable<Integer>> attempts = new java.util.ArrayList<>();
        for (int i = 1; i <= 8; i++) {
            int quantity = i;
            attempts.add(() -> patch("/requests/" + requestId,
                    Map.of("requestedQuantity", quantity, "version", 1)).status());
        }
        try (var pool = Executors.newFixedThreadPool(8)) {
            int succeeded = 0;
            for (var result : pool.invokeAll(attempts)) {
                int status = result.get();
                assertTrue(status == 200 || status == 409, "status " + status);
                succeeded += status == 200 ? 1 : 0;
            }
            assertEquals(1, succeeded);
        }
        assertEquals(2, get("/requests/" + requestId).body().get("version").asInt());
        assertEquals(2, get("/requests/" + requestId + "/history").body().get("items").size());
    }

    @Test
    void cancellingKeepsTheRecordAndCanBeRetriedSafely() {
        String shelterId = registerShelter("Hall");
        String requestId = request(shelterId, "BLANKETS", 80);
        String key = key();
        Map<String, Object> body = Map.of("reason", "Supplies came from elsewhere", "version", 1);

        Reply first = post("/requests/" + requestId + "/cancel", body, key);
        Reply retry = post("/requests/" + requestId + "/cancel", body, key);

        assertEquals(200, first.status(), first.body().toString());
        assertEquals("CANCELLED", first.body().get("status").asText());
        assertEquals(80, first.body().get("requestedQuantity").asInt());
        assertEquals(200, retry.status());
        assertEquals("true", retry.headers().get("Idempotency-Replayed"));
        assertEquals("REQUEST_CLOSED", post("/requests/" + requestId + "/cancel", Map.of("version", 2), key()).errorCode());
        assertEquals("REQUEST_CLOSED", patch("/requests/" + requestId,
                Map.of("requestedQuantity", 5, "version", 2)).errorCode());

        assertEquals(0, demand("BLANKETS").get("outstandingDemand").asInt());
        assertEquals(0, get("/shelters/summary").body().get("activeRequests").asInt());
        assertEquals(1, get("/requests?status=CANCELLED").body().get("items").size());
        assertEquals(0, get("/requests?status=OPEN").body().get("items").size());
        assertEquals(1, get("/requests/summary").body().at("/byStatus/5/requests").asInt());
        JsonNode events = get("/shelters/" + shelterId + "/history?action=REQUEST_CANCELLED").body().get("items");
        assertEquals("Supplies came from elsewhere", events.at("/0/details/reason").asText());
    }

    @Test
    void committedAndFulfilledQuantitiesCannotBeUndone() {
        String requestId = request(registerShelter("Hall"), "BLANKETS", 80);
        setQuantities(requestId, 30, 20, 30, "PARTIALLY_FULFILLED");

        Reply tooLow = patch("/requests/" + requestId, Map.of("requestedQuantity", 49, "version", 1));
        assertEquals(409, tooLow.status());
        assertEquals("QUANTITY_BELOW_COMMITTED", tooLow.errorCode());
        assertEquals("REQUEST_COMMITTED",
                post("/requests/" + requestId + "/cancel", Map.of("version", 1), key()).errorCode());
        assertEquals(30, demand("BLANKETS").get("outstandingDemand").asInt(), "only the open part is outstanding");

        Reply allowed = patch("/requests/" + requestId, Map.of("requestedQuantity", 60, "version", 1));
        assertEquals(200, allowed.status());
        assertEquals(10, allowed.body().get("openQuantity").asInt());
        assertEquals(20, allowed.body().get("committedQuantity").asInt());
        assertEquals(30, allowed.body().get("fulfilledQuantity").asInt());
        // No field exists through which a client could claim a delivery.
        assertEquals(400, patch("/requests/" + requestId, Map.of("fulfilledQuantity", 60, "version", 2)).status());
        assertEquals(400, patch("/requests/" + requestId, Map.of("status", "FULFILLED", "version", 2)).status());
    }

    @Test
    void theListFiltersAndPages() {
        String hall = registerShelter("Hall");
        String school = registerShelter("School");
        for (int i = 1; i <= 4; i++) {
            request(hall, "BLANKETS", i);
        }
        request(school, "JACKETS", 9);

        assertEquals(5, allPages("/requests?limit=2").size());
        assertEquals(4, allPages("/requests?limit=2&shelterId=" + hall).size());
        assertEquals(1, allPages("/requests?itemType=JACKETS").size());
        assertEquals(5, allPages("/requests?urgency=HIGH&status=OPEN").size());
        assertEquals(0, allPages("/requests?urgency=CRITICAL").size());
        assertEquals(0, allPages("/requests?from=2026-02-01T00:00:00Z").size());
        assertEquals(404, get("/requests?shelterId=SHL-NONE").status());
    }

    /** The demonstration scenario: 160 blankets against 70 + 60 + 50, then 70 becomes 40. */
    @Test
    void reducingDemandTurnsTheShortageIntoASurplusWithoutTouchingInventory() {
        String centreA = createCentre("Centre A");
        String centreB = createCentre("Centre B");
        donate(centreA, "BLANKETS", 100);
        donate(centreB, "BLANKETS", 60);
        String closed = createCentre("Closed centre");
        donate(closed, "BLANKETS", 500);
        patch("/centres/" + closed, Map.of("status", "INACTIVE"));
        String requestA = request(registerShelter("Shelter A"), "BLANKETS", 70);
        request(registerShelter("Shelter B"), "BLANKETS", 60);
        request(registerShelter("Shelter C"), "BLANKETS", 50);
        var before = stored(centreA, "BLANKETS");

        JsonNode shortage = demand("BLANKETS");
        assertEquals(160, shortage.get("availableStock").asInt());
        assertEquals(180, shortage.get("outstandingDemand").asInt());
        assertEquals(20, shortage.get("supplyGap").asInt());
        assertEquals(0, shortage.get("surplus").asInt());
        assertEquals(500, shortage.get("stockAtInactiveCentres").asInt());
        assertEquals(45, shortage.get("onSiteAtShelters").asInt(), "shelter stock is listed, but not as supply");

        patch("/requests/" + requestA, Map.of("requestedQuantity", 40, "version", 1));

        JsonNode surplus = demand("BLANKETS");
        assertEquals(160, surplus.get("availableStock").asInt());
        assertEquals(150, surplus.get("outstandingDemand").asInt());
        assertEquals(0, surplus.get("supplyGap").asInt());
        assertEquals(10, surplus.get("surplus").asInt());

        Reply cancelled = post("/requests/" + requestA + "/cancel", Map.of("version", 2), key());
        assertEquals(200, cancelled.status());
        assertEquals(before, stored(centreA, "BLANKETS"), "requests never change centre inventory");
        assertFalse(get("/audit-events?entityType=INVENTORY,DONATION").body().toString().contains("REQUEST_"));
    }
}
