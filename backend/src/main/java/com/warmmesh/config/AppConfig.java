package com.warmmesh.config;

/**
 * Deployment settings, supplied as Lambda environment variables by template.yaml.
 *
 * @param signupOrganizationId the organization that reviews shelters and volunteers signing up; blank closes sign-up
 */
public record AppConfig(
        String stage,
        String usersTable,
        String centresTable,
        String donationsTable,
        String inventoryTable,
        String auditEventsTable,
        String sheltersTable,
        String shelterStockTable,
        String shelterRequestsTable,
        String shelterApplicationsTable,
        String volunteersTable,
        String deliveriesTable,
        String reallocationPlansTable,
        String devicesTable,
        String verificationTokensTable,
        String deliveryReceiptsTable,
        String discrepanciesTable,
        int verificationTokenMinutes,
        String documentsBucket,
        String userPoolId,
        String signupOrganizationId) {

    public static AppConfig fromEnvironment() {
        return new AppConfig(
                require("STAGE"),
                require("USERS_TABLE"),
                require("CENTRES_TABLE"),
                require("DONATIONS_TABLE"),
                require("INVENTORY_TABLE"),
                require("AUDIT_EVENTS_TABLE"),
                require("SHELTERS_TABLE"),
                require("SHELTER_STOCK_TABLE"),
                require("SHELTER_REQUESTS_TABLE"),
                require("SHELTER_APPLICATIONS_TABLE"),
                require("VOLUNTEERS_TABLE"),
                require("DELIVERIES_TABLE"),
                require("REALLOCATION_PLANS_TABLE"),
                require("DEVICES_TABLE"),
                require("VERIFICATION_TOKENS_TABLE"),
                require("DELIVERY_RECEIPTS_TABLE"),
                require("VERIFICATION_DISCREPANCIES_TABLE"),
                Integer.parseInt(System.getenv().getOrDefault("VERIFICATION_TOKEN_MINUTES", "10")),
                require("DOCUMENTS_BUCKET"),
                require("USER_POOL_ID"),
                System.getenv().getOrDefault("SIGNUP_ORGANIZATION_ID", ""));
    }

    public static String require(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) {
            throw new IllegalStateException("Missing environment variable " + name);
        }
        return value;
    }
}
