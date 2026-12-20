package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.support.DispatchApiTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ReallocationApiTest extends DispatchApiTest {

    private Map<String, String> volunteer;
    private String deliveryId;
    private String otherRequest;

    @BeforeEach
    void collect() {
        volunteer = volunteer(50);
        deliveryId = collected(volunteer, 40);
        otherRequest = request(registerShelter("Shelter B"), "BLANKETS", 30);
    }

    private Reply propose(Object... requestsAndQuantities) {
        List<Map<String, Object>> destinations = new ArrayList<>();
        for (int i = 0; i < requestsAndQuantities.length; i += 2) {
            destinations.add(Map.of("requestId", requestsAndQuantities[i], "quantity", requestsAndQuantities[i + 1]));
        }
        return post("/reallocation-plans", Map.of("deliveryId", deliveryId, "destinations", destinations,
                "reason", "Shelter A needs fewer", "version", delivery(deliveryId).get("version").asLong()), key());
    }

    private static Reply answer(Map<String, String> user, String planId, String step, String key) {
        return send("POST", "/reallocation-plans/" + planId + "/" + step, Map.of("version", 1), key, user);
    }

    private static String planId(Reply reply) {
        assertEquals(201, reply.status(), reply.body().toString());
        return reply.body().get("planId").asText();
    }

    @Test
    void aSplitMovesCommitmentsAndKeepsTheStockInTransit() {
        String planId = planId(propose(requestId, 25, otherRequest, 15));
        assertEquals("REQUIRES_REVIEW", delivery(deliveryId).get("status").asText());
        assertDemand(requestId, 30, 40);
        assertDemand(otherRequest, 30, 0);

        String key = key();
        assertStatus("APPLIED", answer(volunteer, planId, "accept", key));
        assertStatus("APPLIED", answer(volunteer, planId, "accept", key));
        assertStock(centreId, 60, 0, 40);
        assertDemand(requestId, 45, 25);
        assertDemand(otherRequest, 15, 15);

        assertEquals("SUPERSEDED", delivery(deliveryId).get("status").asText());
        List<JsonNode> children = allPages("/deliveries?status=IN_TRANSIT");
        assertEquals(2, children.size());
        assertEquals(40, children.stream().mapToInt(d -> d.get("quantity").asInt()).sum());
        assertTrue(children.stream().allMatch(d -> d.get("parentDeliveryId").asText().equals(deliveryId)));
        assertEquals(2, send("GET", "/volunteers/me", null, null, volunteer).body().get("activeDeliveryIds").size());
        children.forEach(d -> assertStatus("AWAITING_VERIFICATION",
                step(volunteer, d.get("deliveryId").asText(), "arrived", Map.of())));
        assertRefused("PLAN_CLOSED", answer(volunteer, planId, "accept", key()));
    }

    @Test
    void aPlanMustFitItemQuantityAndDemand() {
        assertEquals("The quantities add up to 39, but 40 are in transit.",
                propose(requestId, 25, otherRequest, 14).fieldError("destinations"));
        assertEquals("Only 30 are outstanding.", propose(otherRequest, 40).fieldError("destinations.0.quantity"));
        assertEquals("This is the current destination.", propose(requestId, 40).fieldError("destinations"));
        assertEquals("Choose each request only once.",
                propose(otherRequest, 20, otherRequest, 20).fieldError("destinations"));
        assertEquals("This request is for a different item.",
                propose(request(shelterId, "JACKETS", 50), 40).fieldError("destinations.0.requestId"));
        assertEquals("IN_TRANSIT", delivery(deliveryId).get("status").asText());
    }

    @Test
    void onlyTheVolunteerWithTheSuppliesCanAccept() {
        String planId = planId(propose(requestId, 25, otherRequest, 15));
        assertEquals(404, answer(volunteer(50), planId, "accept", key()).status());
        assertEquals(403, answer(administrator(), planId, "accept", key()).status());
        assertEquals(403, answer(volunteer, planId, "withdraw", key()).status());
        assertEquals(200, send("GET", "/reallocation-plans/" + planId, null, null, volunteer).status());
    }

    @Test
    void demandIsCheckedAgainWhenThePlanIsAccepted() {
        String planId = planId(propose(requestId, 10, otherRequest, 30));
        patch("/requests/" + otherRequest, Map.of("requestedQuantity", 20, "version", 1));
        assertRefused("DESTINATION_UNAVAILABLE", answer(volunteer, planId, "accept", key()));
        assertStock(centreId, 60, 0, 40);
        assertDemand(requestId, 30, 40);
        assertDemand(otherRequest, 20, 0);
    }

    @Test
    void aReviewCannotEndWhileAPlanIsOpenAndAWithdrawnPlanIsDead() {
        String planId = planId(propose(requestId, 25, otherRequest, 15));
        assertRefused("REALLOCATION_OPEN", step(administrator(), deliveryId, "resolve", Map.of("reason", "Carry on")));
        assertRefused("REALLOCATION_OPEN", propose(requestId, 20, otherRequest, 20));
        assertStatus("WITHDRAWN", answer(administrator(), planId, "withdraw", key()));
        assertRefused("PLAN_CLOSED", answer(volunteer, planId, "accept", key()));
        assertStatus("IN_TRANSIT", step(administrator(), deliveryId, "resolve", Map.of("reason", "Carry on")));
    }

    @Test
    void acceptingAndWithdrawingAtOnceLeavesOneOutcome() throws Exception {
        String planId = planId(propose(requestId, 25, otherRequest, 15));
        List<Reply> replies = together(List.of(
                () -> answer(volunteer, planId, "accept", key()),
                () -> answer(administrator(), planId, "withdraw", key())));
        assertEquals(1, succeeded(replies), replies.toString());
        boolean applied = replies.getFirst().status() == 200;
        assertDemand(otherRequest, applied ? 15 : 30, applied ? 15 : 0);
        assertStock(centreId, 60, 0, 40);
    }

    @Test
    void aVolunteerCanDeclineWithAReasonAndNothingMoves() {
        String planId = planId(propose(requestId, 25, otherRequest, 15));
        Map<String, Object> body = Map.of("reason", "The road there is closed", "version", 1);
        String path = "/reallocation-plans/" + planId + "/decline";
        assertEquals(404, send("POST", path, body, key(), volunteer(50)).status());
        assertEquals(403, send("POST", path, body, key(), administrator()).status());
        assertEquals(400, send("POST", path, Map.of("version", 1), key(), volunteer).status());
        String key = key();
        assertStatus("DECLINED", send("POST", path, body, key, volunteer));
        assertStatus("DECLINED", send("POST", path, body, key, volunteer));
        assertEquals("The road there is closed",
                get("/reallocation-plans/" + planId).body().get("declineReason").asText());
        assertEquals("REQUIRES_REVIEW", delivery(deliveryId).get("status").asText());
        assertTrue(delivery(deliveryId).get("openPlanId").isNull());
        assertDemand(requestId, 30, 40);
        assertStock(centreId, 60, 0, 40);
        assertRefused("PLAN_CLOSED", answer(volunteer, planId, "accept", key()));
        planId(propose(requestId, 20, otherRequest, 20));
    }
}
