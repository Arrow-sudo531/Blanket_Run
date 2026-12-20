package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.support.DispatchApiTest;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

class VolunteerApiTest extends DispatchApiTest {

    private Reply register(String email, String key) {
        return post("/volunteers", Map.of("email", email, "contactNumber", "+91 00000 00077",
                "vehicleType", "BICYCLE", "carryingCapacity", 10, "serviceArea", "Old town"), key);
    }

    @Test
    void registrationGivesAnExistingAccountTheRoleAndWaitsForApproval() {
        String email = UUID.randomUUID() + "@warmmesh.test";
        assertEquals(400, register(email, key()).status());

        String userId = ACCOUNTS.signUp("New Volunteer", email, "a-long-test-password");
        Map<String, String> volunteer = claims(userId, "VOLUNTEER");
        assertEquals("NOT_PROVISIONED", send("GET", "/volunteers/me", null, null, volunteer).errorCode());
        String key = key();
        Reply created = register(email, key);
        assertEquals(201, created.status(), created.body().toString());
        assertEquals("PENDING", created.body().get("approvalStatus").asText());
        assertEquals(200, register(email, key).status());
        assertRefused("ALREADY_REGISTERED", register(email, key()));

        assertEquals("VOLUNTEER", send("GET", "/me", null, null, volunteer).body().get("role").asText());
        assertEquals("VOLUNTEER_NOT_APPROVED",
                send("GET", "/deliveries/available", null, null, volunteer).errorCode());
        // A token without the Cognito group is refused, whatever the profile says.
        assertEquals(403, send("GET", "/volunteers/me", null, null, claims(userId, "")).status());
    }

    @Test
    void accountsOfAnotherOrganizationAreRefused() {
        String email = UUID.randomUUID() + "@warmmesh.test";
        ACCOUNTS.signUp("Someone", email, "a-long-test-password");
        assertEquals(201, register(email, key()).status());
        admin = user("ADMIN", "org-" + UUID.randomUUID());
        assertRefused("ACCOUNT_IN_USE", register(email, key()));
        assertEquals(0, get("/volunteers").body().get("items").size());
    }

    @Test
    void volunteersCannotApproveThemselvesOrRaiseTheirCapacity() {
        Map<String, String> volunteer = volunteer(20);
        assertEquals(400, send("PATCH", "/volunteers/me", Map.of("approvalStatus", "APPROVED", "version", 1),
                null, volunteer).status());
        assertEquals(400, send("PATCH", "/volunteers/me", Map.of("carryingCapacity", 900, "version", 1),
                null, volunteer).status());
        JsonNode me = send("PATCH", "/volunteers/me", Map.of("contactNumber", "+91 00000 00099",
                "serviceArea", "North", "version", 1), null, volunteer).body();
        assertEquals("North", me.get("serviceArea").asText());
        assertEquals(20, me.get("carryingCapacity").asInt());

        assertFalse(get("/audit-events?entityType=VOLUNTEER").body().toString().contains("00099"));
        assertEquals(403, send("PATCH", "/volunteers/" + me.get("volunteerId").asText(),
                Map.of("approvalStatus", "INACTIVE", "version", 2), null, volunteer).status());
    }

    @Test
    void aVolunteerWithADeliveryCannotBeDeactivated() {
        Map<String, String> volunteer = volunteer(50);
        String id = order(40);
        claim(volunteer, id);
        JsonNode me = send("GET", "/volunteers/me", null, null, volunteer).body();
        String path = "/volunteers/" + me.get("volunteerId").asText();
        assertRefused("VOLUNTEER_BUSY", patch(path, Map.of("approvalStatus", "INACTIVE", "version", 2)));
        step(administrator(), id, "cancel", Map.of("reason", "Volunteer is leaving"));
        assertEquals("INACTIVE", patch(path, Map.of("approvalStatus", "INACTIVE", "version", 3))
                .body().get("approvalStatus").asText());
        assertEquals(0, get("/volunteers?approvalStatus=APPROVED").body().get("items").size());
    }
}
