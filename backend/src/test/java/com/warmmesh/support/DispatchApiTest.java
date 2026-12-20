package com.warmmesh.support;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** The specification's scenario: 100 blankets at a centre, and a shelter that still needs 70. */
public abstract class DispatchApiTest extends ShelterApiTest {

    protected String centreId;
    protected String shelterId;
    protected String requestId;

    @BeforeEach
    void prepareScenario() {
        centreId = createCentre("Centre A");
        donate(centreId, "BLANKETS", 100);
        shelterId = registerShelter("Shelter A");
        requestId = request(shelterId, "BLANKETS", 70);
    }

    /** Claims of a new approved volunteer who signed up first, as they would have to. */
    protected Map<String, String> volunteer(int capacity) {
        String email = UUID.randomUUID() + "@warmmesh.test";
        String userId = ACCOUNTS.signUp("Test Volunteer", email, "a-long-test-password");
        Reply reply = post("/volunteers", Map.of("email", email, "contactNumber", "+91 00000 00077",
                "vehicleType", "CAR", "carryingCapacity", capacity, "approvalStatus", "APPROVED"), key());
        assertEquals(201, reply.status(), reply.body().toString());
        return claims(userId, "VOLUNTEER");
    }

    protected Reply publish(String centre, String request, int quantity) {
        return post("/deliveries", Map.of("centreId", centre, "requestId", request, "quantity", quantity), key());
    }

    protected String order(int quantity) {
        Reply reply = publish(centreId, requestId, quantity);
        assertEquals(201, reply.status(), reply.body().toString());
        return reply.body().get("deliveryId").asText();
    }

    protected JsonNode delivery(String deliveryId) {
        return get("/deliveries/" + deliveryId).body();
    }

    /** Takes a step with the delivery's current version. */
    protected Reply step(Map<String, String> user, String deliveryId, String step, Map<String, Object> body) {
        Map<String, Object> full = new HashMap<>(body);
        full.put("version", delivery(deliveryId).get("version").asLong());
        return send("POST", "/deliveries/" + deliveryId + "/" + step, full, key(), user);
    }

    protected Map<String, String> administrator() {
        return claims(admin, "ADMIN");
    }

    protected Reply claim(Map<String, String> volunteer, String deliveryId) {
        return step(volunteer, deliveryId, "claim", Map.of());
    }

    protected Reply pickUp(String deliveryId, int counted) {
        return step(administrator(), deliveryId, "confirm-pickup", Map.of("quantityCollected", counted));
    }

    /** A delivery that has left the centre. */
    protected String collected(Map<String, String> volunteer, int quantity) {
        String id = order(quantity);
        assertStatus("CLAIMED", claim(volunteer, id));
        assertStatus("IN_TRANSIT", pickUp(id, quantity));
        return id;
    }

    protected static void assertStatus(String status, Reply reply) {
        assertEquals(200, reply.status(), reply.body().toString());
        assertEquals(status, reply.body().get("status").asText());
    }

    protected static void assertRefused(String code, Reply reply) {
        assertEquals(409, reply.status(), reply.body().toString());
        assertEquals(code, reply.errorCode());
    }

    protected static void assertStock(String centre, long available, long reserved, long inTransit) {
        Map<String, AttributeValue> stock = stored(centre, "BLANKETS");
        assertEquals(List.of(available, reserved, inTransit, 0L), List.of(counter(stock, "available"),
                counter(stock, "reserved"), counter(stock, "inTransit"), counter(stock, "delivered")));
        assertInvariant(stock);
    }

    protected void assertDemand(String request, long open, long committed) {
        JsonNode r = get("/requests/" + request).body();
        assertEquals(List.of(open, committed, 0L), List.of(r.get("openQuantity").asLong(),
                r.get("committedQuantity").asLong(), r.get("fulfilledQuantity").asLong()));
        assertEquals(r.get("requestedQuantity").asLong(), open + committed);
    }

    protected static long succeeded(List<Reply> replies) {
        return replies.stream().filter(r -> r.status() == 200).count();
    }

    /** Runs the calls at the same moment and returns their replies in the same order. */
    protected static List<Reply> together(List<Callable<Reply>> calls) throws Exception {
        try (var pool = Executors.newFixedThreadPool(calls.size())) {
            List<Reply> replies = new ArrayList<>();
            for (Future<Reply> future : pool.invokeAll(calls)) {
                replies.add(future.get());
            }
            return replies;
        }
    }
}
