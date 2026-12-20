package com.warmmesh.local;

import com.warmmesh.config.AppConfig;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.AbstractConstruct;
import org.yaml.snakeyaml.constructor.SafeConstructor;
import org.yaml.snakeyaml.nodes.MappingNode;
import org.yaml.snakeyaml.nodes.Node;
import org.yaml.snakeyaml.nodes.ScalarNode;
import org.yaml.snakeyaml.nodes.SequenceNode;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeDefinition;
import software.amazon.awssdk.services.dynamodb.model.BillingMode;
import software.amazon.awssdk.services.dynamodb.model.CreateTableRequest;
import software.amazon.awssdk.services.dynamodb.model.GlobalSecondaryIndex;
import software.amazon.awssdk.services.dynamodb.model.GlobalSecondaryIndexDescription;
import software.amazon.awssdk.services.dynamodb.model.IndexStatus;
import software.amazon.awssdk.services.dynamodb.model.KeySchemaElement;
import software.amazon.awssdk.services.dynamodb.model.Projection;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

/**
 * Creates local tables from the table definitions in template.yaml, so local development and tests
 * run against the same keys and indexes that get deployed.
 */
public final class TemplateTables {

    /** The backend directory, whatever directory Maven was started from. */
    public static final Path BACKEND = Path.of(System.getProperty("basedir", "."));

    private TemplateTables() {
    }

    /**
     * Creates any missing table, named {@code <prefix>-<logical id>}, and adds any missing index to
     * an existing one, as CloudFormation would. Existing records are kept.
     *
     * @param signupOrganizationId the organization that reviews shelters and volunteers signing up
     */
    public static AppConfig create(DynamoDbClient client, String prefix, String signupOrganizationId) {
        List<String> existing = client.listTables().tableNames();
        resources().forEach((logicalId, resource) -> {
            String name = prefix + "-" + logicalId;
            if (!"AWS::DynamoDB::Table".equals(resource.get("Type"))) {
                return;
            }
            Map<String, Object> table = map(resource.get("Properties"));
            if (existing.contains(name)) {
                addMissingIndexes(client, name, table);
            } else {
                client.createTable(request(name, table));
            }
        });
        return new AppConfig("local", prefix + "-UsersTable", prefix + "-CentresTable",
                prefix + "-DonationsTable", prefix + "-InventoryTable", prefix + "-AuditEventsTable",
                prefix + "-SheltersTable", prefix + "-ShelterStockTable", prefix + "-ShelterRequestsTable",
                prefix + "-ShelterApplicationsTable", prefix + "-VolunteersTable",
                prefix + "-DeliveriesTable", prefix + "-ReallocationPlansTable", prefix + "-DevicesTable",
                prefix + "-VerificationTokensTable", prefix + "-DeliveryReceiptsTable",
                prefix + "-VerificationDiscrepanciesTable", 10, "local", "local", signupOrganizationId);
    }

    private static void addMissingIndexes(DynamoDbClient client, String name, Map<String, Object> table) {
        List<String> present = client.describeTable(r -> r.tableName(name)).table().globalSecondaryIndexes().stream()
                .map(GlobalSecondaryIndexDescription::indexName).toList();
        for (GlobalSecondaryIndex index : indexes(table)) {
            if (present.contains(index.indexName())) {
                continue;
            }
            client.updateTable(r -> r.tableName(name).attributeDefinitions(attributes(table))
                    .globalSecondaryIndexUpdates(u -> u.create(c -> c.indexName(index.indexName())
                            .keySchema(index.keySchema()).projection(index.projection()))));
            awaitActive(client, name);
        }
    }

    private static void awaitActive(DynamoDbClient client, String name) {
        while (client.describeTable(r -> r.tableName(name)).table().globalSecondaryIndexes().stream()
                .anyMatch(i -> i.indexStatus() != IndexStatus.ACTIVE)) {
            try {
                Thread.sleep(200);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("Interrupted while waiting for an index of " + name, e);
            }
        }
    }

    public static Map<String, Map<String, Object>> resources() {
        return cast(map(load(BACKEND.resolve("template.yaml")).get("Resources")));
    }

    /** Loads YAML, reading CloudFormation tags such as !Ref and !Sub as their plain contents. */
    public static Map<String, Object> load(Path file) {
        try {
            return new Yaml(new CloudFormationConstructor()).load(Files.readString(file));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static CreateTableRequest request(String name, Map<String, Object> table) {
        CreateTableRequest.Builder request = CreateTableRequest.builder()
                .tableName(name)
                .billingMode(BillingMode.PAY_PER_REQUEST)
                .keySchema(keySchema(table))
                .attributeDefinitions(attributes(table));
        List<GlobalSecondaryIndex> indexes = indexes(table);
        return indexes.isEmpty() ? request.build() : request.globalSecondaryIndexes(indexes).build();
    }

    private static List<AttributeDefinition> attributes(Map<String, Object> table) {
        return list(table.get("AttributeDefinitions")).stream()
                .map(a -> AttributeDefinition.builder()
                        .attributeName((String) a.get("AttributeName"))
                        .attributeType((String) a.get("AttributeType")).build())
                .toList();
    }

    private static List<GlobalSecondaryIndex> indexes(Map<String, Object> table) {
        return !table.containsKey("GlobalSecondaryIndexes") ? List.of()
                : list(table.get("GlobalSecondaryIndexes")).stream()
                .map(i -> GlobalSecondaryIndex.builder()
                        .indexName((String) i.get("IndexName"))
                        .keySchema(keySchema(i))
                        .projection(Projection.builder()
                                .projectionType((String) map(i.get("Projection")).get("ProjectionType")).build())
                        .build())
                .toList();
    }

    private static List<KeySchemaElement> keySchema(Map<String, Object> owner) {
        return list(owner.get("KeySchema")).stream()
                .map(k -> KeySchemaElement.builder()
                        .attributeName((String) k.get("AttributeName"))
                        .keyType((String) k.get("KeyType")).build())
                .toList();
    }

    private static List<Map<String, Object>> list(Object value) {
        return cast(value);
    }

    private static Map<String, Object> map(Object value) {
        return cast(value);
    }

    @SuppressWarnings("unchecked")
    private static <T> T cast(Object value) {
        return (T) value;
    }

    private static final class CloudFormationConstructor extends SafeConstructor {
        CloudFormationConstructor() {
            super(new LoaderOptions());
            yamlMultiConstructors.put("!", new AbstractConstruct() {
                @Override
                public Object construct(Node node) {
                    return switch (node) {
                        case ScalarNode scalar -> scalar.getValue();
                        case SequenceNode sequence -> constructSequence(sequence);
                        case MappingNode mapping -> constructMapping(mapping);
                        default -> null;
                    };
                }
            });
        }
    }
}
