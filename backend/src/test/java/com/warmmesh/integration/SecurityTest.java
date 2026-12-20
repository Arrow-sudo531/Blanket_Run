package com.warmmesh.integration;

import com.warmmesh.support.ApiTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SecurityTest extends ApiTest {

    @Test
    void onlyHealthIsPublic() {
        assertEquals(200, send("GET", "/health", null, null, null).status());
        for (String path : List.of("/me", "/centres", "/inventory", "/inventory/summary", "/donations", "/audit-events")) {
            assertEquals(401, send("GET", path, null, null, null).status(), path);
        }
    }

    @Test
    void anonymousCallersCannotCreateDonations() {
        String centreId = createCentre("Depot");
        Reply reply = send("POST", "/donations", donationBody(centreId, "BLANKETS", 5), key(), null);
        assertEquals(401, reply.status());
        assertTrue(stored(centreId, "BLANKETS").isEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {"COLLECTION_CENTRE", "SHELTER", "VOLUNTEER"})
    void otherRolesCanSeeThemselvesButNotManageInventory(String role) {
        String centreId = createCentre("Depot");
        String user = user(role, get("/me").body().get("organizationId").asText());

        assertEquals(role, send("GET", "/me", null, null, claims(user, role)).body().get("role").asText());
        assertEquals(403, send("GET", "/inventory", null, null, claims(user, role)).status());
        assertEquals(403, send("POST", "/donations", donationBody(centreId, "BLANKETS", 5), key(),
                claims(user, role)).status());
        assertTrue(stored(centreId, "BLANKETS").isEmpty());
    }

    @Test
    void theTokenGroupAndTheStoredProfileMustAgree() {
        String volunteer = user("VOLUNTEER", "org-x");
        assertEquals(403, send("GET", "/inventory", null, null, claims(volunteer, "ADMIN")).status());
        assertEquals(403, send("GET", "/inventory", null, null, claims(admin, "VOLUNTEER")).status());
        assertEquals(403, send("GET", "/inventory", null, null, Map.of("sub", admin, "token_use", "access")).status());
    }

    @Test
    void unprovisionedUsersAndIdTokensAreRefused() {
        Reply unknown = send("GET", "/me", null, null, claims(UUID.randomUUID().toString(), "ADMIN"));
        assertEquals(403, unknown.status());
        assertEquals("NOT_PROVISIONED", unknown.errorCode());
        assertEquals(401, send("GET", "/me", null, null,
                Map.of("sub", admin, "token_use", "id", "cognito:groups", "[ADMIN]")).status());
    }

    @Test
    void anotherOrganizationsRecordsAreInvisible() {
        String centreId = createCentre("Depot");
        String donationId = donate(centreId, "BLANKETS", 5).body().get("donationId").asText();
        String cursor = get("/donations?limit=1").body().get("nextCursor").asText(null);
        Map<String, String> outsider = claims(user("ADMIN", "org-" + UUID.randomUUID()), "ADMIN");

        for (String path : List.of("/centres/" + centreId, "/inventory/" + centreId,
                "/inventory?centreId=" + centreId, "/donations/" + donationId, "/donations?centreId=" + centreId)) {
            assertEquals(404, send("GET", path, null, null, outsider).status(), path);
        }
        assertEquals(0, send("GET", "/audit-events?entityId=" + donationId, null, null, outsider)
                .body().get("items").size());
        assertEquals(0, send("GET", "/centres", null, null, outsider).body().get("items").size());
        assertEquals(404, send("PATCH", "/centres/" + centreId, Map.of("name", "Taken"), null, outsider).status());
        assertEquals(404, send("POST", "/donations", donationBody(centreId, "BLANKETS", 5), key(), outsider).status());
        assertEquals(404, send("POST", "/inventory/adjustments", Map.of("centreId", centreId, "itemType", "BLANKETS",
                "change", 5, "reason", "Not my stock"), key(), outsider).status());
        if (cursor != null) {
            assertEquals(400, send("GET", "/donations?cursor=" + cursor, null, null, outsider).status());
        }
        assertEquals(5, counter(stored(centreId, "BLANKETS"), "available"));
    }
}
