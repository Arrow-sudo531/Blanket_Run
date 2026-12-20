package com.warmmesh.handler;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.warmmesh.config.AppConfig;
import com.warmmesh.config.AppContext;
import com.warmmesh.dto.ErrorResponse;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.UserProfile;
import com.warmmesh.security.Authenticator;
import com.warmmesh.service.aws.CognitoAccounts;
import com.warmmesh.service.aws.S3Documents;
import com.warmmesh.util.Json;
import com.warmmesh.util.Log;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Base64;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Lambda entry point: routing, authentication, error mapping and request logging for every endpoint. */
public final class ApiHandler implements RequestHandler<APIGatewayV2HTTPEvent, APIGatewayV2HTTPResponse> {

    private final List<Route> routes;
    private final Authenticator authenticator;

    /** Used by the Lambda runtime. Credentials and region come from the execution role. */
    public ApiHandler() {
        this(AppConfig.fromEnvironment());
    }

    private ApiHandler(AppConfig config) {
        this(AppContext.create(
                DynamoDbClient.builder().httpClientBuilder(UrlConnectionHttpClient.builder()).build(),
                new S3Documents(config.documentsBucket()),
                new CognitoAccounts(config.userPoolId()),
                config,
                Clock.systemUTC()));
    }

    public ApiHandler(AppContext app) {
        this.routes = Routes.all(app);
        this.authenticator = new Authenticator(app.users());
    }

    @Override
    public APIGatewayV2HTTPResponse handleRequest(APIGatewayV2HTTPEvent event, Context context) {
        long started = System.nanoTime();
        Map<String, Object> log = new LinkedHashMap<>();
        String requestId = context == null ? "local" : context.getAwsRequestId();
        log.put("requestId", requestId);

        Response response;
        try {
            response = dispatch(event, log);
        } catch (ApiException e) {
            log.put("errorCode", e.code());
            response = error(e.status(), e.code(), e.getMessage(), e.fields(), requestId);
        } catch (RuntimeException e) {
            Log.error("Unhandled error", log, e);
            response = error(500, "INTERNAL_ERROR", "Something went wrong on our side. Please try again.",
                    Map.of(), requestId);
        }

        log.put("status", response.status());
        log.put("durationMs", (System.nanoTime() - started) / 1_000_000);
        Log.info("request", log);
        return toGateway(response);
    }

    private Response dispatch(APIGatewayV2HTTPEvent event, Map<String, Object> log) {
        String method = event.getRequestContext().getHttp().getMethod();
        for (Route route : routes) {
            Map<String, String> parameters = route.match(method, event.getRawPath());
            if (parameters == null) {
                continue;
            }
            log.put("route", method + " " + route.path());
            String subject = null;
            UserProfile user = null;
            if (route.allowed() != null) {
                subject = authenticator.subject(event);
                log.put("userId", subject);
            }
            if (route.needsRole()) {
                user = authenticator.authenticate(event);
                authenticator.authorize(user, route.allowed());
            }
            return route.action().apply(new Request(subject, user, parameters,
                    orEmpty(event.getQueryStringParameters()), lowerCaseKeys(event.getHeaders()), body(event),
                    (String) log.get("requestId")));
        }
        throw ApiException.notFound("There is no such endpoint.");
    }

    private static String body(APIGatewayV2HTTPEvent event) {
        return event.getIsBase64Encoded() && event.getBody() != null
                ? new String(Base64.getDecoder().decode(event.getBody()), StandardCharsets.UTF_8)
                : event.getBody();
    }

    private static Response error(int status, String code, String message, Map<String, String> fields, String id) {
        return new Response(status, new ErrorResponse(new ErrorResponse.Detail(code, message, fields, id)), Map.of());
    }

    private static APIGatewayV2HTTPResponse toGateway(Response response) {
        Map<String, String> headers = new HashMap<>(response.headers());
        headers.put("Content-Type", "application/json; charset=utf-8");
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        return APIGatewayV2HTTPResponse.builder()
                .withStatusCode(response.status())
                .withHeaders(headers)
                .withBody(Json.write(response.body()))
                .build();
    }

    private static Map<String, String> orEmpty(Map<String, String> map) {
        return map == null ? Map.of() : map;
    }

    private static Map<String, String> lowerCaseKeys(Map<String, String> headers) {
        Map<String, String> lower = new HashMap<>();
        orEmpty(headers).forEach((name, value) -> lower.put(name.toLowerCase(Locale.ROOT), value));
        return lower;
    }
}
