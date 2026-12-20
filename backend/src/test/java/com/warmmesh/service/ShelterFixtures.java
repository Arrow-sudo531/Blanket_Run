package com.warmmesh.service;

import com.warmmesh.config.AppContext;
import com.warmmesh.dto.RegisterShelterRequest;
import com.warmmesh.repository.DynamoGateway;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;

/**
 * Stores shelters for tests and sample data without an application. It is in the test source tree, so
 * a deployed server cannot do this; it is in this package because it uses what an approval uses.
 */
public final class ShelterFixtures {

    private ShelterFixtures() {
    }

    public static void register(DynamoDbClient client, AppContext app, Caller caller,
                                RegisterShelterRequest request, String shelterId) {
        new DynamoGateway(client).transact(app.shelters().prepare(caller, request, shelterId));
    }
}
