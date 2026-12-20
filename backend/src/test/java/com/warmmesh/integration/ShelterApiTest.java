package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ShelterApiTest extends com.warmmesh.support.ShelterApiTest {

    @Test
    void sheltersAreStoredWithTheirStock() {
        JsonNode shelter = get("/shelters/" + registerShelter("Hall")).body();
        assertEquals("ACTIVE", shelter.get("status").asText());
        assertEquals("BLANKETS", shelter.at("/stock/0/itemType").asText());
        assertEquals(15, shelter.at("/stock/0/usableQuantity").asInt());
        assertTrue(shelter.at("/stock/1/reportedAt").isNull(), "jackets were never reported");
        assertEquals(TODAY + "T09:30:00.000Z", shelter.get("occupancyUpdatedAt").asText());
    }

    @Test
    void administratorsCannotAddAShelterWithoutAnApplication() {
        assertEquals(404, post("/shelters", shelterBody("Hall"), key()).status());
        assertEquals(0, get("/shelters").body().get("items").size());
    }

    @Test
    void updatesChangeOnlyTheGivenFieldsAndAreAudited() {
        String shelterId = registerShelter("Hall");

        Reply reply = patch("/shelters/" + shelterId, Map.of("name", "New Hall", "capacity", 120,
                "description", "Ground floor", "contactNumber", "+91 99999 99999", "version", 1));

        assertEquals(200, reply.status(), reply.body().toString());
        assertEquals("New Hall", reply.body().get("name").asText());
        assertEquals(120, reply.body().get("capacity").asInt());
        assertEquals("1 Test Street", reply.body().get("address").asText());
        assertEquals(80, reply.body().get("currentOccupancy").asInt());

        JsonNode event = get("/shelters/" + shelterId + "/history?action=SHELTER_UPDATED").body().at("/items/0");
        assertEquals("Hall", event.at("/details/changes/name/from").asText());
        assertEquals("New Hall", event.at("/details/changes/name/to").asText());
        assertEquals("local", event.get("correlationId").asText());
        assertFalse(event.toString().contains("99999"), "contact details stay out of the audit trail");

        Reply cleared = patch("/shelters/" + shelterId, Map.of("description", "", "version", 2));
        assertTrue(cleared.body().get("description").isNull());
        assertTrue(get("/shelters/" + shelterId).body().get("description").isNull());
    }

    @Test
    void occupancyMayExceedCapacityAndEveryReportIsKept() {
        String shelterId = registerShelter("Hall");

        Reply over = patch("/shelters/" + shelterId + "/occupancy",
                Map.of("currentOccupancy", 130, "expectedOccupancy", 140, "version", 1));
        assertEquals(200, over.status());
        assertEquals(130, over.body().get("currentOccupancy").asInt());
        assertEquals(100, over.body().get("capacity").asInt());

        Reply same = patch("/shelters/" + shelterId + "/occupancy", Map.of("currentOccupancy", 130, "version", 2));
        assertTrue(same.body().get("expectedOccupancy").isNull(), "a report without an estimate clears it");
        assertEquals(400, patch("/shelters/" + shelterId + "/occupancy",
                Map.of("currentOccupancy", -1, "version", 3)).status());
        assertEquals(409, patch("/shelters/" + shelterId + "/occupancy",
                Map.of("currentOccupancy", 10, "version", 1)).status());

        JsonNode events = get("/shelters/" + shelterId + "/history?action=SHELTER_OCCUPANCY_UPDATED")
                .body().get("items");
        assertEquals(2, events.size());
    }

    @Test
    void stockReportsReplaceQuantitiesAndRefuseStaleOnes() {
        String shelterId = registerShelter("Hall");
        String path = "/shelters/" + shelterId + "/stock";

        Reply reply = patch(path, Map.of("items", List.of(
                Map.of("itemType", "BLANKETS", "usableQuantity", 20, "version", 1),
                Map.of("itemType", "JACKETS", "usableQuantity", 0, "version", 0))));
        assertEquals(200, reply.status(), reply.body().toString());
        assertEquals(20, reply.body().at("/items/0/usableQuantity").asInt());
        assertEquals(2, reply.body().at("/items/0/version").asInt());
        assertNotNull(reply.body().at("/items/1/reportedAt").asText(null), "zero was reported");
        assertEquals(reply.body(), get(path).body());

        Reply stale = patch(path, Map.of("items", List.of(
                Map.of("itemType", "SWEATERS", "usableQuantity", 9, "version", 0),
                Map.of("itemType", "BLANKETS", "usableQuantity", 99, "version", 1))));
        assertEquals("STALE_VERSION", stale.errorCode());
        assertEquals(reply.body(), get(path).body(), "nothing is stored when one item is refused");

        Reply negative = patch(path, Map.of("items", List.of(
                Map.of("itemType", "BLANKETS", "usableQuantity", -1, "version", 2))));
        assertNotNull(negative.fieldError("items.0.usableQuantity"));
        assertEquals(400, patch(path, Map.of("items", List.of())).status());

        JsonNode change = get("/shelters/" + shelterId + "/history?action=SHELTER_STOCK_UPDATED")
                .body().at("/items/0/details/changes");
        assertEquals(15, change.at("/BLANKETS/from").asInt());
        assertEquals(20, change.at("/BLANKETS/to").asInt());
    }

    @Test
    void theDirectoryPagesFiltersAndShowsDemand() {
        for (int i = 0; i < 5; i++) {
            registerShelter("Shelter " + i);
        }
        String closed = registerShelter("Closed");
        request(closed, "BLANKETS", 12);
        request(closed, "JACKETS", 3);
        patch("/shelters/" + closed, Map.of("status", "INACTIVE", "version", 1));

        assertEquals(6, allPages("/shelters?limit=2").size());
        assertEquals(5, allPages("/shelters?limit=2&status=ACTIVE").size());
        assertEquals(0, allPages("/shelters?shelterType=GOVERNMENT").size());
        JsonNode inactive = get("/shelters?status=INACTIVE").body().at("/items/0/demand");
        assertEquals(2, inactive.get("activeRequests").asInt());
        assertEquals(15, inactive.get("outstandingQuantity").asInt());

        JsonNode summary = get("/shelters/summary").body();
        assertEquals(6, summary.get("totalShelters").asInt());
        assertEquals(5, summary.get("activeShelters").asInt());
        assertEquals(400, summary.get("reportedOccupants").asInt());
        assertEquals(0, summary.get("outstandingQuantity").asInt(), "demand of inactive shelters is not counted");
    }

    @Test
    void thereIsNoWayToDeleteAShelterOrItsRequests() {
        String shelterId = registerShelter("Hall");
        String requestId = request(shelterId, "BLANKETS", 5);
        for (String path : List.of("/shelters/" + shelterId, "/requests/" + requestId)) {
            assertEquals(404, send("DELETE", path, null, null, claims(admin, "ADMIN")).status());
            assertEquals(200, get(path).status());
        }
    }
}
