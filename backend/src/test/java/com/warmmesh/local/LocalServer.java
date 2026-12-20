package com.warmmesh.local;

import com.amazonaws.services.dynamodbv2.local.main.ServerRunner;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import com.warmmesh.config.AppConfig;
import com.warmmesh.config.AppContext;
import com.warmmesh.handler.ApiHandler;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.stream.Stream;

/**
 * DEVELOPMENT ONLY. Puts the real Lambda handler behind a loopback HTTP server, with DynamoDB Local
 * for storage and {@link LocalAuth} in place of the API Gateway authorizer.
 *
 * <p>Pass {@code --seed} to add demonstration records, {@code --demo} to fill the public demonstration as
 * scripts/demo-data.ps1 does on AWS (its accounts use the password {@code Demo-Local-2026}), and {@code --data=<folder>} to keep records
 * somewhere else than in .local-db, for example to try something without touching them. Settings: PORT (3001), WEB_ORIGIN, and
 * DYNAMODB_ENDPOINT to use a DynamoDB Local that is already running, such as the Docker one.
 */
public final class LocalServer {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final int EMBEDDED_DYNAMODB_PORT = 8000;
    private static final String DATA_OPTION = "--data=";
    private static final String DOCUMENTS_PATH = "/local-documents/";

    private final ApiHandler handler;
    private final LocalAuth auth;
    private final LocalDocuments documents;
    private final String webOrigin;

    private LocalServer(ApiHandler handler, LocalAuth auth, LocalDocuments documents, String webOrigin) {
        this.handler = handler;
        this.auth = auth;
        this.documents = documents;
        this.webOrigin = webOrigin;
    }

