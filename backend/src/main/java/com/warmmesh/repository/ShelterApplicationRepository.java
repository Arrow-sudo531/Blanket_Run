package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import com.warmmesh.dto.RegisterShelterRequest;
import com.warmmesh.model.ApplicationStatus;
import com.warmmesh.model.ShelterApplication;
import com.warmmesh.util.Json;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.List;
import java.util.Map;
import java.util.Set;

public final class ShelterApplicationRepository {

    private static final String BY_ORGANIZATION = "organizationId-submittedAt-index";

    private final String table;
    private final RecordTable<ShelterApplication> applications;

    /** The stored form of the document list. */
    record Documents(List<ShelterApplication.Document> items) {
    }

    public ShelterApplicationRepository(DynamoGateway gateway, String table) {
        this.table = table;
        this.applications = new RecordTable<>(gateway, table, "userId",
                Set.of("reason", "decidedAt", "decidedByName", "shelterId"),
                ShelterApplicationRepository::toItem, ShelterApplicationRepository::fromItem);
    }

    /** Null when the account has not applied. */
    public ShelterApplication find(String userId) {
        return applications.find(userId);
    }

    /** Null also when the application belongs to another organization. */
    public ShelterApplication find(String organizationId, String userId) {
        ShelterApplication found = find(userId);
        return found != null && found.organizationId().equals(organizationId) ? found : null;
    }

    /** Newest first. */
    public Page<ShelterApplication> page(String organizationId, int limit, String cursor) {
        return applications.page(new QuerySpec(table, BY_ORGANIZATION, "organizationId", organizationId),
                limit, cursor);
    }

    /** Stores the first application, or replaces one whose version is still {@code expectedVersion}. */
    public TransactWriteItem save(ShelterApplication application, long expectedVersion) {
        return expectedVersion == 0 ? applications.create(application, "")
                : applications.update(application, expectedVersion);
    }

    private static Map<String, AttributeValue> toItem(ShelterApplication a) {
        return Attributes.item(
                "userId", a.userId(),
                "organizationId", a.organizationId(),
                "applicantName", a.applicantName(),
                "applicantEmail", a.applicantEmail(),
                "shelter", Json.write(a.shelter()),
                "documents", Json.write(new Documents(a.documents())),
                "status", a.status(),
                "reason", a.reason(),
                "submittedAt", a.submittedAt(),
                "decidedAt", a.decidedAt(),
                "decidedByName", a.decidedByName(),
                "shelterId", a.shelterId(),
                "version", a.version());
    }

    private static ShelterApplication fromItem(Map<String, AttributeValue> item) {
        return new ShelterApplication(
                Attributes.string(item, "userId"),
                Attributes.string(item, "organizationId"),
                Attributes.string(item, "applicantName"),
                Attributes.string(item, "applicantEmail"),
                Json.readBody(Attributes.string(item, "shelter"), RegisterShelterRequest.class),
                Json.readBody(Attributes.string(item, "documents"), Documents.class).items(),
                ApplicationStatus.valueOf(Attributes.string(item, "status")),
                Attributes.string(item, "reason"),
                Attributes.string(item, "submittedAt"),
                Attributes.string(item, "decidedAt"),
                Attributes.string(item, "decidedByName"),
                Attributes.string(item, "shelterId"),
                Attributes.number(item, "version"));
    }
}
