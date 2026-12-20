package com.warmmesh.repository;

import com.warmmesh.model.Role;
import com.warmmesh.model.UserProfile;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Administrators are provisioned by an operator (see scripts/). The API can create only profiles of
 * shelter managers and volunteers, and afterwards change only which shelter a manager is linked to.
 */
public final class UserRepository {

    private static final String BY_ORGANIZATION = "organizationId-createdAt-index";
    private static final int PAGE = 200;

    private final DynamoGateway gateway;
    private final String table;

    public UserRepository(DynamoGateway gateway, String table) {
        this.gateway = gateway;
        this.table = table;
    }

    /** Null when the user has not been provisioned. */
    public UserProfile find(String userId) {
        var item = gateway.get(table, key(userId));
        return item == null ? null : fromItem(item);
    }

    /** Every shelter manager of the organization. The index supplies IDs; the records are read consistently. */
    public List<UserProfile> managers(String organizationId) {
        QuerySpec spec = new QuerySpec(table, BY_ORGANIZATION, "organizationId", organizationId);
        return gateway.getAll(table, gateway.queryAll(spec, PAGE).stream()
                        .map(i -> key(Attributes.string(i, "userId"))).toList()).stream()
                .map(UserRepository::fromItem).filter(u -> u.role() == Role.SHELTER).toList();
    }

    /** Fails the transaction if the user has a profile. The role is fixed here, whatever the caller says. */
    public TransactWriteItem createManager(UserProfile manager) {
        return create(manager, Role.SHELTER);
    }

    /** Like {@link #createManager}, for a volunteer. */
    public TransactWriteItem createVolunteer(UserProfile volunteer) {
        return create(volunteer, Role.VOLUNTEER);
    }

    private TransactWriteItem create(UserProfile user, Role role) {
        Map<String, AttributeValue> item = Attributes.item(
                "userId", user.userId(),
                "name", user.name(),
                "email", user.email(),
                "role", role,
                "organizationId", user.organizationId(),
                "shelterId", user.shelterId(),
                "createdAt", user.createdAt());
        return TransactWriteItem.builder().put(p -> p.tableName(table).item(item)
                .conditionExpression("attribute_not_exists(userId)")).build();
    }

    /**
     * Links the manager to a shelter, or to none when {@code shelterId} is null. Fails the
     * transaction if their link has changed since the profile was read.
     */
    public TransactWriteItem link(UserProfile manager, String shelterId) {
        Map<String, AttributeValue> values = new HashMap<>();
        if (shelterId != null) {
            values.put(":shelter", Attributes.of(shelterId));
        }
        if (manager.shelterId() != null) {
            values.put(":before", Attributes.of(manager.shelterId()));
        }
        return TransactWriteItem.builder().update(u -> u.tableName(table).key(key(manager.userId()))
                .updateExpression(shelterId == null ? "REMOVE shelterId" : "SET shelterId = :shelter")
                .conditionExpression("attribute_exists(userId) AND " + (manager.shelterId() == null
                        ? "attribute_not_exists(shelterId)" : "shelterId = :before"))
                .expressionAttributeValues(values)).build();
    }

    private static Map<String, AttributeValue> key(String userId) {
        return Attributes.item("userId", userId);
    }

    private static UserProfile fromItem(Map<String, AttributeValue> item) {
        return new UserProfile(
                Attributes.string(item, "userId"),
                Attributes.string(item, "name"),
                Attributes.string(item, "email"),
                Role.valueOf(Attributes.string(item, "role")),
                Attributes.string(item, "organizationId"),
                Attributes.string(item, "shelterId"),
                Attributes.string(item, "createdAt"));
    }
}
