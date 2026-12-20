package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.support.ApiTest;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class CentreApiTest extends ApiTest {

    @Test
    void centresAreCreatedActiveAndOnlyOncePerSubmission() {
        String key = key();
        Reply first = post("/centres", centreBody("Depot"), key);
        Reply retry = post("/centres", centreBody("Depot"), key);

        assertEquals(201, first.status());
        assertEquals("ACTIVE", first.body().get("status").asText());
        assertEquals(200, retry.status());
        assertEquals(first.body(), retry.body());
        assertEquals(409, post("/centres", centreBody("Other"), key).status());
        assertEquals(1, get("/centres").body().get("items").size());
    }

    @Test
    void invalidDetailsAreReportedByField() {
        Map<String, Object> body = centreBody(" ");
        body.put("latitude", 91);
        body.remove("longitude");
        body.put("contactNumber", "call me");
        body.put("pickupHours", Map.of("open", "18:00", "close", "09:00"));

        Reply reply = post("/centres", body, key());

        assertEquals(400, reply.status());
        for (String field : List.of("name", "latitude", "longitude", "contactNumber", "pickupHours.close")) {
            assertNotNull(reply.fieldError(field), field);
        }
    }

    @Test
    void updatesChangeOnlyTheGivenFieldsAndAreAudited() {
        String centreId = createCentre("Depot");
        donate(centreId, "BLANKETS", 12);

        Reply reply = patch("/centres/" + centreId,
                Map.of("name", "New Depot", "contactNumber", "+91 99999 99999", "version", 1));

        assertEquals(200, reply.status());
        assertEquals("New Depot", reply.body().get("name").asText());
        assertEquals("1 Test Street", reply.body().get("address").asText());
        assertEquals(2, reply.body().get("version").asInt());
        assertEquals(12, reply.body().at("/inventory/available").asInt());

        JsonNode events = get("/audit-events?action=CENTRE_UPDATED&entityId=" + centreId).body().get("items");
        assertEquals("Depot", events.get(0).at("/details/changes/name/from").asText());
        assertEquals("New Depot", events.get(0).at("/details/changes/name/to").asText());
        assertFalse(events.toString().contains("99999"), "contact details stay out of the audit trail");
    }

    @Test
    void aStaleUpdateIsRefusedAndANoOpIsNotAudited() {
        String centreId = createCentre("Depot");
        patch("/centres/" + centreId, Map.of("name", "Second", "version", 1));

        Reply stale = patch("/centres/" + centreId, Map.of("name", "Third", "version", 1));
        assertEquals(409, stale.status());
        assertEquals("STALE_VERSION", stale.errorCode());

        assertEquals(2, patch("/centres/" + centreId, Map.of("name", "Second")).body().get("version").asInt());
        assertEquals(1, get("/audit-events?action=CENTRE_UPDATED").body().get("items").size());
    }

    @Test
    void theDirectoryPagesFiltersAndShowsStock() {
        for (int i = 0; i < 5; i++) {
            createCentre("Centre " + i);
        }
        String closed = createCentre("Closed");
        donate(closed, "SWEATERS", 9);
        patch("/centres/" + closed, Map.of("status", "INACTIVE"));

        assertEquals(6, allPages("/centres?limit=2").size());
        assertEquals(5, allPages("/centres?limit=2&status=ACTIVE").size());
        JsonNode inactive = get("/centres?status=INACTIVE").body().get("items");
        assertEquals(1, inactive.size());
        assertEquals(9, inactive.get(0).at("/inventory/available").asInt());
    }

    @Test
    void thereIsNoWayToDeleteACentre() {
        String centreId = createCentre("Depot");
        assertEquals(404, send("DELETE", "/centres/" + centreId, null, null, claims(admin, "ADMIN")).status());
        assertEquals(200, get("/centres/" + centreId).status());
    }
}
