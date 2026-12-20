package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import com.warmmesh.model.DeliveryReceipt;
import com.warmmesh.model.ItemType;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.Map;
import java.util.Set;

/** Keyed by delivery, so that a delivery can never have two receipts. There is no update and no delete. */
public final class DeliveryReceiptRepository {

    /** Null fields mean "any"; bounds are inclusive verification times in the stored format. */
    public record Filter(String shelterId, String volunteerId, String centreId, ItemType itemType,
                         String from, String to) {

        boolean matches(DeliveryReceipt r) {
            return (shelterId == null || shelterId.equals(r.shelterId()))
                    && (volunteerId == null || volunteerId.equals(r.volunteerId()))
                    && (centreId == null || centreId.equals(r.centreId()))
                    && (itemType == null || itemType == r.itemType());
        }
    }

    private final String table;
    private final RecordTable<DeliveryReceipt> receipts;

    public DeliveryReceiptRepository(DynamoGateway gateway, String table) {
        this.table = table;
        this.receipts = new RecordTable<>(gateway, table, "deliveryId", Set.of(),
                DeliveryReceiptRepository::toItem, DeliveryReceiptRepository::fromItem);
    }

    /** Null when the delivery was not verified, or belongs to another organization. */
    public DeliveryReceipt find(String organizationId, String deliveryId) {
        DeliveryReceipt receipt = receipts.find(deliveryId);
        return receipt != null && receipt.organizationId().equals(organizationId) ? receipt : null;
    }

    /** Newest first. A filtered page may hold fewer than {@code limit} receipts while more remain. */
    public Page<DeliveryReceipt> page(String organizationId, Filter f, int limit, String cursor) {
        QuerySpec spec = f.shelterId() != null ? by("shelterId", f.shelterId())
                : f.volunteerId() != null ? by("volunteerId", f.volunteerId())
                : f.centreId() != null ? by("centreId", f.centreId())
                : by("organizationId", organizationId);
        Page<DeliveryReceipt> page = receipts.page(spec.between("verifiedAt", f.from(), f.to()), limit, cursor);
        return new Page<>(page.items().stream()
                .filter(r -> r.organizationId().equals(organizationId) && f.matches(r)).toList(), page.nextCursor());
    }

    /** Fails the transaction if the delivery has a receipt already. */
    public TransactWriteItem create(DeliveryReceipt receipt) {
        return receipts.create(receipt, "");
    }

    private QuerySpec by(String attribute, String value) {
        return new QuerySpec(table, attribute + "-verifiedAt-index", attribute, value);
    }

    private static Map<String, AttributeValue> toItem(DeliveryReceipt r) {
        return Attributes.item(
                "deliveryId", r.deliveryId(),
                "receiptId", r.receiptId(),
                "organizationId", r.organizationId(),
                "centreId", r.centreId(),
                "centreName", r.centreName(),
                "shelterId", r.shelterId(),
                "shelterName", r.shelterName(),
                "volunteerId", r.volunteerId(),
                "volunteerName", r.volunteerName(),
                "requestId", r.requestId(),
                "parentDeliveryId", r.parentDeliveryId(),
                "itemType", r.itemType(),
                "expectedQuantity", r.expectedQuantity(),
                "receivedQuantity", r.receivedQuantity(),
                "pickedUpAt", r.pickedUpAt(),
                "arrivedAt", r.arrivedAt(),
                "verifiedAt", r.verifiedAt(),
                "verifiedBy", r.verifiedBy(),
                "verifiedByName", r.verifiedByName());
    }

    private static DeliveryReceipt fromItem(Map<String, AttributeValue> item) {
        return new DeliveryReceipt(
                Attributes.string(item, "deliveryId"),
                Attributes.string(item, "receiptId"),
                Attributes.string(item, "organizationId"),
                Attributes.string(item, "centreId"),
                Attributes.string(item, "centreName"),
                Attributes.string(item, "shelterId"),
                Attributes.string(item, "shelterName"),
                Attributes.string(item, "volunteerId"),
                Attributes.string(item, "volunteerName"),
                Attributes.string(item, "requestId"),
                Attributes.string(item, "parentDeliveryId"),
                ItemType.valueOf(Attributes.string(item, "itemType")),
                Attributes.number(item, "expectedQuantity"),
                Attributes.number(item, "receivedQuantity"),
                Attributes.string(item, "pickedUpAt"),
                Attributes.string(item, "arrivedAt"),
                Attributes.string(item, "verifiedAt"),
                Attributes.string(item, "verifiedBy"),
                Attributes.string(item, "verifiedByName"));
    }
}
