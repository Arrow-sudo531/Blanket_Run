package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.RequestStatus;
import com.warmmesh.model.ShelterRequest;
import com.warmmesh.model.UrgencyLevel;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** There is deliberately no delete: cancelled requests keep their history. */
public final class ShelterRequestRepository {

    private static final String BY_ORGANIZATION = "organizationId-createdAt-index";
    private static final String BY_STATUS = "organizationStatus-createdAt-index";
    private static final String BY_SHELTER = "shelterId-createdAt-index";

    /** Null fields mean "any"; bounds are inclusive creation times in the stored format. */
    public record Filter(String shelterId, RequestStatus status, ItemType itemType, UrgencyLevel urgency,
                         String from, String to) {

        boolean matches(ShelterRequest r) {
            return (status == null || r.status() == status)
                    && (itemType == null || r.itemType() == itemType)
                    && (urgency == null || r.urgency() == urgency);
        }
    }

    private final DynamoGateway gateway;
    private final String table;
    private final RecordTable<ShelterRequest> requests;

    public ShelterRequestRepository(DynamoGateway gateway, String table) {
        this.gateway = gateway;
        this.table = table;
        this.requests = new RecordTable<>(gateway, table, "requestId", Set.of("requiredBy", "notes"),
                ShelterRequestRepository::toItem, ShelterRequestRepository::fromItem);
    }

    /** Null when the request does not exist or belongs to another organization. */
    public ShelterRequest find(String organizationId, String requestId) {
        ShelterRequest request = requests.find(requestId);
        return request != null && request.organizationId().equals(organizationId) ? request : null;
    }

    /** In the order of the given IDs, all of which must exist. */
    public List<ShelterRequest> findAll(List<String> requestIds) {
        Map<String, ShelterRequest> found = requests.findAll(requestIds);
        return requestIds.stream().map(found::get).toList();
    }

    /**
     * Newest first. The filters are checked against the current records rather than the index, so a
     * page may hold fewer than {@code limit} requests while more remain.
     */
    public Page<ShelterRequest> page(String organizationId, Filter filter, int limit, String cursor) {
        QuerySpec spec = filter.shelterId() != null ? byShelter(filter.shelterId())
                : filter.status() != null ? byStatus(organizationId, filter.status())
                : new QuerySpec(table, BY_ORGANIZATION, "organizationId", organizationId);
        Page<ShelterRequest> page =
                requests.page(spec.between("createdAt", filter.from(), filter.to()), limit, cursor);
        return new Page<>(page.items().stream()
                .filter(r -> r.organizationId().equals(organizationId) && filter.matches(r)).toList(),
                page.nextCursor());
    }

    /** Every active request of the organization. */
    public List<ShelterRequest> active(String organizationId) {
        // Keyed by ID: a request whose status is changing can briefly appear under two statuses.
        Map<String, ShelterRequest> active = new LinkedHashMap<>();
        Arrays.stream(RequestStatus.values()).filter(RequestStatus::isActive)
                .flatMap(status -> requests.all(byStatus(organizationId, status)).stream())
                .filter(r -> r.status().isActive())
                .forEach(r -> active.put(r.requestId(), r));
        return List.copyOf(active.values());
    }

    /** Every request the shelter has ever made. */
    public List<ShelterRequest> ofShelter(String shelterId) {
        return requests.all(byShelter(shelterId));
    }

    public long count(String organizationId, RequestStatus status) {
        return gateway.count(byStatus(organizationId, status));
    }

    /** @param requestFingerprint the same for every request of one submission */
    public TransactWriteItem create(ShelterRequest request, String requestFingerprint) {
        return requests.create(request, requestFingerprint);
    }

    public String requestFingerprint(String requestId) {
        return requests.requestFingerprint(requestId);
    }

    public TransactWriteItem update(ShelterRequest request, long expectedVersion) {
        return requests.update(request, expectedVersion);
    }

    private QuerySpec byShelter(String shelterId) {
        return new QuerySpec(table, BY_SHELTER, "shelterId", shelterId);
    }

    private QuerySpec byStatus(String organizationId, RequestStatus status) {
        return new QuerySpec(table, BY_STATUS, "organizationStatus", organizationStatus(organizationId, status));
    }

    /** Partitions the status index by organization too, so that tenants stay apart in it. */
    private static String organizationStatus(String organizationId, RequestStatus status) {
        return organizationId + "#" + status;
    }

    private static Map<String, AttributeValue> toItem(ShelterRequest r) {
        return Attributes.item(
                "requestId", r.requestId(),
                "requestBatchId", r.requestBatchId(),
                "organizationId", r.organizationId(),
                "organizationStatus", organizationStatus(r.organizationId(), r.status()),
                "shelterId", r.shelterId(),
                "itemType", r.itemType(),
                "requestedQuantity", r.requestedQuantity(),
                "openQuantity", r.openQuantity(),
                "committedQuantity", r.committedQuantity(),
                "fulfilledQuantity", r.fulfilledQuantity(),
                "urgency", r.urgency(),
                "requiredBy", r.requiredBy(),
                "reason", r.reason(),
                "notes", r.notes(),
                "status", r.status(),
                "createdBy", r.createdBy(),
                "createdByName", r.createdByName(),
                "updatedBy", r.updatedBy(),
                "updatedByName", r.updatedByName(),
                "createdAt", r.createdAt(),
                "updatedAt", r.updatedAt(),
                "version", r.version());
    }

    private static ShelterRequest fromItem(Map<String, AttributeValue> item) {
        return new ShelterRequest(
                Attributes.string(item, "requestId"),
                Attributes.string(item, "requestBatchId"),
                Attributes.string(item, "organizationId"),
                Attributes.string(item, "shelterId"),
                ItemType.valueOf(Attributes.string(item, "itemType")),
                Attributes.number(item, "requestedQuantity"),
                Attributes.number(item, "openQuantity"),
                Attributes.number(item, "committedQuantity"),
                Attributes.number(item, "fulfilledQuantity"),
                UrgencyLevel.valueOf(Attributes.string(item, "urgency")),
                Attributes.string(item, "requiredBy"),
                Attributes.string(item, "reason"),
                Attributes.string(item, "notes"),
                RequestStatus.valueOf(Attributes.string(item, "status")),
                Attributes.string(item, "createdBy"),
                Attributes.string(item, "createdByName"),
                Attributes.string(item, "updatedBy"),
                Attributes.string(item, "updatedByName"),
                Attributes.string(item, "createdAt"),
                Attributes.string(item, "updatedAt"),
                Attributes.number(item, "version"));
    }
}
