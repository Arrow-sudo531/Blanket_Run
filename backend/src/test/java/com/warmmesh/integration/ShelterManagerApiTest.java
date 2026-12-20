package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.support.ShelterApiTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ShelterManagerApiTest extends ShelterApiTest {

    private String shelterId;
    private String userId;
    private Map<String, String> manager;

    @BeforeEach
    void register() {
        shelterId = registerShelter("New Shelter");
        userId = user("SHELTER", organizationId);
        manager = claims(userId, "SHELTER");
    }

    private Reply link(String user, String shelter) {
        return patch("/shelter-managers/" + user, Map.of("shelterId", shelter));
    }

    @Test
    void aLinkedManagersRequestsReachTheAdministrator() {
        assertEquals("NO_SHELTER_ASSIGNED", send("GET", "/requests", null, null, manager).errorCode());

        assertEquals(200, link(userId, shelterId).status());
        assertEquals(shelterId, send("GET", "/me", null, null, manager).body().get("shelterId").asText());
        assertEquals(201, send("POST", "/requests", requestBody(shelterId, "BLANKETS", 25), key(), manager).status());
        assertEquals(25, demand("BLANKETS").get("outstandingDemand").asInt());
        assertEquals(1, get("/requests?shelterId=" + shelterId).body().get("items").size());

        assertEquals(200, link(userId, "").status());
        assertEquals(403, send("GET", "/shelters/" + shelterId, null, null, manager).status());

        String history = get("/shelters/" + shelterId + "/history").body().toString();
        assertTrue(history.contains("SHELTER_MANAGER_LINKED") && history.contains("SHELTER_MANAGER_UNLINKED"));
    }

    @Test
    void listsOnlyTheOrganizationsManagers() {
        user("SHELTER", "org-" + UUID.randomUUID());
        link(userId, shelterId);
        JsonNode items = get("/shelter-managers").body().get("items");
        assertEquals(1, items.size());
        assertEquals(userId, items.get(0).get("userId").asText());
        assertEquals(shelterId, items.get(0).get("shelterId").asText());
    }

    @Test
    void refusesAccountsAndSheltersOutOfReach() {
        String stranger = "org-" + UUID.randomUUID();
        assertEquals(404, link(user("SHELTER", stranger), shelterId).status());
        assertEquals(404, link(user("VOLUNTEER", organizationId), shelterId).status());
        assertEquals(404, link(admin, shelterId).status());
        assertEquals(404, link("nobody", shelterId).status());
        assertEquals(404, link(userId, "SHL-NONE").status());
        assertEquals(400, patch("/shelter-managers/" + userId, Map.of()).status());
        assertEquals(400, patch("/shelter-managers/" + userId,
                Map.of("shelterId", shelterId, "role", "ADMIN")).status());

        Map<String, String> outsider = claims(user("ADMIN", stranger), "ADMIN");
        assertEquals(404, send("PATCH", "/shelter-managers/" + userId,
                Map.of("shelterId", ""), null, outsider).status());
    }

    @Test
    void managersCannotLinkThemselves() {
        assertEquals(403, send("GET", "/shelter-managers", null, null, manager).status());
        assertEquals(403, send("PATCH", "/shelter-managers/" + userId,
                Map.of("shelterId", shelterId), null, manager).status());
    }

    @Test
    void movingAnAccountNeedsTheOldLinkRemovedFirst() {
        String other = registerShelter("Other Shelter");
        link(userId, shelterId);
        assertEquals(200, link(userId, shelterId).status());
        Reply refused = link(userId, other);
        assertEquals(409, refused.status());
        assertEquals("MANAGER_ALREADY_LINKED", refused.errorCode());
        link(userId, "");
        assertEquals(200, link(userId, other).status());
    }
}
