package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import com.warmmesh.model.PickupHours;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.ShelterStatus;
import com.warmmesh.model.ShelterType;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;

public final class ShelterRepository {

    private static final String BY_ORGANIZATION = "organizationId-createdAt-index";

    private final String table;
    private final RecordTable<Shelter> shelters;

    public ShelterRepository(DynamoGateway gateway, String table) {
        this.table = table;
        this.shelters = new RecordTable<>(gateway, table, "shelterId",
                Set.of("organizationName", "description", "expectedOccupancy"),
                ShelterRepository::toItem, ShelterRepository::fromItem);
    }

    /** Null when the shelter does not exist or belongs to another organization. */
    public Shelter find(String organizationId, String shelterId) {
        Shelter shelter = shelters.find(shelterId);
        return shelter != null && shelter.organizationId().equals(organizationId) ? shelter : null;
    }

    public Map<String, Shelter> findAll(Collection<String> shelterIds) {
        return shelters.findAll(shelterIds);
    }

    /** Newest first. */
    public Page<Shelter> page(String organizationId, int limit, String cursor) {
        return shelters.page(byOrganization(organizationId), limit, cursor);
    }

    public List<Shelter> all(String organizationId) {
        return shelters.all(byOrganization(organizationId));
    }

    public TransactWriteItem create(Shelter shelter) {
        return shelters.create(shelter, "");
    }

    public TransactWriteItem update(Shelter shelter, long expectedVersion) {
        return shelters.update(shelter, expectedVersion);
    }

    /** Fails the transaction unless the shelter belongs to the organization. */
    public TransactWriteItem requireOwned(String organizationId, String shelterId) {
        return TransactWriteItem.builder().conditionCheck(c -> c.tableName(table).key(key(shelterId))
                .conditionExpression("organizationId = :org")
                .expressionAttributeValues(Attributes.item(":org", organizationId))).build();
    }

    /** Fails the transaction unless the shelter belongs to the organization and is active. */
    public TransactWriteItem requireActive(String organizationId, String shelterId) {
        return TransactWriteItem.builder().conditionCheck(c -> c.tableName(table).key(key(shelterId))
                .conditionExpression("organizationId = :org AND #status = :active")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(
                        Attributes.item(":org", organizationId, ":active", ShelterStatus.ACTIVE))).build();
    }

    private QuerySpec byOrganization(String organizationId) {
        return new QuerySpec(table, BY_ORGANIZATION, "organizationId", organizationId);
    }

    private static Map<String, AttributeValue> key(String shelterId) {
        return Attributes.item("shelterId", shelterId);
    }

    private static Map<String, AttributeValue> toItem(Shelter s) {
        return Attributes.item(
                "shelterId", s.shelterId(),
                "organizationId", s.organizationId(),
                "name", s.name(),
                "shelterType", s.shelterType(),
                "organizationName", s.organizationName(),
                "description", s.description(),
                "address", s.address(),
                "city", s.city(),
                "state", s.state(),
                "postalCode", s.postalCode(),
                "latitude", s.latitude(),
                "longitude", s.longitude(),
                "managerName", s.managerName(),
                "managerEmail", s.managerEmail(),
                "contactNumber", s.contactNumber(),
                "deliveryHours", Map.of("open", s.deliveryHours().open(), "close", s.deliveryHours().close()),
                "capacity", s.capacity(),
                "currentOccupancy", s.currentOccupancy(),
                "expectedOccupancy", s.expectedOccupancy(),
                "occupancyUpdatedAt", s.occupancyUpdatedAt(),
                "status", s.status(),
                "version", s.version(),
                "createdAt", s.createdAt(),
                "updatedAt", s.updatedAt());
    }

    private static Shelter fromItem(Map<String, AttributeValue> item) {
        Map<String, AttributeValue> hours = item.get("deliveryHours").m();
        return new Shelter(
                Attributes.string(item, "shelterId"),
                Attributes.string(item, "organizationId"),
                Attributes.string(item, "name"),
                ShelterType.valueOf(Attributes.string(item, "shelterType")),
                Attributes.string(item, "organizationName"),
                Attributes.string(item, "description"),
                Attributes.string(item, "address"),
                Attributes.string(item, "city"),
                Attributes.string(item, "state"),
                Attributes.string(item, "postalCode"),
                Attributes.decimal(item, "latitude"),
                Attributes.decimal(item, "longitude"),
                Attributes.string(item, "managerName"),
                Attributes.string(item, "managerEmail"),
                Attributes.string(item, "contactNumber"),
                new PickupHours(Attributes.string(hours, "open"), Attributes.string(hours, "close")),
                Attributes.number(item, "capacity"),
                Attributes.number(item, "currentOccupancy"),
                item.containsKey("expectedOccupancy") ? Attributes.number(item, "expectedOccupancy") : null,
                Attributes.string(item, "occupancyUpdatedAt"),
                ShelterStatus.valueOf(Attributes.string(item, "status")),
                Attributes.number(item, "version"),
                Attributes.string(item, "createdAt"),
                Attributes.string(item, "updatedAt"));
    }
}
