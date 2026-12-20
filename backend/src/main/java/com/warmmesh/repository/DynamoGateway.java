package com.warmmesh.repository;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.warmmesh.dto.Page;
import com.warmmesh.exception.ApiException;
import com.warmmesh.util.Json;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.CancellationReason;
import software.amazon.awssdk.services.dynamodb.model.DynamoDbException;
import software.amazon.awssdk.services.dynamodb.model.KeysAndAttributes;
import software.amazon.awssdk.services.dynamodb.model.QueryRequest;
import software.amazon.awssdk.services.dynamodb.model.QueryResponse;
import software.amazon.awssdk.services.dynamodb.model.Select;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;
import software.amazon.awssdk.services.dynamodb.model.TransactionCanceledException;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

/** The DynamoDB operations the repositories share: reads, cursor pagination, and transactions. */
public final class DynamoGateway {

    private static final int BATCH_GET_LIMIT = 100;
    private static final int MAX_ATTEMPTS = 10;
    private static final int MAX_QUERIES_PER_PAGE = 20;
    private static final Set<String> TRANSIENT_REASONS =
            Set.of("TransactionConflict", "ThrottlingError", "ProvisionedThroughputExceeded");

    private final DynamoDbClient client;

    public DynamoGateway(DynamoDbClient client) {
        this.client = client;
    }

    /** Strongly consistent read; null when the item does not exist. */
    Map<String, AttributeValue> get(String table, Map<String, AttributeValue> key) {
        Map<String, AttributeValue> item =
                client.getItem(r -> r.tableName(table).key(key).consistentRead(true)).item();
        return item == null || item.isEmpty() ? null : item;
    }

    /** Strongly consistent batch read. Missing items are left out and order is not preserved. */
    List<Map<String, AttributeValue>> getAll(String table, List<Map<String, AttributeValue>> keys) {
        List<Map<String, AttributeValue>> found = new ArrayList<>();
        for (int start = 0; start < keys.size(); start += BATCH_GET_LIMIT) {
            List<Map<String, AttributeValue>> pending =
                    keys.subList(start, Math.min(keys.size(), start + BATCH_GET_LIMIT));
            for (int attempt = 0; !pending.isEmpty(); attempt++) {
                if (attempt == MAX_ATTEMPTS) {
                    throw new IllegalStateException("DynamoDB kept returning unprocessed keys for " + table);
                }
                if (attempt > 0) {
                    backOff(attempt);
                }
                var request = Map.of(table,
                        KeysAndAttributes.builder().keys(pending).consistentRead(true).build());
                var response = client.batchGetItem(r -> r.requestItems(request));
                found.addAll(response.responses().getOrDefault(table, List.of()));
                KeysAndAttributes unprocessed = response.unprocessedKeys().get(table);
                pending = unprocessed == null ? List.of() : unprocessed.keys();
            }
        }
        return found;
    }

    /**
     * Returns up to {@code limit} matching items. DynamoDB filters after it reads, so this keeps
     * querying until the page is full. A very sparse filter can still give a short page with a
     * cursor, which callers must follow.
     */
    Page<Map<String, AttributeValue>> query(QuerySpec spec, int limit, String cursor) {
        List<Map<String, AttributeValue>> items = new ArrayList<>();
        Map<String, AttributeValue> startKey = cursor == null ? null : decodeCursor(cursor, spec);
        int queries = 0;
        do {
            QueryRequest.Builder request = QueryRequest.builder()
                    .tableName(spec.table)
                    .indexName(spec.index)
                    .keyConditionExpression(String.join(" AND ", spec.keyConditions))
                    .expressionAttributeNames(spec.names)
                    .expressionAttributeValues(spec.values)
                    .scanIndexForward(spec.ascending)
                    .exclusiveStartKey(startKey)
                    .limit(limit - items.size());
            if (!spec.filters.isEmpty()) {
                request.filterExpression(String.join(" AND ", spec.filters));
            }
            QueryResponse response = runQuery(request.build(), cursor != null && queries == 0);
            items.addAll(response.items());
            startKey = response.lastEvaluatedKey().isEmpty() ? null : response.lastEvaluatedKey();
            queries++;
        } while (startKey != null && items.size() < limit && queries < MAX_QUERIES_PER_PAGE);
        return new Page<>(items, startKey == null ? null : encodeCursor(startKey));
    }

