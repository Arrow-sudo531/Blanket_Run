package com.warmmesh.integration;

import com.warmmesh.support.ShelterApiTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ShelterAccessTest extends ShelterApiTest {

    private String own;
    private String other;
    private String ownRequest;
    private String otherRequest;
    private Map<String, String> manager;

    @BeforeEach
    void twoShelters() {
        own = registerShelter("Own");
        other = registerShelter("Other");
        ownRequest = request(own, "BLANKETS", 10);
        otherRequest = request(other, "BLANKETS", 20);
        manager = managerOf(own);
    }

    private Reply asManager(String method, String path, Object body) {
        return send(method, path, body, "POST".equals(method) ? key() : null, manager);
    }

    @Test
    void managersWorkWithTheirOwnShelter() {
        assertEquals(own, asManager("GET", "/me", null).body().get("shelterId").asText());
        assertEquals(200, asManager("GET", "/shelters/" + own, null).status());
        assertEquals(200, asManager("GET", "/shelters/" + own + "/history", null).status());
        assertEquals(200, asManager("PATCH", "/shelters/" + own,
                Map.of("managerName", "New Manager", "version", 1)).status());
        assertEquals(200, asManager("PATCH", "/shelters/" + own + "/occupancy",
                Map.of("currentOccupancy", 81, "version", 2)).status());
        assertEquals(200, asManager("PATCH", "/shelters/" + own + "/stock", Map.of("items",
                List.of(Map.of("itemType", "BLANKETS", "usableQuantity", 3, "version", 1)))).status());
        assertEquals(201, asManager("POST", "/requests", requestBody(own, "JACKETS", 5)).status());
        assertEquals(200, asManager("PATCH", "/requests/" + ownRequest,
                Map.of("requestedQuantity", 8, "version", 1)).status());
        assertEquals(200, asManager("GET", "/requests/" + ownRequest + "/history", null).status());
        assertEquals(200, asManager("POST", "/requests/" + ownRequest + "/cancel", Map.of("version", 2)).status());

        assertEquals(2, asManager("GET", "/requests", null).body().get("items").size());
        assertEquals(5, asManager("GET", "/requests/summary", null).body().get("outstandingQuantity").asInt());
    }

    @Test
    void managersCannotReachAnotherShelter() {
        for (String path : List.of("/shelters/" + other, "/shelters/" + other + "/stock",
                "/shelters/" + other + "/history", "/requests?shelterId=" + other,
                "/requests/" + otherRequest, "/requests/" + otherRequest + "/history")) {
            assertEquals(404, asManager("GET", path, null).status(), path);
        }
        assertEquals(404, asManager("PATCH", "/shelters/" + other, Map.of("description", "x", "version", 1)).status());
        assertEquals(404, asManager("PATCH", "/shelters/" + other + "/occupancy",
                Map.of("currentOccupancy", 1, "version", 1)).status());
        assertEquals(404, asManager("PATCH", "/shelters/" + other + "/stock", Map.of("items",
                List.of(Map.of("itemType", "BLANKETS", "usableQuantity", 0, "version", 1)))).status());
        assertEquals(404, asManager("POST", "/requests", requestBody(other, "BLANKETS", 5)).status());
        assertEquals(404, asManager("PATCH", "/requests/" + otherRequest,
                Map.of("requestedQuantity", 1, "version", 1)).status());
        assertEquals(404, asManager("POST", "/requests/" + otherRequest + "/cancel", Map.of("version", 1)).status());
        assertEquals(20, get("/requests/" + otherRequest).body().get("openQuantity").asInt());
    }

    @Test
    void managersCannotUseAdministratorEndpointsOrFields() {
        for (String path : List.of("/shelters", "/shelters/summary", "/demand/overview", "/inventory", "/centres",
                "/donations", "/audit-events")) {
            assertEquals(403, asManager("GET", path, null).status(), path);
        }
        for (Map<String, Object> change : List.<Map<String, Object>>of(Map.of("status", "INACTIVE"),
                Map.of("capacity", 5), Map.of("name", "Renamed"), Map.of("latitude", 1.0))) {
            Map<String, Object> body = new java.util.HashMap<>(change);
            body.put("version", 1);
            assertEquals(403, asManager("PATCH", "/shelters/" + own, body).status(), change.toString());
        }
        assertEquals(1, get("/shelters/" + own).body().get("version").asInt());
    }

    @Test
    void managersCannotMakeThemselvesAdministrators() {
        Map<String, String> forged = claims(manager.get("sub"), "ADMIN SHELTER");
        assertEquals("SHELTER", send("GET", "/me", null, null, forged).body().get("role").asText());
        assertEquals(403, send("GET", "/shelters", null, null, forged).status());
        assertEquals(404, send("PATCH", "/me", Map.of("role", "ADMIN"), null, manager).status());
        for (String field : List.of("role", "shelterId", "organizationId")) {
            assertEquals(400, asManager("PATCH", "/shelters/" + own, Map.of(field, "ADMIN", "version", 1)).status());
        }
    }

    @Test
    void aManagerWithoutAShelterSeesNothing() {
        Map<String, String> unassigned = claims(user("SHELTER", organizationId), "SHELTER");
        for (String path : List.of("/requests", "/requests/summary", "/shelters/" + own, "/requests/" + ownRequest)) {
            Reply reply = send("GET", path, null, null, unassigned);
            assertEquals(403, reply.status(), path);
            assertEquals("NO_SHELTER_ASSIGNED", reply.errorCode());
        }
    }

    @Test
    void strangersAndOtherOrganizationsAreKeptOut() {
        Map<String, String> outsider = claims(user("ADMIN", "org-" + UUID.randomUUID()), "ADMIN");
        Map<String, String> volunteer = claims(user("VOLUNTEER", organizationId), "VOLUNTEER");
        for (String path : List.of("/shelters/" + own, "/shelters/" + own + "/stock", "/shelters/" + own + "/history",
                "/requests/" + ownRequest, "/requests/" + ownRequest + "/history")) {
            assertEquals(401, send("GET", path, null, null, null).status(), path);
            assertEquals(403, send("GET", path, null, null, volunteer).status(), path);
            assertEquals(404, send("GET", path, null, null, outsider).status(), path);
        }
        assertEquals(0, send("GET", "/requests", null, null, outsider).body().get("items").size());
        assertEquals(0, send("GET", "/shelters", null, null, outsider).body().get("items").size());
        assertEquals(404, send("POST", "/requests", requestBody(own, "BLANKETS", 5), key(), outsider).status());
    }
}
