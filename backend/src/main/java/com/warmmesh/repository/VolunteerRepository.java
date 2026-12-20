package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import com.warmmesh.model.VehicleType;
import com.warmmesh.model.Volunteer;
import com.warmmesh.model.VolunteerApproval;
import com.warmmesh.model.VolunteerAvailability;
import com.warmmesh.util.Ids;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;

public final class VolunteerRepository {

    private static final String BY_ORGANIZATION = "organizationId-createdAt-index";

    private final String table;
    private final RecordTable<Volunteer> volunteers;

    public VolunteerRepository(DynamoGateway gateway, String table) {
        this.table = table;
        this.volunteers = new RecordTable<>(gateway, table, "volunteerId", Set.of("serviceArea"),
                VolunteerRepository::toItem, VolunteerRepository::fromItem);
    }

    /** Derived from the account, so that one account can never have two volunteer records. */
    public static String idOf(String userId) {
        return Ids.derived("VOL", userId);
    }

    /** Null when the volunteer does not exist or belongs to another organization. */
    public Volunteer find(String organizationId, String volunteerId) {
        Volunteer volunteer = volunteers.find(volunteerId);
        return volunteer != null && volunteer.organizationId().equals(organizationId) ? volunteer : null;
    }

    public Map<String, Volunteer> findAll(Collection<String> volunteerIds) {
        return volunteers.findAll(volunteerIds);
    }

    /** Newest first. */
    public Page<Volunteer> page(String organizationId, int limit, String cursor) {
        return volunteers.page(byOrganization(organizationId), limit, cursor);
    }

    public List<Volunteer> all(String organizationId) {
        return volunteers.all(byOrganization(organizationId));
    }

    public TransactWriteItem create(Volunteer volunteer) {
        return volunteers.create(volunteer, "");
    }

    public TransactWriteItem update(Volunteer volunteer, long expectedVersion) {
        return volunteers.update(volunteer, expectedVersion);
    }

    private QuerySpec byOrganization(String organizationId) {
        return new QuerySpec(table, BY_ORGANIZATION, "organizationId", organizationId);
    }

    private static Map<String, AttributeValue> toItem(Volunteer v) {
        return Attributes.item(
                "volunteerId", v.volunteerId(),
                "organizationId", v.organizationId(),
                "userId", v.userId(),
                "name", v.name(),
                "email", v.email(),
                "contactNumber", v.contactNumber(),
                "vehicleType", v.vehicleType(),
                "carryingCapacity", v.carryingCapacity(),
                "serviceArea", v.serviceArea(),
                "availability", v.availability(),
                "approvalStatus", v.approvalStatus(),
                "activeDeliveryIds", v.activeDeliveryIds(),
                "createdAt", v.createdAt(),
                "updatedAt", v.updatedAt(),
                "version", v.version());
    }

    private static Volunteer fromItem(Map<String, AttributeValue> item) {
        return new Volunteer(
                Attributes.string(item, "volunteerId"),
                Attributes.string(item, "organizationId"),
                Attributes.string(item, "userId"),
                Attributes.string(item, "name"),
                Attributes.string(item, "email"),
                Attributes.string(item, "contactNumber"),
                VehicleType.valueOf(Attributes.string(item, "vehicleType")),
                Attributes.number(item, "carryingCapacity"),
                Attributes.string(item, "serviceArea"),
                VolunteerAvailability.valueOf(Attributes.string(item, "availability")),
                VolunteerApproval.valueOf(Attributes.string(item, "approvalStatus")),
                Attributes.strings(item, "activeDeliveryIds"),
                Attributes.string(item, "createdAt"),
                Attributes.string(item, "updatedAt"),
                Attributes.number(item, "version"));
    }
}
