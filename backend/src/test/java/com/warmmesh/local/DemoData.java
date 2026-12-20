package com.warmmesh.local;

import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.warmmesh.config.AppConfig;
import com.warmmesh.handler.ApiHandler;
import com.warmmesh.model.Role;
import com.warmmesh.service.AccountDirectory;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.KeySchemaElement;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * The demonstration organization that judges and visitors sign in to. Every record is fictional and is
 * made through the API's own routes, so stock, requests and deliveries obey the same rules as anything
 * entered in the app. Only {@link #reset} writes to the tables directly, and only to delete records of
 * {@link #ORGANIZATION}.
 */
public final class DemoData {

    /** The only organization this class deletes from. */
    public static final String ORGANIZATION = "org-warmmesh-demo";

    public static final String ADMIN = "demo.admin@example.com";
    public static final String MANAGER = "demo.shelter@example.com";
    public static final String VOLUNTEER = "demo.volunteer@example.com";
    /** Accounts that make the scenario richer. Their passwords are random and never shown. */
    static final List<String> HELPERS = List.of("demo.sarai@example.com", "demo.rohini@example.com",
            "demo.helper.one@example.com", "demo.helper.two@example.com", "demo.applicant@example.com",
            "demo.volunteer.applicant@example.com");

    /** Creates sign-in accounts, replacing any account with the same email, and receives uploads. */
    public interface People {
        /** @return the user ID of the new account */
        String create(String email, String name, String password);

        void upload(String url, String contentType, byte[] content);
    }

    /** What reset and fill did, for the person who runs them. */
    public record Summary(Map<String, String> userIds, Map<String, String> deliveries) {
    }

    private static final ObjectMapper JSON = new ObjectMapper();

    private final DynamoDbClient db;
    private final AppConfig config;
    private final ApiHandler api;
    private final AccountDirectory accounts;
    private final People people;
    private final Clock clock;

    /** @param config must send sign-ups to {@link #ORGANIZATION}; see {@link #withSignUp} */
    public DemoData(DynamoDbClient db, AppConfig config, ApiHandler api, AccountDirectory accounts, People people,
                    Clock clock) {
        if (!ORGANIZATION.equals(config.signupOrganizationId())) {
            throw new IllegalArgumentException("The demonstration needs sign-ups to go to " + ORGANIZATION);
        }
        this.db = db;
        this.config = config;
        this.api = api;
        this.accounts = accounts;
        this.people = people;
        this.clock = clock;
    }

    /** The same settings, with sign-ups going to the demonstration organization. */
    public static AppConfig withSignUp(AppConfig c) {
        return new AppConfig(c.stage(), c.usersTable(), c.centresTable(), c.donationsTable(), c.inventoryTable(),
                c.auditEventsTable(), c.sheltersTable(), c.shelterStockTable(), c.shelterRequestsTable(),
                c.shelterApplicationsTable(), c.volunteersTable(), c.deliveriesTable(), c.reallocationPlansTable(),
                c.devicesTable(), c.verificationTokensTable(), c.deliveryReceiptsTable(), c.discrepanciesTable(),
                c.verificationTokenMinutes(), c.documentsBucket(), c.userPoolId(), ORGANIZATION);
    }

    /** Every table of the stack. */
    private List<String> tables() {
        return List.of(config.usersTable(), config.centresTable(), config.donationsTable(), config.inventoryTable(),
                config.auditEventsTable(), config.sheltersTable(), config.shelterStockTable(),
                config.shelterRequestsTable(), config.shelterApplicationsTable(), config.volunteersTable(),
                config.deliveriesTable(), config.reallocationPlansTable(), config.devicesTable(),
                config.verificationTokensTable(), config.deliveryReceiptsTable(), config.discrepanciesTable());
    }

    /**
     * Deletes every record of the demonstration organization, including those of people who signed up
     * while sign-up led there. Records of other organizations are not read for anything but the filter.
     *
     * @return the number of records deleted per table
     */
    public Map<String, Integer> reset() {
        Map<String, Integer> deleted = new LinkedHashMap<>();
        for (String table : tables()) {
            List<String> keys = db.describeTable(r -> r.tableName(table)).table().keySchema().stream()
                    .map(KeySchemaElement::attributeName).toList();
            int count = 0;
            Map<String, AttributeValue> start = null;
            do {
                Map<String, AttributeValue> from = start;
                var page = db.scan(r -> r.tableName(table).consistentRead(true)
                        .filterExpression("organizationId = :org")
                        .expressionAttributeValues(Map.of(":org", AttributeValue.fromS(ORGANIZATION)))
                        .exclusiveStartKey(from));
                for (Map<String, AttributeValue> item : page.items()) {
                    if (!ORGANIZATION.equals(item.get("organizationId").s())) {
                        throw new IllegalStateException("Refusing to delete a record of another organization");
                    }
                    Map<String, AttributeValue> key = new HashMap<>();
                    keys.forEach(k -> key.put(k, item.get(k)));
                    db.deleteItem(r -> r.tableName(table).key(key)
                            .conditionExpression("organizationId = :org")
                            .expressionAttributeValues(Map.of(":org", AttributeValue.fromS(ORGANIZATION))));
                    count++;
                }
                start = page.hasLastEvaluatedKey() ? page.lastEvaluatedKey() : null;
            } while (start != null);
            deleted.put(table, count);
        }
        return deleted;
    }

    /**
     * Creates the accounts and the scenario. Run {@link #reset} first; the three published accounts get
     * the given passwords.
     */
    public Summary fill(String adminPassword, String managerPassword, String volunteerPassword) {
        Map<String, String> ids = new LinkedHashMap<>();
        String admin = people.create(ADMIN, "Demo Administrator", adminPassword);
        accounts.grant(admin, Role.ADMIN);
        db.putItem(r -> r.tableName(config.usersTable()).item(Map.of(
                "userId", AttributeValue.fromS(admin),
                "name", AttributeValue.fromS("Demo Administrator"),
                "email", AttributeValue.fromS(ADMIN),
                "role", AttributeValue.fromS("ADMIN"),
                "organizationId", AttributeValue.fromS(ORGANIZATION),
                "createdAt", AttributeValue.fromS(Instant.now(clock).toString()))));
        ids.put(ADMIN, admin);
        Map<String, String> asAdmin = claims(admin, "ADMIN");

        // Collection centres and their donations.
        String north = ok(call("POST", "/centres", centre("North Collection Centre (Demo)",
                "12 Ring Road, Model Town, Delhi", 28.7158, 77.1910, "Ritu Malhotra (Demo)", "+91 00000 00011"),
                asAdmin)).get("centreId").asText();
        String south = ok(call("POST", "/centres", centre("South Collection Centre (Demo)",
                "4 Mathura Road, Jangpura, Delhi", 28.5822, 77.2430, "Imran Qureshi (Demo)", "+91 00000 00012"),
                asAdmin)).get("centreId").asText();
        donate(asAdmin, north, "BLANKETS", 260, "NEW", "Example Textiles Ltd (Demo)", 6);
        donate(asAdmin, north, "JACKETS", 90, "GOOD", null, 5);
        donate(asAdmin, north, "SWEATERS", 70, "LIKE_NEW", "Residents' Welfare Group (Demo)", 4);
        donate(asAdmin, south, "BLANKETS", 180, "GOOD", "College Drive (Demo)", 3);
        donate(asAdmin, south, "THERMAL_WEAR", 60, "NEW", null, 2);
        donate(asAdmin, south, "JACKETS", 40, "GOOD", null, 1);

        // The shelter that the published manager account runs, through a real application.
        String manager = people.create(MANAGER, "Demo Shelter Manager", managerPassword);
        ids.put(MANAGER, manager);
        apply(manager, shelter("Yamuna Bank Night Shelter (Demo)", "GOVERNMENT", "Near Yamuna Bank Metro, Delhi",
                "110092", 28.6230, 77.2680, "Demo Shelter Manager", MANAGER, "+91 00000 00021", 120, 104, 130,
                Map.of("BLANKETS", 35, "JACKETS", 12)));
        ok(call("POST", "/shelter-applications/" + manager + "/decision",
                Map.of("decision", "APPROVE", "version", 1), asAdmin));
        Map<String, String> asManager = claims(manager, "SHELTER");
        String yamuna = ok(call("GET", "/me", null, asManager)).get("shelterId").asText();

        // Two more shelters, run by managers whose accounts are not part of the demonstration.
        String sarai = otherShelter(ids, asAdmin, "demo.sarai@example.com", "Sarai Family Shelter (Demo)",
                "COMMUNITY", "Sarai Kale Khan, Delhi", "110013", 28.5890, 77.2560, 60, 58,
                Map.of("BLANKETS", 10));
        String rohini = otherShelter(ids, asAdmin, "demo.rohini@example.com", "Rohini Women's Shelter (Demo)",
                "NGO", "Sector 3, Rohini, Delhi", "110085", 28.7040, 77.1010, 45, 39,
                Map.of("BLANKETS", 20, "SWEATERS", 6));

        // What the shelters need.
        String yamunaBlankets = request(asManager, yamuna, "BLANKETS", 110, "HIGH", 3,
                "Night temperatures are expected to drop below 5 °C this week.");
        String yamunaJackets = request(asManager, yamuna, "JACKETS", 30, "NORMAL", 7, "New arrivals without warm clothing.");
        String saraiBlankets = request(asAdmin, sarai, "BLANKETS", 70, "CRITICAL", 1, "Families with infants arrived overnight.");
        request(asAdmin, sarai, "THERMAL_WEAR", 25, "HIGH", 4, "For children and elderly residents.");
        String rohiniJackets = request(asAdmin, rohini, "JACKETS", 20, "NORMAL", 6, "Residents going out to work early need jackets.");
        String rohiniBlankets = request(asAdmin, rohini, "BLANKETS", 40, "HIGH", 3, "Blankets wear out after repeated washing.");
        request(asAdmin, rohini, "SWEATERS", 15, "NORMAL", 14, "Spare sweaters for new residents.");

        // Volunteers: the published one, two helpers who carry other deliveries, and one waiting for approval.
        String volunteer = people.create(VOLUNTEER, "Demo Volunteer", volunteerPassword);
        ids.put(VOLUNTEER, volunteer);
        Map<String, String> asVolunteer = registerVolunteer(asAdmin, volunteer, VOLUNTEER, "CAR", 150, "Central and East Delhi");
        Map<String, String> asOne = helper(ids, asAdmin, "demo.helper.one@example.com", "Kavya Rao (Demo)", "VAN", 200,
                "South Delhi");
        Map<String, String> asTwo = helper(ids, asAdmin, "demo.helper.two@example.com", "Farhan Ali (Demo)",
                "TWO_WHEELER", 60, "North Delhi");
        String applicant = people.create("demo.volunteer.applicant@example.com", "Arjun Mehta (Demo)", password());
        ids.put("demo.volunteer.applicant@example.com", applicant);
        ok(call("POST", "/volunteer-application", Map.of("contactNumber", "+91 00000 00044", "vehicleType", "CAR",
                "carryingCapacity", 100, "serviceArea", "West Delhi", "version", 0), claims(applicant, "")));

        // Deliveries at every stage.
        Map<String, String> deliveries = new LinkedHashMap<>();
        String first = order(asAdmin, north, yamunaBlankets, 40);
        claim(asVolunteer, first);
        pickUp(asAdmin, first, 40);
        arrive(asVolunteer, first);
        ok(call("POST", "/verification/confirm", Map.of("verificationCode", code(asVolunteer, first),
                "receivedQuantity", 40, "expectedDeliveryVersion", version(asAdmin, first)), asManager));
        deliveries.put(first, "DELIVERED, with a receipt");

        String second = order(asAdmin, south, saraiBlankets, 30);
        claim(asOne, second);
        deliveries.put(second, "CLAIMED, waiting for the administrator to confirm the pickup");

        String short_ = order(asAdmin, north, yamunaJackets, 20);
        claim(asTwo, short_);
        pickUp(asAdmin, short_, 20);
        arrive(asTwo, short_);
        ok(call("POST", "/verification/discrepancies", new HashMap<>(Map.of("verificationCode", code(asTwo, short_),
                "expectedDeliveryVersion", version(asAdmin, short_), "reportedQuantity", 16,
                "reason", "PARTIAL_DELIVERY", "custody", "AT_SHELTER",
                "notes", "Four jackets were missing from the carton (demo).")), asManager));
        deliveries.put(short_, "REQUIRES_REVIEW: a reported shortfall, waiting for the administrator");

        String onTheWay = order(asAdmin, north, yamunaBlankets, 30);
        claim(asVolunteer, onTheWay);
        pickUp(asAdmin, onTheWay, 30);
        deliveries.put(onTheWay, "IN_TRANSIT with the demo volunteer, to the demo shelter");

        deliveries.put(order(asAdmin, south, rohiniBlankets, 40), "PENDING");
        deliveries.put(order(asAdmin, north, rohiniJackets, 20), "PENDING");
        deliveries.put(order(asAdmin, south, yamunaBlankets, 25), "PENDING");

        // A shelter application waiting for review.
        String waiting = people.create("demo.applicant@example.com", "Neha Kapoor (Demo)", password());
        ids.put("demo.applicant@example.com", waiting);
        apply(waiting, shelter("Shahdara Winter Relief Camp (Demo)", "TEMPORARY_RELIEF", "GT Road, Shahdara, Delhi",
                "110032", 28.6730, 77.2890, "Neha Kapoor (Demo)", "demo.applicant@example.com", "+91 00000 00024",
                80, 52, 75, Map.of("BLANKETS", 5)));
        return new Summary(ids, deliveries);
    }

    private String otherShelter(Map<String, String> ids, Map<String, String> asAdmin, String email, String name,
                                String type, String address, String postalCode, double latitude, double longitude,
                                int capacity, int occupancy, Map<String, Integer> stock) {
        String userId = people.create(email, name.replace(" (Demo)", "") + " Manager (Demo)", password());
        ids.put(email, userId);
        apply(userId, shelter(name, type, address, postalCode, latitude, longitude,
                name.replace(" (Demo)", "") + " Manager (Demo)", email, "+91 00000 00022", capacity, occupancy, null,
                stock));
        ok(call("POST", "/shelter-applications/" + userId + "/decision",
                Map.of("decision", "APPROVE", "version", 1), asAdmin));
        return ok(call("GET", "/me", null, claims(userId, "SHELTER"))).get("shelterId").asText();
    }

    private void apply(String userId, Map<String, Object> shelter) {
        Map<String, String> who = claims(userId, "");
        List<Map<String, String>> documents = new ArrayList<>();
        for (String kind : List.of("SHELTER_PHOTO", "ID_PROOF")) {
            byte[] image = placeholder(kind.equals("SHELTER_PHOTO") ? "Demo shelter photo" : "Demo identity document");
            JsonNode upload = ok(call("POST", "/application/documents",
                    Map.of("contentType", "image/png", "size", image.length), who));
            people.upload(upload.get("uploadUrl").asText(), "image/png", image);
            documents.add(Map.of("documentId", upload.get("documentId").asText(), "kind", kind));
        }
        ok(call("POST", "/application", Map.of("shelter", shelter, "documents", documents, "version", 0), who));
    }

    private Map<String, String> helper(Map<String, String> ids, Map<String, String> asAdmin, String email, String name,
                                       String vehicle, int capacity, String area) {
        String userId = people.create(email, name, password());
        ids.put(email, userId);
        return registerVolunteer(asAdmin, userId, email, vehicle, capacity, area);
    }

    private Map<String, String> registerVolunteer(Map<String, String> asAdmin, String userId, String email,
                                                  String vehicle, int capacity, String area) {
        ok(call("POST", "/volunteers", Map.of("email", email, "contactNumber", "+91 00000 00041",
                "vehicleType", vehicle, "carryingCapacity", capacity, "serviceArea", area,
                "approvalStatus", "APPROVED"), asAdmin));
        return claims(userId, "VOLUNTEER");
    }

    private void donate(Map<String, String> asAdmin, String centre, String item, int quantity, String condition,
                        String donor, int daysAgo) {
        Map<String, Object> body = new HashMap<>(Map.of("centreId", centre, "itemType", item, "quantity", quantity,
                "condition", condition, "receivedAt", LocalDate.now(clock).minusDays(daysAgo).toString(),
                "notes", "Fictional demonstration record"));
        if (donor != null) {
            body.put("donorName", donor);
        }
        ok(call("POST", "/donations", body, asAdmin));
    }

    private String request(Map<String, String> who, String shelter, String item, int quantity, String urgency,
                           int days, String reason) {
        Map<String, Object> body = new HashMap<>(Map.of("shelterId", shelter,
                "items", List.of(Map.of("itemType", item, "requestedQuantity", quantity)), "urgency", urgency,
                "requiredBy", Instant.now(clock).plus(Duration.ofDays(days)).toString()));
        if (reason != null) {
            body.put("reason", reason);
        }
        return ok(call("POST", "/requests", body, who)).at("/items/0/requestId").asText();
    }

    private String order(Map<String, String> asAdmin, String centre, String request, int quantity) {
        return ok(call("POST", "/deliveries", Map.of("centreId", centre, "requestId", request, "quantity", quantity),
                asAdmin)).get("deliveryId").asText();
    }

    private long version(Map<String, String> asAdmin, String delivery) {
        return ok(call("GET", "/deliveries/" + delivery, null, asAdmin)).get("version").asLong();
    }

    private void claim(Map<String, String> volunteer, String delivery) {
        ok(call("POST", "/deliveries/" + delivery + "/claim", Map.of("version", versionAs(volunteer, delivery)), volunteer));
    }

    private void pickUp(Map<String, String> asAdmin, String delivery, int counted) {
        ok(call("POST", "/deliveries/" + delivery + "/confirm-pickup",
                Map.of("quantityCollected", counted, "version", version(asAdmin, delivery)), asAdmin));
    }

    private void arrive(Map<String, String> volunteer, String delivery) {
        ok(call("POST", "/deliveries/" + delivery + "/arrived", Map.of("version", versionAs(volunteer, delivery)), volunteer));
    }

    private long versionAs(Map<String, String> who, String delivery) {
        return ok(call("GET", "/deliveries/" + delivery, null, who)).get("version").asLong();
    }

    private String code(Map<String, String> volunteer, String delivery) {
        return ok(call("POST", "/deliveries/" + delivery + "/qr-token", null, volunteer)).get("verificationCode").asText();
    }

    private static Map<String, Object> centre(String name, String address, double latitude, double longitude,
                                              String coordinator, String phone) {
        return Map.of("name", name, "address", address, "latitude", latitude, "longitude", longitude,
                "coordinatorName", coordinator, "contactNumber", phone,
                "pickupHours", Map.of("open", "09:00", "close", "19:00"));
    }

    private static Map<String, Object> shelter(String name, String type, String address, String postalCode,
                                               double latitude, double longitude, String manager, String email,
                                               String phone, int capacity, int occupancy, Integer expected,
                                               Map<String, Integer> stock) {
        Map<String, Object> s = new HashMap<>();
        s.put("name", name);
        s.put("shelterType", type);
        s.put("organizationName", "WarmMesh demonstration");
        s.put("description", "Fictional shelter for the WarmMesh demonstration.");
        s.put("address", address);
        s.put("city", "Delhi");
        s.put("state", "Delhi");
        s.put("postalCode", postalCode);
        s.put("latitude", latitude);
        s.put("longitude", longitude);
        s.put("managerName", manager);
        s.put("managerEmail", email);
        s.put("contactNumber", phone);
        s.put("deliveryHours", Map.of("open", "08:00", "close", "20:00"));
        s.put("capacity", capacity);
        s.put("currentOccupancy", occupancy);
        if (expected != null) {
            s.put("expectedOccupancy", expected);
        }
        s.put("stock", stock.entrySet().stream()
                .map(e -> Map.of("itemType", e.getKey(), "usableQuantity", e.getValue())).toList());
        return s;
    }

    /** A plain picture that says what it stands for, instead of a real photo or document. */
    static byte[] placeholder(String text) {
        BufferedImage image = new BufferedImage(480, 320, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = image.createGraphics();
        g.setColor(new Color(0xF8F7F4));
        g.fillRect(0, 0, 480, 320);
        g.setColor(new Color(0x252B29));
        g.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 24));
        g.drawString(text, 40, 150);
        g.drawString("Fictional, for demonstration", 40, 190);
        g.dispose();
        try (var out = new ByteArrayOutputStream()) {
            ImageIO.write(image, "png", out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** A password nobody is told, for accounts that only make the scenario richer. */
    static String password() {
        return "Hx" + UUID.randomUUID().toString().replace("-", "") + "9a";
    }

    static Map<String, String> claims(String userId, String group) {
        return Map.of("sub", userId, "token_use", "access", "cognito:groups", "[" + group + "]");
    }

    private static JsonNode ok(JsonNode reply) {
        return reply;
    }

    /** Sends a request to the handler, as API Gateway would after checking the token. */
    private JsonNode call(String method, String path, Object body, Map<String, String> claims) {
        var context = APIGatewayV2HTTPEvent.RequestContext.builder()
                .withHttp(APIGatewayV2HTTPEvent.RequestContext.Http.builder().withMethod(method).build())
                .withAuthorizer(APIGatewayV2HTTPEvent.RequestContext.Authorizer.builder()
                        .withJwt(APIGatewayV2HTTPEvent.RequestContext.Authorizer.JWT.builder()
                                .withClaims(claims).build()).build());
        try {
            APIGatewayV2HTTPResponse response = api.handleRequest(APIGatewayV2HTTPEvent.builder()
                    .withRawPath(path)
                    .withQueryStringParameters(Map.of())
                    .withHeaders(method.equals("POST") ? Map.of("Idempotency-Key", UUID.randomUUID().toString()) : Map.of())
                    .withBody(body == null ? null : JSON.writeValueAsString(body))
                    .withRequestContext(context.build())
                    .build(), null);
            JsonNode reply = JSON.readTree(response.getBody());
            if (response.getStatusCode() >= 300) {
                throw new IllegalStateException(method + " " + path + " failed with " + response.getStatusCode()
                        + ": " + reply);
            }
            return reply;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /**
     * Resets and fills the demonstration on a deployed stack. Run by scripts/demo-data.ps1, which supplies
     * the function's settings and the three published passwords as environment variables.
     */
    public static void main(String[] args) {
        AppConfig config = withSignUp(AppConfig.fromEnvironment());
        DynamoDbClient db = DynamoDbClient.create();
        var cognito = software.amazon.awssdk.services.cognitoidentityprovider.CognitoIdentityProviderClient.create();
        AccountDirectory accounts = new com.warmmesh.service.aws.CognitoAccounts(config.userPoolId());
        var app = com.warmmesh.config.AppContext.create(db,
                new com.warmmesh.service.aws.S3Documents(config.documentsBucket()), accounts, config, Clock.systemUTC());
        DemoData demo = new DemoData(db, config, new ApiHandler(app), accounts,
                new CognitoPeople(cognito, config.userPoolId()), Clock.systemUTC());
        System.out.println("Deleted: " + demo.reset());
        Summary summary = demo.fill(AppConfig.require("DEMO_ADMIN_PASSWORD"), AppConfig.require("DEMO_SHELTER_PASSWORD"),
                AppConfig.require("DEMO_VOLUNTEER_PASSWORD"));
        System.out.println("Accounts: " + summary.userIds().keySet());
        summary.deliveries().forEach((id, what) -> System.out.println(id + ": " + what));
    }

    /** Replaces the demonstration's own Cognito accounts, and nobody else's. */
    private record CognitoPeople(
            software.amazon.awssdk.services.cognitoidentityprovider.CognitoIdentityProviderClient cognito,
            String pool) implements People {

        @Override
        public String create(String email, String name, String password) {
            if (!List.of(ADMIN, MANAGER, VOLUNTEER).contains(email) && !HELPERS.contains(email)) {
                throw new IllegalArgumentException("Not a demonstration account: " + email);
            }
            try {
                cognito.adminDeleteUser(r -> r.userPoolId(pool).username(email));
            } catch (software.amazon.awssdk.services.cognitoidentityprovider.model.UserNotFoundException e) {
                // First run.
            }
            var user = cognito.adminCreateUser(r -> r.userPoolId(pool).username(email)
                    .messageAction(software.amazon.awssdk.services.cognitoidentityprovider.model.MessageActionType.SUPPRESS)
                    .userAttributes(attribute("email", email), attribute("email_verified", "true"),
                            attribute("name", name))).user();
            cognito.adminSetUserPassword(r -> r.userPoolId(pool).username(email).password(password).permanent(true));
            return user.attributes().stream().filter(a -> a.name().equals("sub")).findFirst().orElseThrow().value();
        }

        private static software.amazon.awssdk.services.cognitoidentityprovider.model.AttributeType attribute(
                String name, String value) {
            return software.amazon.awssdk.services.cognitoidentityprovider.model.AttributeType.builder()
                    .name(name).value(value).build();
        }

        @Override
        public void upload(String url, String contentType, byte[] content) {
            try {
                var response = java.net.http.HttpClient.newHttpClient().send(java.net.http.HttpRequest.newBuilder(
                                java.net.URI.create(url)).header("Content-Type", contentType)
                        .PUT(java.net.http.HttpRequest.BodyPublishers.ofByteArray(content)).build(),
                        java.net.http.HttpResponse.BodyHandlers.discarding());
                if (response.statusCode() != 200) {
                    throw new IllegalStateException("Upload failed with " + response.statusCode());
                }
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(e);
            }
        }
    }
}
