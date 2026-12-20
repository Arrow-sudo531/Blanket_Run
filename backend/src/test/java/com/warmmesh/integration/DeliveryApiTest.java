package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.support.DispatchApiTest;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DeliveryApiTest extends DispatchApiTest {

    /** The claim of a new order, which still has its first version. */
    private static Callable<Reply> claiming(Map<String, String> volunteer, String id) {
        return () -> send("POST", "/deliveries/" + id + "/claim", Map.of("version", 1), key(), volunteer);
    }

    @Test
    void followsTheSpecifiedScenario() {
        Map<String, String> volunteer = volunteer(50);
        String id = order(40);
        assertEquals("PENDING", delivery(id).get("status").asText());
        assertStock(centreId, 100, 0, 0);
        assertDemand(requestId, 70, 0);

        assertStatus("CLAIMED", claim(volunteer, id));
        assertStock(centreId, 60, 40, 0);
        assertDemand(requestId, 30, 40);
        assertRefused("DELIVERY_UNAVAILABLE", claim(volunteer(50), id));

        assertStatus("IN_TRANSIT", pickUp(id, 40));
        assertStock(centreId, 60, 0, 40);

        assertStatus("AWAITING_VERIFICATION", step(volunteer, id, "arrived", Map.of()));
        assertStock(centreId, 60, 0, 40);
        assertDemand(requestId, 30, 40);
        assertTrue(delivery(id).get("completedAt").isNull());

        List<String> actions = allPages("/deliveries/" + id + "/history").stream()
                .map(e -> e.get("action").asText()).toList();
        assertEquals(4, actions.size());
        assertTrue(actions.containsAll(List.of("DELIVERY_CREATED", "DELIVERY_CLAIMED", "DELIVERY_PICKED_UP",
                "DELIVERY_ARRIVED")));
    }

    @Test
    void publishingNeedsStockDemandAndActivePlaces() {
        assertRefused("EXCEEDS_DEMAND", publish(centreId, requestId, 71));
        String large = request(shelterId, "BLANKETS", 500);
        assertRefused("INSUFFICIENT_STOCK", publish(centreId, large, 101));
        assertRefused("INSUFFICIENT_STOCK", publish(centreId, request(shelterId, "JACKETS", 5), 5));
        assertEquals(400, publish(centreId, requestId, 0).status());
        assertEquals("Supply request not found.", publish(centreId, "REQ-none", 5).fieldError("requestId"));

        patch("/centres/" + centreId, Map.of("status", "INACTIVE"));
        assertRefused("CENTRE_INACTIVE", publish(centreId, requestId, 5));
        assertTrue(allPages("/deliveries").isEmpty());
    }

    @Test
    void publishingTwiceWithOneKeyCreatesOneOrder() {
        String key = key();
        Map<String, Object> body = Map.of("centreId", centreId, "requestId", requestId, "quantity", 40);
        Reply first = post("/deliveries", body, key);
        Reply second = post("/deliveries", body, key);
        assertEquals(201, first.status());
        assertEquals(200, second.status());
        assertEquals(first.body(), second.body());
        assertEquals(1, allPages("/deliveries").size());
    }

    @Test
    void ofManySimultaneousClaimsExactlyOneSucceeds() throws Exception {
        String id = order(40);
        List<Reply> replies = together(List.of(claiming(volunteer(50), id), claiming(volunteer(50), id),
                claiming(volunteer(50), id), claiming(volunteer(50), id)));
        assertEquals(1, succeeded(replies), replies.toString());
        replies.stream().filter(r -> r.status() != 200).forEach(r -> assertRefused("DELIVERY_UNAVAILABLE", r));
        assertStock(centreId, 60, 40, 0);
        assertDemand(requestId, 30, 40);
        assertEquals(3, get("/dispatch/summary").body().get("availableVolunteers").asInt());
    }

    @Test
    void simultaneousClaimsOnTheSameStockNeverOverReserve() throws Exception {
        String large = request(shelterId, "BLANKETS", 500);
        // Each fits the 100 that are available, but no more than two of them fit together.
        List<Callable<Reply>> claims = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            claims.add(claiming(volunteer(50), publish(centreId, large, 45).body().get("deliveryId").asText()));
        }
        List<Reply> replies = together(claims);
        assertEquals(2, succeeded(replies), replies.toString());
        replies.stream().filter(r -> r.status() != 200).forEach(r -> assertRefused("INSUFFICIENT_STOCK", r));
        assertStock(centreId, 10, 90, 0);
        assertDemand(large, 410, 90);
    }

    @Test
    void oneVolunteerCannotClaimTwoOrdersAtOnce() throws Exception {
        Map<String, String> volunteer = volunteer(50);
        List<Reply> replies = together(List.of(claiming(volunteer, order(10)), claiming(volunteer, order(10))));
        assertEquals(1, succeeded(replies), replies.toString());
        replies.stream().filter(r -> r.status() != 200).forEach(r -> assertRefused("VOLUNTEER_BUSY", r));
        assertStock(centreId, 90, 10, 0);
    }

    @Test
    void repeatingAClaimChangesNothing() {
        Map<String, String> volunteer = volunteer(50);
        String path = "/deliveries/" + order(40) + "/claim";
        String key = key();
        Reply first = send("POST", path, Map.of("version", 1), key, volunteer);
        Reply again = send("POST", path, Map.of("version", 1), key, volunteer);
        assertStatus("CLAIMED", again);
        assertEquals(first.body(), again.body());
        assertStock(centreId, 60, 40, 0);
    }

    @Test
    void theClaimChecksVolunteerAndCapacity() {
        String id = order(40);
        assertRefused("CAPACITY_EXCEEDED", claim(volunteer(39), id));

        Map<String, String> away = volunteer(50);
        assertEquals(200, send("PATCH", "/volunteers/me", Map.of("availability", "UNAVAILABLE", "version", 1),
                null, away).status());
        assertRefused("VOLUNTEER_UNAVAILABLE", claim(away, id));

        Map<String, String> inactive = volunteer(50);
        String volunteerId = send("GET", "/volunteers/me", null, null, inactive).body().get("volunteerId").asText();
        patch("/volunteers/" + volunteerId, Map.of("approvalStatus", "INACTIVE", "version", 1));
        assertEquals("VOLUNTEER_NOT_APPROVED", claim(inactive, id).errorCode());
        assertEquals(403, send("GET", "/deliveries/available", null, null, inactive).status());

        // The role alone is not enough: an administrator has to register the person.
        assertEquals("VOLUNTEER_NOT_REGISTERED",
                claim(claims(user("VOLUNTEER", organizationId), "VOLUNTEER"), id).errorCode());
        assertStock(centreId, 100, 0, 0);
    }

    @Test
    void volunteersCannotReachOthersDeliveriesOrAdministratorSteps() {
        Map<String, String> owner = volunteer(50);
        Map<String, String> other = volunteer(50);
        String id = order(40);

        JsonNode offered = send("GET", "/deliveries/available", null, null, other).body().at("/items/0");
        assertEquals(id, offered.get("deliveryId").asText());
        assertTrue(offered.at("/shelter/contactNumber").isNull());
        assertTrue(offered.get("createdByName").isNull());

        claim(owner, id);
        JsonNode own = send("GET", "/deliveries/" + id, null, null, owner).body();
        assertFalse(own.at("/shelter/contactNumber").isNull());
        assertEquals(1, send("GET", "/deliveries/mine", null, null, owner).body().get("items").size());

        assertEquals(404, send("GET", "/deliveries/" + id, null, null, other).status());
        assertEquals(404, step(other, id, "cancel", Map.of("reason", "Not mine at all")).status());
        assertEquals(404, step(other, id, "arrived", Map.of()).status());
        assertEquals(403, step(owner, id, "confirm-pickup", Map.of("quantityCollected", 40)).status());
        assertEquals(403, send("GET", "/deliveries", null, null, owner).status());
        assertEquals(403, send("GET", "/volunteers", null, null, owner).status());
        assertEquals(403, send("GET", "/deliveries/" + id, null, null, managerOf(shelterId)).status());

        Map<String, String> stranger = claims(user("ADMIN", "org-other"), "ADMIN");
        assertEquals(404, send("GET", "/deliveries/" + id, null, null, stranger).status());
    }

    @Test
    void pickupHappensExactlyOnce() throws Exception {
        String id = order(40);
        claim(volunteer(50), id);
        Callable<Reply> confirm = () -> post("/deliveries/" + id + "/confirm-pickup",
                Map.of("quantityCollected", 40, "version", 2), key());
        List<Reply> replies = together(List.of(confirm, confirm, confirm));
        assertEquals(1, succeeded(replies), replies.toString());
        replies.stream().filter(r -> r.status() != 200).forEach(r -> assertRefused("INVALID_STATUS", r));
        assertStock(centreId, 60, 0, 40);
    }

    @Test
    void aDifferentCountAtPickupOpensAReviewAndMovesNoStock() {
        String id = order(40);
        claim(volunteer(50), id);
        assertStatus("REQUIRES_REVIEW", pickUp(id, 38));
        assertEquals("PICKUP_DISCREPANCY", delivery(id).at("/issue/kind").asText());
        assertEquals(38, delivery(id).at("/issue/quantity").asInt());
        assertStock(centreId, 60, 40, 0);

        // The administrator corrects the quantity, which releases two, and lets the delivery carry on.
        assertEquals(200, patch("/deliveries/" + id, Map.of("quantity", 38, "version", 3)).status());
        assertStock(centreId, 62, 38, 0);
        assertDemand(requestId, 32, 38);
        assertStatus("CLAIMED", step(administrator(), id, "resolve", Map.of("reason", "Two were damaged")));
        assertStatus("IN_TRANSIT", pickUp(id, 38));
        assertStock(centreId, 62, 0, 38);
    }

    @Test
    void refusesStepsOutOfOrder() {
        Map<String, String> volunteer = volunteer(50);
        String id = order(40);
        assertRefused("INVALID_STATUS", pickUp(id, 40));
        claim(volunteer, id);
        assertRefused("INVALID_STATUS", step(volunteer, id, "arrived", Map.of()));
        pickUp(id, 40);
        assertRefused("ALREADY_COLLECTED", step(administrator(), id, "cancel", Map.of("reason", "Too late now")));
        assertRefused("INVALID_STATUS", patch("/deliveries/" + id, Map.of("quantity", 30, "version", 3)));
        assertRefused("INVALID_STATUS", step(administrator(), id, "confirm-return",
                Map.of("quantityReturned", 40, "reason", "Not under review")));
        step(volunteer, id, "arrived", Map.of());
        assertRefused("INVALID_STATUS", step(volunteer, id, "report-disruption", Map.of("reason", "After arriving")));
        assertEquals(400, patch("/deliveries/" + id, Map.of("status", "DELIVERED", "version", 4)).status());
        assertStock(centreId, 60, 0, 40);
    }

    @Test
    void cancellingAnUnclaimedOrderTouchesNoStock() {
        String id = order(40);
        assertStatus("CANCELLED", step(administrator(), id, "cancel", Map.of("reason", "Published by mistake")));
        assertStock(centreId, 100, 0, 0);
        assertDemand(requestId, 70, 0);
    }

    @Test
    void cancellingAClaimReleasesEverythingOnce() {
        Map<String, String> volunteer = volunteer(50);
        String id = order(40);
        claim(volunteer, id);
        String path = "/deliveries/" + id + "/cancel";
        Map<String, Object> body = Map.of("reason", "My car broke down", "version", 2);
        String key = key();
        assertStatus("CANCELLED", send("POST", path, body, key, volunteer));
        assertStatus("CANCELLED", send("POST", path, body, key, volunteer));
        assertRefused("INVALID_STATUS", send("POST", path, body, key(), volunteer));
        assertStock(centreId, 100, 0, 0);
        assertDemand(requestId, 70, 0);
        // The volunteer is free again.
        assertStatus("CLAIMED", claim(volunteer, order(10)));
    }

    @Test
    void pickupAndCancellationCannotBothWin() throws Exception {
        Map<String, String> volunteer = volunteer(50);
        String id = order(40);
        claim(volunteer, id);
        List<Reply> replies = together(List.of(
                () -> post("/deliveries/" + id + "/confirm-pickup", Map.of("quantityCollected", 40, "version", 2), key()),
                () -> send("POST", "/deliveries/" + id + "/cancel", Map.of("reason", "Changed my mind", "version", 2),
                        key(), volunteer)));
        assertEquals(1, succeeded(replies), replies.toString());
        boolean pickedUp = replies.getFirst().status() == 200;
        assertStock(centreId, pickedUp ? 60 : 100, 0, pickedUp ? 40 : 0);
        assertDemand(requestId, pickedUp ? 30 : 70, pickedUp ? 40 : 0);
    }

    @Test
    void returnedSuppliesAreCountedBackIn() {
        Map<String, String> volunteer = volunteer(50);
        String id = collected(volunteer, 40);
        assertStatus("REQUIRES_REVIEW", step(volunteer, id, "report-disruption", Map.of("reason", "The road is closed")));
        assertEquals("Only 40 were collected.", step(administrator(), id, "confirm-return",
                Map.of("quantityReturned", 41, "reason", "Counted at the centre")).fieldError("quantityReturned"));
        assertStatus("CANCELLED", step(administrator(), id, "confirm-return",
                Map.of("quantityReturned", 37, "reason", "Counted at the centre")));
        assertStock(centreId, 97, 0, 0);
        assertEquals(-3, counter(stored(centreId, "BLANKETS"), "netAdjustments"));
        assertDemand(requestId, 70, 0);
        assertStatus("CLAIMED", claim(volunteer, order(10)));
    }

    @Test
    void anAdministratorCanRecordAProblemThatAVolunteerToldThemAbout() {
        Map<String, String> volunteer = volunteer(50);
        String id = collected(volunteer, 40);
        assertEquals(404, step(volunteer(60), id, "report-disruption", Map.of("reason", "Not my delivery")).status());
        assertStatus("REQUIRES_REVIEW", step(administrator(), id, "report-disruption", Map.of("reason", "They called in")));
        assertStock(centreId, 60, 0, 40);
        assertStatus("IN_TRANSIT", step(administrator(), id, "resolve", Map.of("reason", "The road is open again")));
    }

    @Test
    void ordersThatNoLongerFitAreFlaggedAndCannotBeClaimed() {
        Map<String, String> volunteer = volunteer(50);
        String id = order(40);
        assertEquals(200, patch("/requests/" + requestId, Map.of("requestedQuantity", 30, "version", 1)).status());

        assertEquals("EXCEEDS_DEMAND", delivery(id).at("/problems/0").asText());
        assertEquals(1, get("/dispatch/summary").body().get("blockedOrders").asInt());
        assertTrue(send("GET", "/deliveries/available", null, null, volunteer).body().get("items").isEmpty());
        assertRefused("EXCEEDS_DEMAND", claim(volunteer, id));

        assertEquals(200, patch("/deliveries/" + id, Map.of("quantity", 30, "version", 1)).status());
        assertTrue(delivery(id).get("problems").isEmpty());
        assertStatus("CLAIMED", claim(volunteer, id));
        assertDemand(requestId, 0, 30);
    }

    @Test
    void aClaimedOrderCanOnlyBeLowered() {
        String id = order(40);
        claim(volunteer(50), id);
        assertEquals(400, patch("/deliveries/" + id, Map.of("quantity", 41, "version", 2)).status());
        assertRefused("STALE_VERSION", patch("/deliveries/" + id, Map.of("quantity", 25, "version", 1)));
        assertEquals(200, patch("/deliveries/" + id, Map.of("quantity", 25, "version", 2)).status());
        assertStock(centreId, 75, 25, 0);
        assertDemand(requestId, 45, 25);
    }

    @Test
    void aLowerNeedPutsCommittedDeliveriesUnderReview() {
        Map<String, String> manager = managerOf(shelterId);
        String first = collected(volunteer(50), 40);
        String second = order(20);
        claim(volunteer(50), second);
        long version = get("/requests/" + requestId).body().get("version").asLong();
        assertRefused("QUANTITY_BELOW_COMMITTED",
                patch("/requests/" + requestId, Map.of("requestedQuantity", 45, "version", version)));

        Map<String, Object> body = Map.of("neededQuantity", 45, "reason", "Families moved away", "version", version);
        String key = key();
        String path = "/requests/" + requestId + "/report-lower-need";
        assertEquals(200, send("POST", path, body, key, manager).status());
        assertEquals(200, send("POST", path, body, key, manager).status());

        // 60 were committed and 45 are needed: the 20 that are still at the centre cover the difference.
        assertEquals("REQUIRES_REVIEW", delivery(second).get("status").asText());
        assertEquals("DEMAND_CHANGE", delivery(second).at("/issue/kind").asText());
        assertEquals("IN_TRANSIT", delivery(first).get("status").asText());
        assertStock(centreId, 40, 20, 40);
        assertDemand(requestId, 10, 60);
        assertEquals(404, send("POST", path, body, key(), managerOf(registerShelter("Another"))).status());

        String history = send("GET", "/requests/" + requestId + "/history", null, null, manager).body().toString();
        assertTrue(history.contains("REQUEST_COMMITTED") && history.contains("A volunteer"));
        assertFalse(history.contains("Test Volunteer"));
    }

    @Test
    void theDirectoryAndSummaryCountStoredRecords() {
        Map<String, String> volunteer = volunteer(50);
        order(5);
        String claimed = order(10);
        claim(volunteer, claimed);
        step(administrator(), order(7), "cancel", Map.of("reason", "Not needed"));

        assertEquals(3, allPages("/deliveries?limit=2").size());
        assertEquals(1, allPages("/deliveries?status=CLAIMED").size());
        assertEquals(1, allPages("/deliveries?shelterId=" + shelterId + "&status=PENDING").size());
        assertEquals(3, allPages("/deliveries?centreId=" + centreId + "&itemType=BLANKETS").size());
        assertEquals(1, allPages("/deliveries?volunteerId="
                + delivery(claimed).at("/volunteer/volunteerId").asText()).size());

        JsonNode summary = get("/dispatch/summary").body();
        Map<String, Integer> byStatus = new HashMap<>();
        summary.get("byStatus").forEach(s -> byStatus.put(s.get("status").asText(), s.get("deliveries").asInt()));
        assertEquals(3, summary.get("totalOrders").asInt());
        assertEquals(List.of(1, 1, 1, 0), List.of(byStatus.get("PENDING"), byStatus.get("CLAIMED"),
                byStatus.get("CANCELLED"), byStatus.get("IN_TRANSIT")));
        assertEquals(10, summary.get("reservedQuantity").asInt());
        assertEquals(0, summary.get("inTransitQuantity").asInt());
        assertEquals(1, summary.get("registeredVolunteers").asInt());
        assertEquals(0, summary.get("availableVolunteers").asInt());
        assertEquals(403, send("GET", "/dispatch/summary", null, null, volunteer).status());
    }

    @Test
    void aProblemCanHaveATypeAPositionAndADelay() {
        Map<String, String> volunteer = volunteer(50);
        String id = collected(volunteer, 40);
        Reply refused = step(volunteer, id, "report-disruption",
                Map.of("reason", "Stuck in traffic", "latitude", 28.6, "estimatedDelayMinutes", 0));
        assertEquals(400, refused.status());
        assertEquals("This field is required.", refused.fieldError("longitude"));
        assertEquals("This field is required.", refused.fieldError("type"));
        Reply reported = step(volunteer, id, "report-disruption", Map.of("reason", "Stuck in traffic",
                "type", "DELAY", "latitude", 28.6, "longitude", 77.2, "estimatedDelayMinutes", 45));
        assertStatus("REQUIRES_REVIEW", reported);
        var issue = delivery(id).at("/issue/disruption");
        assertEquals("DELAY", issue.get("type").asText());
        assertEquals(28.6, issue.get("latitude").asDouble());
        assertEquals(45, issue.get("estimatedDelayMinutes").asInt());
        assertFalse(get("/deliveries/" + id + "/history").body().toString().contains("28.6"));
        assertStatus("IN_TRANSIT", step(administrator(), id, "resolve", Map.of("reason", "Moving again")));
    }
}
