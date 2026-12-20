package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import com.warmmesh.model.Donation;
import com.warmmesh.model.DonationCondition;
import com.warmmesh.model.ItemType;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.Map;

/** Append-only: there is deliberately no update or delete, and the Lambda role grants neither. */
public final class DonationRepository {

    private static final String BY_ORGANIZATION = "organizationId-receivedAt-index";
    private static final String BY_CENTRE = "centreId-receivedAt-index";

    /** Null fields mean "any"; dates are inclusive {@code YYYY-MM-DD}. */
    public record Filter(String centreId, ItemType itemType, String from, String to, boolean ascending) {
    }

    private final DynamoGateway gateway;
    private final String table;

    public DonationRepository(DynamoGateway gateway, String table) {
        this.gateway = gateway;
        this.table = table;
    }

    /** Null when the donation does not exist or belongs to another organization. */
    public Donation find(String organizationId, String donationId) {
        var item = gateway.get(table, Attributes.item("donationId", donationId));
        Donation donation = item == null ? null : fromItem(item);
        return donation != null && donation.organizationId().equals(organizationId) ? donation : null;
    }

    public Page<Donation> page(String organizationId, Filter filter, int limit, String cursor) {
        QuerySpec spec = filter.centreId() == null
                ? new QuerySpec(table, BY_ORGANIZATION, "organizationId", organizationId)
                : new QuerySpec(table, BY_CENTRE, "centreId", filter.centreId())
                        .filter("organizationId", organizationId);
        spec.between("receivedAt", filter.from(), filter.to())
                .filter("itemType", filter.itemType())
                .ascending(filter.ascending());
        var page = gateway.query(spec, limit, cursor);
        return new Page<>(page.items().stream().map(DonationRepository::fromItem).toList(), page.nextCursor());
    }

    public TransactWriteItem create(Donation d) {
        Map<String, AttributeValue> item = Attributes.item(
                "donationId", d.donationId(),
                "organizationId", d.organizationId(),
                "centreId", d.centreId(),
                "itemType", d.itemType(),
                "quantity", d.quantity(),
                "condition", d.condition(),
                "donorName", d.donorName(),
                "notes", d.notes(),
                "photoKeys", d.photoKeys(),
                "receivedAt", d.receivedAt(),
                "recordedBy", d.recordedBy(),
                "recordedByName", d.recordedByName(),
                "createdAt", d.createdAt(),
                "requestFingerprint", d.requestFingerprint());
        return TransactWriteItem.builder().put(p -> p.tableName(table).item(item)
                .conditionExpression("attribute_not_exists(donationId)")).build();
    }

    private static Donation fromItem(Map<String, AttributeValue> item) {
        return new Donation(
                Attributes.string(item, "donationId"),
                Attributes.string(item, "organizationId"),
                Attributes.string(item, "centreId"),
                ItemType.valueOf(Attributes.string(item, "itemType")),
                Attributes.number(item, "quantity"),
                DonationCondition.valueOf(Attributes.string(item, "condition")),
                Attributes.string(item, "donorName"),
                Attributes.string(item, "notes"),
                Attributes.strings(item, "photoKeys"),
                Attributes.string(item, "receivedAt"),
                Attributes.string(item, "recordedBy"),
                Attributes.string(item, "recordedByName"),
                Attributes.string(item, "createdAt"),
                Attributes.string(item, "requestFingerprint"));
    }
}
