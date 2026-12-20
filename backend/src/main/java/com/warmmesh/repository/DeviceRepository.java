package com.warmmesh.repository;

import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;
import software.amazon.awssdk.services.dynamodb.model.TransactionCanceledException;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Where notifications go. A token belongs to whoever registered it last, because a phone can change
 * hands. The same table remembers which events were sent. DynamoDB removes both after a while.
 */
public final class DeviceRepository {

    private static final String BY_USER = "userId-updatedAt-index";
    private static final String DEVICE = "device#";
    private static final String EVENT = "event#";
    /** The app registers again whenever it starts, so only abandoned installations expire. */
    private static final Duration KEEP_DEVICE = Duration.ofDays(90);
    /** Longer than a stream can repeat an event. */
    private static final Duration KEEP_EVENT = Duration.ofDays(3);

    private final DynamoGateway gateway;
    private final String table;

    public DeviceRepository(DynamoGateway gateway, String table) {
        this.gateway = gateway;
        this.table = table;
    }

    public void save(String token, String userId, Instant now) {
        Map<String, AttributeValue> item = Attributes.item("id", DEVICE + token, "userId", userId,
                "updatedAt", now.toString(), "expiresAt", now.plus(KEEP_DEVICE).getEpochSecond());
        gateway.transact(List.of(TransactWriteItem.builder().put(p -> p.tableName(table).item(item)).build()));
    }

    /** Leaves the token alone if it belongs to somebody else by now. */
    public void remove(String token, String userId) {
        attempt(TransactWriteItem.builder().delete(d -> d.tableName(table).key(key(DEVICE + token))
                .conditionExpression("userId = :user")
                .expressionAttributeValues(Attributes.item(":user", userId))).build());
    }

    /** For a token that the push service no longer knows. */
    public void forget(String token) {
        delete(DEVICE + token);
    }

    public List<String> tokens(String userId) {
        return gateway.queryAll(new QuerySpec(table, BY_USER, "userId", userId), 100).stream()
                .map(item -> Attributes.string(item, "id").substring(DEVICE.length())).toList();
    }

    /** False when the event was handled before. */
    public boolean markSent(String eventId, Instant now) {
        Map<String, AttributeValue> item = Attributes.item("id", EVENT + eventId,
                "expiresAt", now.plus(KEEP_EVENT).getEpochSecond());
        return attempt(TransactWriteItem.builder().put(p -> p.tableName(table).item(item)
                .conditionExpression("attribute_not_exists(id)")).build());
    }

    /** Lets the event be tried again after a failure. */
    public void unmarkSent(String eventId) {
        delete(EVENT + eventId);
    }

    private void delete(String id) {
        gateway.transact(List.of(
                TransactWriteItem.builder().delete(d -> d.tableName(table).key(key(id))).build()));
    }

    private boolean attempt(TransactWriteItem write) {
        try {
            gateway.transact(List.of(write));
            return true;
        } catch (TransactionCanceledException e) {
            if (DynamoGateway.conditionFailed(e, 0)) {
                return false;
            }
            throw e;
        }
    }

    private static Map<String, AttributeValue> key(String id) {
        return Attributes.item("id", id);
    }
}
