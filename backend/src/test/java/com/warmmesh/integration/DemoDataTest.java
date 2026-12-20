package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.config.AppConfig;
import com.warmmesh.config.AppContext;
import com.warmmesh.handler.ApiHandler;
import com.warmmesh.local.DemoData;
import com.warmmesh.support.ApiTest;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DemoDataTest extends ApiTest {

    @Test
    void fillsEveryStageThroughTheApiAndResetsOnlyItsOwnOrganization() {
        AppConfig config = DemoData.withSignUp(CONFIG);
        AppContext app = AppContext.create(DB, DOCUMENTS, ACCOUNTS, config, Clock.systemUTC());
        DemoData demo = new DemoData(DB, config, new ApiHandler(app), ACCOUNTS, new DemoData.People() {
            @Override
            public String create(String email, String name, String password) {
                return ACCOUNTS.signUp(name, email, password);
            }

            @Override
            public void upload(String url, String contentType, byte[] content) {
                assertTrue(DOCUMENTS.receive(url, contentType, content));
            }
        }, Clock.systemUTC());
        String demoPassword = "Demo" + UUID.randomUUID().toString().substring(0, 8) + "Aa1";
        DemoData.Summary summary = demo.fill(demoPassword, demoPassword, demoPassword);

        String adminId = summary.userIds().get(DemoData.ADMIN);
        Map<String, String> asAdmin = Map.of("sub", adminId, "token_use", "access", "cognito:groups", "[ADMIN]");
        List<String> statuses = summary.deliveries().keySet().stream()
                .map(id -> send("GET", "/deliveries/" + id, null, null, asAdmin).body().get("status").asText()).toList();
        assertEquals(List.of("DELIVERED", "CLAIMED", "REQUIRES_REVIEW", "IN_TRANSIT", "PENDING",
                "PENDING", "PENDING"), statuses);
        JsonNode stock = send("GET", "/inventory", null, null, asAdmin).body().get("items");
        assertFalse(stock.isEmpty());
        stock.forEach(i -> assertEquals(i.get("totalReceived").asLong() + i.path("netAdjustments").asLong(),
                i.get("available").asLong() + i.get("reserved").asLong() + i.get("inTransit").asLong()
                        + i.get("delivered").asLong(), i.toString()));
        assertEquals(1, send("GET", "/verification/discrepancies?status=OPEN", null, null, asAdmin)
                .body().get("items").size());
        assertEquals(1, send("GET", "/shelter-applications?status=PENDING", null, null, asAdmin)
                .body().get("items").size());
        assertEquals(1, send("GET", "/volunteers?approvalStatus=PENDING", null, null, asAdmin).body().get("items").size());
        Map<String, String> asManager = Map.of("sub", summary.userIds().get(DemoData.MANAGER), "token_use", "access",
                "cognito:groups", "[SHELTER]");
        assertEquals(1, send("GET", "/verification/receipts", null, null, asManager).body().get("items").size());

        Map<String, AttributeValue> otherUser = DB.getItem(r -> r.tableName(CONFIG.usersTable())
                .key(Map.of("userId", AttributeValue.fromS(admin)))).item();
        Map<String, Integer> deleted = demo.reset();
        assertTrue(deleted.values().stream().mapToInt(Integer::intValue).sum() > 50, deleted.toString());
        // The demo administrator has no profile any more.
        assertEquals(403, send("GET", "/inventory", null, null, asAdmin).status());
        assertEquals(otherUser, DB.getItem(r -> r.tableName(CONFIG.usersTable())
                .key(Map.of("userId", AttributeValue.fromS(admin)))).item());
        assertEquals(Map.of(), demo.reset().entrySet().stream().filter(e -> e.getValue() > 0)
                .collect(java.util.stream.Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue)));
    }
}