    public static void main(String[] args) throws Exception {
        Path data = Files.createDirectories(Stream.of(args).filter(a -> a.startsWith(DATA_OPTION)).findFirst()
                .map(a -> Path.of(a.substring(DATA_OPTION.length())))
                .orElse(TemplateTables.BACKEND.resolve(".local-db")));
        URI endpoint = dynamoEndpoint(data);
        DynamoDbClient client = DynamoDbClient.builder()
                .endpointOverride(endpoint)
                .region(Region.US_EAST_1)
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("local", "local")))
                .httpClientBuilder(UrlConnectionHttpClient.builder())
                .build();
        List<SeedData> seeds = SeedData.loadAll();
        // Shelters that sign up locally are reviewed by the administrator of the first seed file.
        AppConfig config = TemplateTables.create(client, "warmmesh-local", seeds.getFirst().organizationId());
        LocalAuth auth = new LocalAuth(seeds, data.resolve("accounts.json"));
        for (SeedData seed : seeds) {
            seed.writeUsers(client, config);
            if (List.of(args).contains("--seed")) {
                seed.writeDemoRecords(client, config, auth);
            }
        }

        int port = Integer.parseInt(env("PORT", "3001"));
        LocalDocuments documents =
                new LocalDocuments(data.resolve("documents"), "http://localhost:" + port + DOCUMENTS_PATH);
        if (List.of(args).contains("--demo")) {
            AppConfig demoConfig = DemoData.withSignUp(config);
            DemoData demo = new DemoData(client, demoConfig, new ApiHandler(AppContext.create(client, documents, auth,
                    demoConfig, Clock.systemUTC())), auth, new DemoData.People() {
                @Override
                public String create(String email, String name, String password) {
                    String existing = auth.findByEmail(email) == null ? null : auth.findByEmail(email).userId();
                    return existing != null ? existing : auth.signUp(name, email, password);
                }

                @Override
                public void upload(String url, String contentType, byte[] content) {
                    if (!documents.receive(url, contentType, content)) {
                        throw new IllegalStateException("Upload refused");
                    }
                }
            }, Clock.systemUTC());
            demo.reset();
            demo.fill("Demo-Local-2026", "Demo-Local-2026", "Demo-Local-2026");
        }
        LocalServer server = new LocalServer(
                new ApiHandler(AppContext.create(client, documents, auth, config, Clock.systemUTC())),
                auth, documents, env("WEB_ORIGIN", "http://localhost:5173"));
        HttpServer http = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), port), 0);
        http.setExecutor(Executors.newFixedThreadPool(8));
        http.createContext("/", server::serve);
        http.start();
        System.out.println("WarmMesh local API on http://localhost:" + port + " (DynamoDB Local at " + endpoint
                + "). Development sign-in is enabled; see src/test/resources/local.");
        Thread.currentThread().join();
    }

    private static URI dynamoEndpoint(Path data) throws Exception {
        String external = System.getenv("DYNAMODB_ENDPOINT");
        if (external != null && !external.isBlank()) {
            URI uri = URI.create(external);
            if (!Set.of("localhost", "127.0.0.1").contains(String.valueOf(uri.getHost()))) {
                throw new IllegalArgumentException("DYNAMODB_ENDPOINT must be on localhost for local development.");
            }
            return uri;
        }
        ServerRunner.createServerFromCommandLineArgs(new String[] {
                "-port", String.valueOf(EMBEDDED_DYNAMODB_PORT), "-sharedDb", "-disableTelemetry",
                "-dbPath", data.toString()}).start();
        return URI.create("http://localhost:" + EMBEDDED_DYNAMODB_PORT);
    }

    private void serve(HttpExchange exchange) throws IOException {
        try (exchange) {
            Headers out = exchange.getResponseHeaders();
            out.set("Access-Control-Allow-Origin", webOrigin);
            out.set("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, OPTIONS");
            out.set("Access-Control-Allow-Headers", "authorization, content-type, idempotency-key");
            out.set("Vary", "Origin");
            String method = exchange.getRequestMethod();
            if ("OPTIONS".equals(method)) {
                exchange.sendResponseHeaders(204, -1);
            } else if ("POST".equals(method) && "/local-auth/login".equals(exchange.getRequestURI().getPath())) {
                signIn(exchange);
            } else if ("POST".equals(method) && "/local-auth/signup".equals(exchange.getRequestURI().getPath())) {
                signUp(exchange);
            } else if (exchange.getRequestURI().getPath().startsWith(DOCUMENTS_PATH)) {
                document(exchange);
            } else {
                APIGatewayV2HTTPResponse response = handler.handleRequest(toEvent(exchange), null);
                response.getHeaders().forEach(out::set);
                send(exchange, response.getStatusCode(), response.getBody());
            }
        }
    }

    private void signIn(HttpExchange exchange) throws IOException {
        JsonNode body = JSON.readTree(exchange.getRequestBody());
        String token = auth.signIn(body.path("email").asText(), body.path("password").asText());
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        send(exchange, token == null ? 401 : 200,
                JSON.writeValueAsString(token == null ? Map.of() : Map.of("accessToken", token)));
    }

    private void signUp(HttpExchange exchange) throws IOException {
        JsonNode body = JSON.readTree(exchange.getRequestBody());
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        try {
            auth.signUp(body.path("name").asText(), body.path("email").asText(), body.path("password").asText());
            send(exchange, 200, "{}");
        } catch (IllegalArgumentException e) {
            send(exchange, 400, JSON.writeValueAsString(Map.of("message", e.getMessage())));
        }
    }

    /** What S3 does with a presigned address. */
    private void document(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if ("PUT".equals(exchange.getRequestMethod())) {
            boolean stored = documents.receive(path, exchange.getRequestHeaders().getFirst("Content-Type"),
                    exchange.getRequestBody().readAllBytes());
            exchange.sendResponseHeaders(stored ? 200 : 403, -1);
            return;
        }
        LocalDocuments.Served file = documents.serve(path);
        if (file == null) {
            exchange.sendResponseHeaders(403, -1);
            return;
        }
        exchange.getResponseHeaders().set("Content-Type", file.contentType());
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        exchange.sendResponseHeaders(200, file.content().length);
        exchange.getResponseBody().write(file.content());
    }

    /** Builds the event API Gateway would send, including the claims its authorizer would add. */
    private APIGatewayV2HTTPEvent toEvent(HttpExchange exchange) throws IOException {
        Map<String, String> headers = new HashMap<>();
        exchange.getRequestHeaders().forEach((name, values) -> headers.put(name, String.join(",", values)));
        Map<String, String> query = new HashMap<>();
        String rawQuery = exchange.getRequestURI().getRawQuery();
        if (rawQuery != null) {
            for (String pair : rawQuery.split("&")) {
                String[] parts = pair.split("=", 2);
                query.put(decode(parts[0]), parts.length > 1 ? decode(parts[1]) : "");
            }
        }
        var context = APIGatewayV2HTTPEvent.RequestContext.builder()
                .withHttp(APIGatewayV2HTTPEvent.RequestContext.Http.builder()
                        .withMethod(exchange.getRequestMethod()).build());
        Map<String, String> claims = auth.claims(exchange.getRequestHeaders().getFirst("Authorization"));
        if (claims != null) {
            context.withAuthorizer(APIGatewayV2HTTPEvent.RequestContext.Authorizer.builder()
                    .withJwt(APIGatewayV2HTTPEvent.RequestContext.Authorizer.JWT.builder()
                            .withClaims(claims).build()).build());
        }
        return APIGatewayV2HTTPEvent.builder()
                .withRawPath(exchange.getRequestURI().getPath())
                .withHeaders(headers)
                .withQueryStringParameters(query)
                .withBody(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8))
                .withRequestContext(context.build())
                .build();
    }

    private static void send(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, bytes.length);
        exchange.getResponseBody().write(bytes);
    }

    private static String decode(String value) {
        return URLDecoder.decode(value, StandardCharsets.UTF_8);
    }

    private static String env(String name, String fallback) {
        String value = System.getenv(name);
        return value == null || value.isBlank() ? fallback : value;
    }
}
