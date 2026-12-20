package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.support.DispatchApiTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Volunteers who sign up in the app. Their applications go to the organization "org-sign-up". */
class VolunteerApplicationApiTest extends DispatchApiTest {

    private String email;
    private String userId;

    @BeforeEach
    void signUp() {
        admin = user("ADMIN", "org-sign-up");
        email = UUID.randomUUID() + "@warmmesh.test";
        userId = ACCOUNTS.signUp("Applicant", email, "a-long-test-password");
    }

    private Reply apply(long version, int capacity) {
        return send("POST", "/volunteer-application", Map.of("contactNumber", "+91 00000 00055",
                "vehicleType", "CAR", "carryingCapacity", capacity, "serviceArea", "North", "version", version),
                null, claims(userId, ""));
    }

    private Reply decide(JsonNode volunteer, String approval) {
        return patch("/volunteers/" + volunteer.get("volunteerId").asText(),
                Map.of("approvalStatus", approval, "version", volunteer.get("version").asLong()));
    }

    @Test
    void anApplicantHasNoAccessUntilAnAdministratorApproves() {
        Reply before = send("GET", "/volunteer-application", null, null, claims(userId, ""));
        assertTrue(before.body().get("open").asBoolean());
        assertTrue(before.body().get("volunteer").isNull());

        JsonNode applied = apply(0, 40).body();
        assertEquals("PENDING", applied.at("/volunteer/approvalStatus").asText());
        assertEquals(email, applied.at("/volunteer/email").asText());
        // Not even a token with the group helps, because there is no profile.
        for (String path : new String[] {"/me", "/volunteers/me", "/deliveries/available", "/deliveries/mine"}) {
            assertEquals("NOT_PROVISIONED", send("GET", path, null, null, claims(userId, "VOLUNTEER")).errorCode());
        }

        assertEquals(200, decide(applied.get("volunteer"), "APPROVED").status());
        assertEquals("VOLUNTEER", send("GET", "/me", null, null, claims(userId, "VOLUNTEER")).body().get("role").asText());
        assertEquals(200, send("GET", "/deliveries/available", null, null, claims(userId, "VOLUNTEER")).status());
        assertRefused("ACCOUNT_ACTIVE", apply(2, 90));
    }

    @Test
    void anApplicationCanBeCorrectedAndSentAgainAfterARefusal() {
        JsonNode applied = apply(0, 40).body().get("volunteer");
        assertRefused("STALE_VERSION", apply(0, 60));
        JsonNode changed = apply(1, 60).body().get("volunteer");
        assertEquals(60, changed.get("carryingCapacity").asInt());
        assertEquals(applied.get("volunteerId"), changed.get("volunteerId"));

        decide(changed, "INACTIVE");
        assertEquals("INACTIVE", send("GET", "/volunteer-application", null, null, claims(userId, ""))
                .body().at("/volunteer/approvalStatus").asText());
        assertEquals("PENDING", apply(3, 60).body().at("/volunteer/approvalStatus").asText());
    }

    @Test
    void anApplicationCannotSetItsOwnApprovalOrSkipDetails() {
        Map<String, Object> body = new HashMap<>(Map.of("contactNumber", "+91 00000 00055", "vehicleType", "CAR",
                "carryingCapacity", 10, "serviceArea", "North", "version", 0));
        body.put("approvalStatus", "APPROVED");
        assertEquals(400, send("POST", "/volunteer-application", body, null, claims(userId, "")).status());
        Reply empty = send("POST", "/volunteer-application", Map.of("version", 0), null, claims(userId, ""));
        assertEquals(400, empty.status());
        for (String field : new String[] {"contactNumber", "vehicleType", "carryingCapacity", "serviceArea"}) {
            assertEquals("This field is required.", empty.fieldError(field));
        }
        assertEquals(401, send("POST", "/volunteer-application", body, null, null).status());
    }

    @Test
    void anAccountWithAnotherRoleCannotBecomeAVolunteer() {
        JsonNode applied = apply(0, 40).body().get("volunteer");
        assertRefused("ALREADY_REGISTERED", post("/volunteers", Map.of("email", email, "contactNumber",
                "+91 00000 00055", "vehicleType", "CAR", "carryingCapacity", 10), key()));
        DB.putItem(r -> r.tableName(CONFIG.usersTable()).item(Map.of(
                "userId", AttributeValue.fromS(userId),
                "name", AttributeValue.fromS("Manager"),
                "email", AttributeValue.fromS(email),
                "role", AttributeValue.fromS("SHELTER"),
                "organizationId", AttributeValue.fromS("org-sign-up"),
                "createdAt", AttributeValue.fromS("2026-01-01T00:00:00.000Z"))));
        assertRefused("ACCOUNT_IN_USE", decide(applied, "APPROVED"));
        assertRefused("ACCOUNT_ACTIVE", apply(1, 50));
        assertEquals("PENDING", get("/volunteers/" + applied.get("volunteerId").asText())
                .body().get("approvalStatus").asText());
    }
}
