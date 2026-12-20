package com.warmmesh.support;

import com.amazonaws.services.dynamodbv2.local.embedded.DynamoDBEmbedded;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.warmmesh.config.AppConfig;
import com.warmmesh.config.AppContext;
import com.warmmesh.handler.ApiHandler;
import com.warmmesh.local.LocalAuth;
import com.warmmesh.local.LocalDocuments;
import com.warmmesh.local.TemplateTables;
import org.junit.jupiter.api.BeforeEach;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Drives the Lambda handler with API Gateway events against an in-memory DynamoDB Local whose
 * tables come from template.yaml. Every test gets an organization of its own.
 */
public abstract class ApiTest {

    protected static final String TODAY = "2026-01-15";
    private static final ObjectMapper JSON = new ObjectMapper();

    protected static final DynamoDbClient DB = DynamoDBEmbedded.create(true).dynamoDbClient();
    protected static final AppConfig CONFIG = TemplateTables.create(DB, "test", "org-sign-up");
    private static final Path FILES = temporaryFolder();
    protected static final LocalAuth ACCOUNTS = new LocalAuth(List.of(), FILES.resolve("accounts.json"));
    protected static final LocalDocuments DOCUMENTS = new LocalDocuments(FILES, "http://documents.test/");
    protected static final AppContext APP = AppContext.create(DB, DOCUMENTS, ACCOUNTS, CONFIG,
            Clock.fixed(Instant.parse(TODAY + "T09:30:00Z"), ZoneOffset.UTC));
    private static final ApiHandler API = new ApiHandler(APP);

    protected record Reply(int status, JsonNode body, Map<String, String> headers) {
        public String errorCode() {
            return body.at("/error/code").asText();
        }

        public String fieldError(String field) {
            return body.at("/error/fields").path(field).asText(null);
        }
    }

    private static Path temporaryFolder() {
        try {
            Path folder = Files.createTempDirectory("warmmesh-test");
            Runtime.getRuntime().addShutdownHook(new Thread(() -> {
                try (var paths = Files.walk(folder)) {
                    paths.sorted(Comparator.reverseOrder()).forEach(path -> path.toFile().delete());
                } catch (IOException e) {
                    // Left for the operating system to clean up.
                }
            }));
            return folder;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    protected String admin;

    @BeforeEach
    void createAdmin() {
        admin = user("ADMIN", "org-" + UUID.randomUUID());
    }

    protected static String user(String role, String organizationId) {
        String userId = "user-" + UUID.randomUUID();
        DB.putItem(r -> r.tableName(CONFIG.usersTable()).item(Map.of(
                "userId", AttributeValue.fromS(userId),
                "name", AttributeValue.fromS("Test " + role),
                "email", AttributeValue.fromS(userId + "@warmmesh.test"),
                "role", AttributeValue.fromS(role),
                "organizationId", AttributeValue.fromS(organizationId),
                "createdAt", AttributeValue.fromS("2026-01-01T00:00:00.000Z"))));
        return userId;
    }

    protected static Map<String, String> claims(String userId, String group) {
        return Map.of("sub", userId, "token_use", "access", "cognito:groups", "[" + group + "]");
    }

    /** Sends a request with exactly these authorizer claims; null means no authorizer context. */
    protected static Reply send(String method, String pathAndQuery, Object body, String key, Map<String, String> claims) {
        String[] parts = pathAndQuery.split("\\?", 2);
        Map<String, String> query = new HashMap<>();
        if (parts.length > 1) {
            for (String pair : parts[1].split("&")) {
                String[] entry = pair.split("=", 2);
                query.put(entry[0], entry[1]);
            }
        }
        var context = APIGatewayV2HTTPEvent.RequestContext.builder()
                .withHttp(APIGatewayV2HTTPEvent.RequestContext.Http.builder().withMethod(method).build());
        if (claims != null) {
            context.withAuthorizer(APIGatewayV2HTTPEvent.RequestContext.Authorizer.builder()
                    .withJwt(APIGatewayV2HTTPEvent.RequestContext.Authorizer.JWT.builder()
                            .withClaims(claims).build()).build());
        }
        try {
            APIGatewayV2HTTPResponse response = API.handleRequest(APIGatewayV2HTTPEvent.builder()
                    .withRawPath(parts[0])
                    .withQueryStringParameters(query)
                    .withHeaders(key == null ? Map.of() : Map.of("Idempotency-Key", key))
                    .withBody(body == null || body instanceof String ? (String) body : JSON.writeValueAsString(body))
                    .withRequestContext(context.build())
                    .build(), null);
            return new Reply(response.getStatusCode(), JSON.readTree(response.getBody()), response.getHeaders());
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new AssertionError(e);
        }
    }

    protected Reply get(String path) {
        return send("GET", path, null, null, claims(admin, "ADMIN"));
    }

    protected Reply post(String path, Object body, String key) {
        return send("POST", path, body, key, claims(admin, "ADMIN"));
    }

    protected Reply patch(String path, Object body) {
        return send("PATCH", path, body, null, claims(admin, "ADMIN"));
    }

    protected static String key() {
        return UUID.randomUUID().toString();
    }

    protected static Map<String, Object> centreBody(String name) {
        return new HashMap<>(Map.of(
                "name", name,
                "address", "1 Test Street",
                "latitude", 28.6,
                "longitude", 77.2,
                "coordinatorName", "Test Coordinator",
                "contactNumber", "+91 00000 00000",
                "pickupHours", Map.of("open", "09:00", "close", "17:00")));
    }

    protected String createCentre(String name) {
        Reply reply = post("/centres", centreBody(name), key());
        assertEquals(201, reply.status(), reply.body().toString());
        return reply.body().get("centreId").asText();
    }

    protected static Map<String, Object> donationBody(String centreId, String itemType, int quantity) {
        return new HashMap<>(Map.of(
                "centreId", centreId,
                "itemType", itemType,
                "quantity", quantity,
                "condition", "GOOD",
                "receivedAt", TODAY));
    }

    protected Reply donate(String centreId, String itemType, int quantity) {
        Reply reply = post("/donations", donationBody(centreId, itemType, quantity), key());
        assertEquals(201, reply.status(), reply.body().toString());
        return reply;
    }

    /** The stored inventory item, read straight from DynamoDB; empty when there is none. */
    protected static Map<String, AttributeValue> stored(String centreId, String itemType) {
        return DB.getItem(r -> r.tableName(CONFIG.inventoryTable()).consistentRead(true).key(Map.of(
                "centreId", AttributeValue.fromS(centreId), "itemType", AttributeValue.fromS(itemType)))).item();
    }

    protected static long counter(Map<String, AttributeValue> item, String name) {
        return Long.parseLong(item.get(name).n());
    }

    protected static void assertInvariant(Map<String, AttributeValue> item) {
        assertEquals(counter(item, "totalReceived") + counter(item, "netAdjustments"),
                counter(item, "available") + counter(item, "reserved")
                        + counter(item, "inTransit") + counter(item, "delivered"));
    }

    /** Follows cursors to the end. */
    protected List<JsonNode> allPages(String path) {
        List<JsonNode> items = new ArrayList<>();
        String cursor = null;
        do {
            Reply reply = get(path + (cursor == null ? "" : "&cursor=" + cursor));
            assertEquals(200, reply.status(), reply.body().toString());
            reply.body().get("items").forEach(items::add);
            cursor = reply.body().get("nextCursor").asText(null);
        } while (cursor != null);
        return items;
    }
}