    /** Every match, however many pages that takes. */
    List<Map<String, AttributeValue>> queryAll(QuerySpec spec, int pageSize) {
        List<Map<String, AttributeValue>> items = new ArrayList<>();
        String cursor = null;
        do {
            Page<Map<String, AttributeValue>> page = query(spec, pageSize, cursor);
            items.addAll(page.items());
            cursor = page.nextCursor();
        } while (cursor != null);
        return items;
    }

    /** Counts every match without returning the items. */
    long count(QuerySpec spec) {
        return client.queryPaginator(QueryRequest.builder()
                        .tableName(spec.table)
                        .indexName(spec.index)
                        .keyConditionExpression(String.join(" AND ", spec.keyConditions))
                        .expressionAttributeNames(spec.names)
                        .expressionAttributeValues(spec.values)
                        .select(Select.COUNT).build())
                .stream().mapToLong(QueryResponse::count).sum();
    }

    private QueryResponse runQuery(QueryRequest request, boolean startsFromClientCursor) {
        try {
            return client.query(request);
        } catch (DynamoDbException e) {
            if (startsFromClientCursor && e.awsErrorDetails() != null
                    && "ValidationException".equals(e.awsErrorDetails().errorCode())) {
                throw invalidCursor();
            }
            throw e;
        }
    }

    /**
     * Runs a transaction, retrying only contention. A failed condition is rethrown for the caller
     * to interpret, since only the caller knows what each condition means.
     */
    public void transact(List<TransactWriteItem> items) {
        for (int attempt = 1; ; attempt++) {
            try {
                client.transactWriteItems(r -> r.transactItems(items));
                return;
            } catch (TransactionCanceledException e) {
                List<String> codes = e.cancellationReasons().stream()
                        .map(CancellationReason::code).filter(c -> c != null && !"None".equals(c)).toList();
                if (codes.isEmpty() || !TRANSIENT_REASONS.containsAll(codes)) {
                    throw e;
                }
                if (attempt == MAX_ATTEMPTS) {
                    throw ApiException.conflict("CONCURRENT_UPDATE",
                            "This record is being updated by someone else. Please try again.");
                }
                backOff(attempt);
            }
        }
    }

    /** Whether the condition on the item at {@code index} in the transaction failed. */
    public static boolean conditionFailed(TransactionCanceledException e, int index) {
        return e.cancellationReasons().size() > index
                && "ConditionalCheckFailed".equals(e.cancellationReasons().get(index).code());
    }

    /** Waits a random time that grows with the number of attempts. */
    public static void backOff(int attempt) {
        long ceiling = Math.min(800, 20L << attempt);
        try {
            Thread.sleep(ThreadLocalRandom.current().nextLong(ceiling / 2, ceiling + 1));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting to retry DynamoDB", e);
        }
    }

    private static String encodeCursor(Map<String, AttributeValue> key) {
        Map<String, String> plain = new LinkedHashMap<>();
        key.forEach((name, value) -> plain.put(name, value.s()));
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(Json.write(plain).getBytes(StandardCharsets.UTF_8));
    }

    private static Map<String, AttributeValue> decodeCursor(String cursor, QuerySpec spec) {
        Map<String, String> plain;
        try {
            plain = Json.readStringMap(new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8));
        } catch (IllegalArgumentException | JsonProcessingException e) {
            throw invalidCursor();
        }
        // A cursor is only valid for the partition it was issued for, which carries the tenant.
        if (plain == null || plain.containsValue(null)
                || !spec.partitionValue.equals(plain.get(spec.partitionName))) {
            throw invalidCursor();
        }
        Map<String, AttributeValue> key = new LinkedHashMap<>();
        plain.forEach((name, value) -> key.put(name, AttributeValue.fromS(value)));
        return key;
    }

    private static ApiException invalidCursor() {
        return ApiException.badRequest("INVALID_CURSOR", "The cursor does not match this query.");
    }
}
