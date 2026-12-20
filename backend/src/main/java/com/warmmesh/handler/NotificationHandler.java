package com.warmmesh.handler;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.DynamodbEvent;
import com.amazonaws.services.lambda.runtime.events.StreamsEventResponse;
import com.warmmesh.config.AppConfig;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.DeliveryRepository;
import com.warmmesh.repository.DeviceRepository;
import com.warmmesh.repository.DynamoGateway;
import com.warmmesh.repository.VolunteerRepository;
import com.warmmesh.service.NotificationService;
import com.warmmesh.service.aws.ExpoPush;
import com.warmmesh.util.Log;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;

import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/**
 * Lambda entry point for the stream of the audit table. It runs after the change was stored and apart
 * from the API, so that a failing push service can never undo or delay a step of a delivery.
 */
public final class NotificationHandler implements RequestHandler<DynamodbEvent, StreamsEventResponse> {

    private final Consumer<String> handle;

    /** Used by the Lambda runtime. */
    public NotificationHandler() {
        this(service()::handle);
    }

    public NotificationHandler(Consumer<String> handle) {
        this.handle = handle;
    }

    private static NotificationService service() {
        DynamoGateway gateway = new DynamoGateway(
                DynamoDbClient.builder().httpClientBuilder(UrlConnectionHttpClient.builder()).build());
        return new NotificationService(
                new AuditRepository(gateway, AppConfig.require("AUDIT_EVENTS_TABLE")),
                new DeliveryRepository(gateway, AppConfig.require("DELIVERIES_TABLE")),
                new VolunteerRepository(gateway, AppConfig.require("VOLUNTEERS_TABLE")),
                new DeviceRepository(gateway, AppConfig.require("DEVICES_TABLE")),
                new ExpoPush(), Clock.systemUTC());
    }

    /** Stops at the first failure, from where the stream then tries again. */
    @Override
    public StreamsEventResponse handleRequest(DynamodbEvent event, Context context) {
        for (DynamodbEvent.DynamodbStreamRecord record : event.getRecords()) {
            String eventId = record.getDynamodb().getKeys().get("eventId").getS();
            try {
                handle.accept(eventId);
            } catch (RuntimeException e) {
                Log.error("Notification failed", Map.of("eventId", eventId), e);
                return new StreamsEventResponse(List.of(
                        new StreamsEventResponse.BatchItemFailure(record.getDynamodb().getSequenceNumber())));
            }
        }
        return new StreamsEventResponse(List.of());
    }
}
