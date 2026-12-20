package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.support.ShelterApiTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ShelterApplicationApiTest extends ShelterApiTest {

    private static final byte[] FILE = {1, 2, 3, 4};

    private Map<String, String> reviewer;
    private String userId;
    /** The token of somebody who signed up: no group. */
    private Map<String, String> applicant;

    @BeforeEach
    void signUp() {
        reviewer = claims(user("ADMIN", CONFIG.signupOrganizationId()), "ADMIN");
        userId = newAccount();
        applicant = claims(userId, "");
    }

    private static String newAccount() {
        return ACCOUNTS.signUp("New Manager", UUID.randomUUID() + "@warmmesh.test", "long-enough-password");
    }

    private static String upload(Map<String, String> who, String contentType) {
        Reply reply = send("POST", "/application/documents",
                Map.of("contentType", contentType, "size", FILE.length), null, who);
        assertEquals(200, reply.status(), reply.body().toString());
        assertTrue(DOCUMENTS.receive(reply.body().get("uploadUrl").asText(), contentType, FILE));
        return reply.body().get("documentId").asText();
    }

    private static Map<String, Object> document(String id, String kind) {
        return Map.of("documentId", id, "kind", kind);
    }

    private static Map<String, Object> body(Map<String, String> who, String name, int version) {
        return new HashMap<>(Map.of("shelter", shelterBody(name), "version", version, "documents", List.of(
                document(upload(who, "image/jpeg"), "SHELTER_PHOTO"),
                document(upload(who, "application/pdf"), "ID_PROOF"))));
    }

    private Reply submit(Map<String, Object> body) {
        return send("POST", "/application", body, null, applicant);
    }

    private Reply decide(Map<String, Object> decision) {
        return send("POST", "/shelter-applications/" + userId + "/decision", decision, null, reviewer);
    }

    @Test
    void theAccountWorksOnlyAfterApproval() {
        assertEquals("NOT_PROVISIONED", send("GET", "/me", null, null, applicant).errorCode());
        JsonNode before = send("GET", "/application", null, null, applicant).body();
        assertTrue(before.get("open").asBoolean());
        assertTrue(before.get("application").isNull());

        Reply submitted = submit(body(applicant, "River Hall", 0));
        assertEquals(200, submitted.status(), submitted.body().toString());
        assertEquals("PENDING", submitted.body().get("status").asText());

        // Waiting: no profile, no shelter, and no way around it by claiming the group.
        Map<String, String> forged = claims(userId, "SHELTER ADMIN");
        for (String path : List.of("/me", "/requests", "/shelters", "/shelter-applications")) {
            assertEquals("NOT_PROVISIONED", send("GET", path, null, null, forged).errorCode(), path);
        }
        assertEquals("NOT_PROVISIONED", send("POST", "/shelter-applications/" + userId + "/decision",
                Map.of("decision", "APPROVE", "version", 1), null, forged).errorCode());

        JsonNode review = send("GET", "/shelter-applications/" + userId, null, null, reviewer).body();
        assertEquals("River Hall", review.at("/shelter/name").asText());
        assertArrayEquals(FILE, DOCUMENTS.serve(review.at("/documents/1/url").asText()).content());

        Reply approved = decide(Map.of("decision", "APPROVE", "version", 1));
        assertEquals(200, approved.status(), approved.body().toString());
        String shelterId = approved.body().get("shelterId").asText();

        Map<String, String> manager = claims(userId, "SHELTER");
        JsonNode me = send("GET", "/me", null, null, manager).body();
        assertEquals("SHELTER", me.get("role").asText());
        assertEquals(shelterId, me.get("shelterId").asText());
        assertEquals(201, send("POST", "/requests", requestBody(shelterId, "BLANKETS", 9), key(), manager).status());
        JsonNode shelter = send("GET", "/shelters/" + shelterId, null, null, reviewer).body();
        assertEquals("ACTIVE", shelter.get("status").asText());
        assertEquals(9, shelter.at("/demand/outstandingQuantity").asInt());

        assertEquals("ACCOUNT_ACTIVE", send("POST", "/application", body0(), null, manager).errorCode());
        assertEquals("STALE_VERSION", decide(Map.of("decision", "APPROVE", "version", 1)).errorCode());
        assertEquals("APPLICATION_DECIDED", decide(
                Map.of("decision", "REJECT", "reason", "Too late now", "version", 2)).errorCode());
    }

    private static Map<String, Object> body0() {
        return Map.of("shelter", shelterBody("Again"), "documents", List.of(), "version", 0);
    }

    @Test
    void aRejectedApplicationCanBeCorrected() {
        Map<String, Object> first = body(applicant, "River Hall", 0);
        submit(first);
        assertEquals(200, submit(first).status());
        assertEquals("APPLICATION_PENDING", submit(body(applicant, "Other Name", 1)).errorCode());

        assertNotNull(decide(Map.of("decision", "REJECT", "version", 1)).fieldError("reason"));
        assertEquals(200, decide(Map.of("decision", "REJECT", "reason", "The ID is unreadable", "version", 1)).status());
        JsonNode rejected = send("GET", "/application", null, null, applicant).body().get("application");
        assertEquals("REJECTED", rejected.get("status").asText());
        assertEquals("The ID is unreadable", rejected.get("reason").asText());
        assertEquals("NOT_PROVISIONED", send("GET", "/me", null, null, claims(userId, "SHELTER")).errorCode());

        // The photo stays; only the identity document is replaced.
        Reply again = submit(Map.of("shelter", shelterBody("River Hall"), "version", 2, "documents", List.of(
                document(rejected.at("/documents/0/documentId").asText(), "SHELTER_PHOTO"),
                document(upload(applicant, "image/png"), "ID_PROOF"))));
        assertEquals(200, again.status(), again.body().toString());
        assertEquals("PENDING", again.body().get("status").asText());
        assertTrue(again.body().get("reason").isNull());
        assertEquals(200, decide(Map.of("decision", "APPROVE", "version", 3)).status());
    }

    @Test
    void documentsAreRequiredAndBelongToTheApplicant() {
        Reply none = submit(Map.of("shelter", shelterBody("River Hall"), "documents", List.of(), "version", 0));
        assertEquals(400, none.status());
        assertNotNull(none.fieldError("SHELTER_PHOTO"));
        assertNotNull(none.fieldError("ID_PROOF"));
        assertNull(none.fieldError("REGISTRATION_PROOF"));

        // A PDF is not a photograph, and somebody else's upload is not available.
        String pdf = upload(applicant, "application/pdf");
        String foreign = upload(claims(newAccount(), ""), "image/png");
        Reply wrong = submit(Map.of("shelter", shelterBody("River Hall"), "version", 0, "documents", List.of(
                document(pdf, "SHELTER_PHOTO"), document(foreign, "ID_PROOF"))));
        assertNotNull(wrong.fieldError("SHELTER_PHOTO"));
        assertNotNull(wrong.fieldError("ID_PROOF"));
        assertEquals(400, submit(Map.of("shelter", shelterBody("River Hall"), "version", 0, "documents", List.of(
                document("../x", "SHELTER_PHOTO"), document(pdf, "ID_PROOF")))).status());

        for (Map<String, Object> file : List.<Map<String, Object>>of(Map.of("contentType", "text/html", "size", 5),
                Map.of("contentType", "image/png", "size", 10 * 1024 * 1024 + 1), Map.of("contentType", "image/png"))) {
            assertEquals(400, send("POST", "/application/documents", file, null, applicant).status());
        }
    }

    @Test
    void shelterDetailsFollowTheUsualRules() {
        Map<String, Object> body = body(applicant, "River Hall", 0);
        Map<String, Object> shelter = new HashMap<>(shelterBody(" "));
        shelter.putAll(Map.of("latitude", 91, "longitude", -181, "postalCode", "0123", "managerEmail", "nobody",
                "capacity", 0, "currentOccupancy", -1,
                "stock", List.of(Map.of("itemType", "BLANKETS", "usableQuantity", -5))));
        body.put("shelter", shelter);
        Reply reply = submit(body);
        assertEquals(400, reply.status());
        for (String field : List.of("name", "latitude", "longitude", "postalCode", "managerEmail", "capacity",
                "currentOccupancy", "stock.0.usableQuantity")) {
            assertNotNull(reply.fieldError(field), field);
        }
        shelter = new HashMap<>(shelterBody("River Hall"));
        shelter.put("status", "ACTIVE");
        body.put("shelter", shelter);
        assertEquals(400, submit(body).status(), "applicants cannot set a status");
        assertTrue(send("GET", "/application", null, null, applicant).body().get("application").isNull());
    }

    @Test
    void onlyAdministratorsOfTheOrganizationReview() {
        submit(body(applicant, "River Hall", 0));
        String path = "/shelter-applications/" + userId;
        Map<String, Object> approve = Map.of("decision", "APPROVE", "version", 1);
        // `admin` belongs to another organization.
        assertEquals(404, get(path).status());
        assertEquals(404, post(path + "/decision", approve, null).status());
        assertEquals(0, get("/shelter-applications").body().get("items").size());

        Map<String, String> manager = managerOf(registerShelter("Mine"));
        assertEquals(403, send("GET", "/shelter-applications", null, null, manager).status());
        assertEquals(403, send("POST", path + "/decision", approve, null, manager).status());
        for (String open : List.of("/application", "/shelter-applications")) {
            assertEquals(401, send("GET", open, null, null, null).status());
        }

        List<String> waiting = new ArrayList<>();
        send("GET", "/shelter-applications?status=PENDING&limit=200", null, null, reviewer).body().get("items")
                .forEach(item -> waiting.add(item.get("applicantId").asText()));
        assertTrue(waiting.contains(userId));
        String history = send("GET", "/audit-events?entityId=" + userId, null, null, reviewer).body().toString();
        assertTrue(history.contains("APPLICATION_SUBMITTED"));
    }
}
