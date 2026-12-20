package com.warmmesh.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.dto.RegisterShelterRequest;
import com.warmmesh.model.Role;
import com.warmmesh.model.UserProfile;
import com.warmmesh.service.Caller;
import com.warmmesh.service.ShelterFixtures;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Json;
import org.junit.jupiter.api.BeforeEach;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Helpers for tests about shelters and their requests. */
public abstract class ShelterApiTest extends ApiTest {

    protected String organizationId;

    @BeforeEach
    void readOrganization() {
        organizationId = get("/me").body().get("organizationId").asText();
    }

    protected static Map<String, Object> shelterBody(String name) {
        Map<String, Object> body = new HashMap<>(Map.of(
                "name", name,
                "shelterType", "NGO",
                "address", "1 Test Street",
                "city", "Test City",
                "state", "Test State",
                "postalCode", "110001",
                "latitude", 28.6,
                "longitude", 77.2));
        body.putAll(Map.of(
                "managerName", "Test Manager",
                "managerEmail", "manager@warmmesh.test",
                "contactNumber", "+91 00000 00000",
                "deliveryHours", Map.of("open", "09:00", "close", "17:00"),
                "capacity", 100,
                "currentOccupancy", 80,
                "stock", List.of(Map.of("itemType", "BLANKETS", "usableQuantity", 15))));
        return body;
    }

    protected String registerShelter(String name) {
        String shelterId = Ids.random("SHL");
        ShelterFixtures.register(DB, APP, new Caller(new UserProfile(admin, "Test ADMIN", "admin@warmmesh.test",
                Role.ADMIN, organizationId, null, null), "local"),
                Json.readBody(Json.write(shelterBody(name)), RegisterShelterRequest.class), shelterId);
        return shelterId;
    }

    /** Claims of a new user who manages the given shelter. */
    protected Map<String, String> managerOf(String shelterId) {
        String userId = user("SHELTER", organizationId);
        DB.updateItem(r -> r.tableName(CONFIG.usersTable()).key(Map.of("userId", AttributeValue.fromS(userId)))
                .updateExpression("SET shelterId = :s")
                .expressionAttributeValues(Map.of(":s", AttributeValue.fromS(shelterId))));
        return claims(userId, "SHELTER");
    }

    protected static Map<String, Object> requestBody(String shelterId, String itemType, int quantity) {
        return new HashMap<>(Map.of(
                "shelterId", shelterId,
                "items", List.of(Map.of("itemType", itemType, "requestedQuantity", quantity)),
                "urgency", "HIGH",
                "reason", "Nights are getting colder"));
    }

    protected String request(String shelterId, String itemType, int quantity) {
        Reply reply = post("/requests", requestBody(shelterId, itemType, quantity), key());
        assertEquals(201, reply.status(), reply.body().toString());
        return reply.body().at("/items/0/requestId").asText();
    }

    protected JsonNode demand(String itemType) {
        for (JsonNode item : get("/demand/overview").body().get("items")) {
            if (item.get("itemType").asText().equals(itemType)) {
                return item;
            }
        }
        throw new AssertionError("No demand entry for " + itemType);
    }

    /** Puts a request in a state that only dispatch, or a verified delivery, would bring it to. */
    protected static void setQuantities(String requestId, long open, long committed, long fulfilled, String status) {
        Map<String, AttributeValue> key = Map.of("requestId", AttributeValue.fromS(requestId));
        String organization = DB.getItem(r -> r.tableName(CONFIG.shelterRequestsTable()).key(key))
                .item().get("organizationId").s();
        DB.updateItem(r -> r.tableName(CONFIG.shelterRequestsTable()).key(key)
                .updateExpression("SET openQuantity = :o, committedQuantity = :c, fulfilledQuantity = :f, "
                        + "#s = :s, organizationStatus = :os")
                .expressionAttributeNames(Map.of("#s", "status"))
                .expressionAttributeValues(Map.of(
                        ":o", AttributeValue.fromN("" + open),
                        ":c", AttributeValue.fromN("" + committed),
                        ":f", AttributeValue.fromN("" + fulfilled),
                        ":s", AttributeValue.fromS(status),
                        ":os", AttributeValue.fromS(organization + "#" + status))));
    }
}
