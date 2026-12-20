package com.warmmesh.repository;

import com.warmmesh.model.VerificationToken;
import com.warmmesh.model.VerificationToken.Status;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/** One record per delivery: its current code. Nothing here ever sees the secret part of a code. */
public final class VerificationTokenRepository {

    /** DynamoDB then removes the record. Whether a code has expired never depends on that. */
    private static final Duration KEEP = Duration.ofDays(30);

    private final DynamoGateway gateway;
    private final String table;

    public VerificationTokenRepository(DynamoGateway gateway, String table) {
        this.gateway = gateway;
        this.table = table;
    }

    /** Null when no code was ever made, or when it was cleaned up. */
    public VerificationToken find(String deliveryId) {
        var item = gateway.get(table, key(deliveryId));
        return item == null ? null : fromItem(item);
    }

    /** Replaces the previous code. Fails if that one was used, because the delivery is then complete. */
    public void replace(VerificationToken t) {
        Map<String, AttributeValue> item = Attributes.item(
                "deliveryId", t.deliveryId(),
                "generationId", t.generationId(),
                "tokenHash", t.tokenHash(),
                "shelterId", t.shelterId(),
                "volunteerId", t.volunteerId(),
                "deliveryVersion", t.deliveryVersion(),
                "status", t.status(),
                "createdAt", t.createdAt(),
                "expiresAt", t.expiresAt(),
                "retentionExpiry", Instant.parse(t.expiresAt()).plus(KEEP).getEpochSecond());
        gateway.transact(List.of(TransactWriteItem.builder().put(p -> p.tableName(table).item(item)
                .conditionExpression("attribute_not_exists(deliveryId) OR #status <> :used")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(Attributes.item(":used", Status.USED))).build()));
    }

    /** Uses up the code. Fails the transaction if it was used, replaced or revoked, or has expired. */
    public TransactWriteItem use(VerificationToken t, String usedBy, String now) {
        return TransactWriteItem.builder().update(u -> u.tableName(table).key(key(t.deliveryId()))
                .updateExpression("SET #status = :used, usedAt = :now, usedBy = :by")
                .conditionExpression("#status = :active AND generationId = :generation AND tokenHash = :hash "
                        + "AND deliveryVersion = :version AND expiresAt > :now")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(Attributes.item(":used", Status.USED, ":active", Status.ACTIVE,
                        ":now", now, ":by", usedBy, ":generation", t.generationId(), ":hash", t.tokenHash(),
                        ":version", t.deliveryVersion()))).build();
    }

    /** Fails the transaction if the code was used or replaced in the meantime. */
    public TransactWriteItem revoke(VerificationToken t) {
        return TransactWriteItem.builder().update(u -> u.tableName(table).key(key(t.deliveryId()))
                .updateExpression("SET #status = :revoked")
                .conditionExpression("#status = :active AND generationId = :generation")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(Attributes.item(":revoked", Status.REVOKED, ":active", Status.ACTIVE,
                        ":generation", t.generationId()))).build();
    }

    private static Map<String, AttributeValue> key(String deliveryId) {
        return Attributes.item("deliveryId", deliveryId);
    }

    private static VerificationToken fromItem(Map<String, AttributeValue> item) {
        return new VerificationToken(
                Attributes.string(item, "deliveryId"),
                Attributes.string(item, "generationId"),
                Attributes.string(item, "tokenHash"),
                Attributes.string(item, "shelterId"),
                Attributes.string(item, "volunteerId"),
                Attributes.number(item, "deliveryVersion"),
                Status.valueOf(Attributes.string(item, "status")),
                Attributes.string(item, "createdAt"),
                Attributes.string(item, "expiresAt"),
                Attributes.string(item, "usedAt"),
                Attributes.string(item, "usedBy"));
    }
}
