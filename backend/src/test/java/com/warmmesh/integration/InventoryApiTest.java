package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.support.ApiTest;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.stream.StreamSupport;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class InventoryApiTest extends ApiTest {

    @Test
    void summaryMatchesThePersistedRecords() {
        String first = createCentre("First");
        String second = createCentre("Second");
        donate(first, "BLANKETS", 100);
        donate(first, "JACKETS", 20);
        donate(second, "BLANKETS", 50);
        adjust(first, "BLANKETS", -10, key());
        patch("/centres/" + second, Map.of("status", "INACTIVE"));

        JsonNode summary = get("/inventory/summary").body();

        long received = counter(stored(first, "BLANKETS"), "totalReceived")
                + counter(stored(first, "JACKETS"), "totalReceived")
                + counter(stored(second, "BLANKETS"), "totalReceived");
        assertEquals(170, received);
        assertEquals(received, summary.at("/totals/totalReceived").asLong());
        assertEquals(160, summary.at("/totals/available").asLong());
        assertEquals(-10, summary.at("/totals/netAdjustments").asLong());
        assertEquals(0, summary.at("/totals/reserved").asLong());
        assertEquals(1, summary.get("activeCentres").asInt());
        assertEquals(2, summary.get("totalCentres").asInt());
        assertEquals(160, sum(summary.get("byCategory")));
        assertEquals(160, sum(summary.get("byCentre")));
    }

    @Test
    void anEmptyOrganizationHasZeroTotals() {
        JsonNode summary = get("/inventory/summary").body();
        assertEquals(0, summary.at("/totals/totalReceived").asLong());
        assertEquals(0, summary.get("activeCentres").asInt());
        assertEquals(0, get("/inventory").body().get("items").size());
    }

    @Test
    void inventoryCanBeFiltered() {
        String first = createCentre("First");
        String second = createCentre("Second");
        donate(first, "BLANKETS", 5);
        donate(first, "JACKETS", 3);
        donate(second, "BLANKETS", 8);
        adjust(first, "JACKETS", -3, key());

        assertEquals(3, get("/inventory").body().get("items").size());
        assertEquals(2, get("/inventory?itemType=BLANKETS").body().get("items").size());
        assertEquals(2, get("/inventory?centreId=" + first).body().get("items").size());
        assertEquals(1, get("/inventory?availability=OUT_OF_STOCK").body().get("items").size());
        assertEquals(1, get("/inventory?availability=IN_STOCK&centreId=" + first).body().get("items").size());

        JsonNode centre = get("/inventory/" + second).body();
        assertEquals("Second", centre.at("/centre/name").asText());
        assertEquals(8, centre.at("/items/0/available").asInt());
    }

    @Test
    void moreCentresThanOneBatchReadAreAllIncluded() {
        // 25 centres x 5 item types is 125 keys, past DynamoDB's 100-key batch limit.
        for (int i = 0; i < 25; i++) {
            donate(createCentre("Centre " + i), "BLANKETS", 2);
        }
        assertEquals(50, get("/inventory/summary").body().at("/totals/available").asInt());
        assertEquals(25, get("/inventory").body().get("items").size());
    }

    @Test
    void adjustmentsAreAuditedAndIdempotent() {
        String centreId = createCentre("Depot");
        donate(centreId, "BLANKETS", 50);
        String key = key();

        Reply first = adjust(centreId, "BLANKETS", -8, key);
        Reply retry = adjust(centreId, "BLANKETS", -8, key);

        assertEquals(201, first.status());
        assertEquals(42, first.body().get("available").asInt());
        assertEquals(200, retry.status());
        assertEquals(42, counter(stored(centreId, "BLANKETS"), "available"));
        assertEquals(50, counter(stored(centreId, "BLANKETS"), "totalReceived"));
        assertInvariant(stored(centreId, "BLANKETS"));

        JsonNode events = get("/audit-events?action=INVENTORY_ADJUSTED").body().get("items");
        assertEquals(1, events.size());
        assertEquals(-8, events.get(0).at("/details/change").asInt());
        assertEquals("Damaged in storage", events.get(0).at("/details/reason").asText());
        assertEquals("Test ADMIN", events.get(0).get("performedByName").asText());
    }

    @Test
    void stockCannotBeAdjustedBelowZeroOrWithoutAReason() {
        String centreId = createCentre("Depot");
        donate(centreId, "BLANKETS", 5);

        Reply tooMany = adjust(centreId, "BLANKETS", -6, key());
        assertEquals(409, tooMany.status());
        assertEquals("INSUFFICIENT_STOCK", tooMany.errorCode());
        assertEquals(5, counter(stored(centreId, "BLANKETS"), "available"));
        assertEquals(0, get("/audit-events?action=INVENTORY_ADJUSTED").body().get("items").size());

        assertEquals(404, adjust(centreId, "JACKETS", 3, key()).status());
        assertNotNull(adjust(centreId, "BLANKETS", 0, key()).fieldError("change"));
        assertNotNull(post("/inventory/adjustments",
                Map.of("centreId", centreId, "itemType", "BLANKETS", "change", 1), key()).fieldError("reason"));
    }

    private Reply adjust(String centreId, String itemType, int change, String key) {
        return post("/inventory/adjustments", Map.of("centreId", centreId, "itemType", itemType,
                "change", change, "reason", "Damaged in storage"), key);
    }

    private static long sum(JsonNode groups) {
        return StreamSupport.stream(groups.spliterator(), false)
                .mapToLong(g -> g.at("/totals/available").asLong()).sum();
    }
}
