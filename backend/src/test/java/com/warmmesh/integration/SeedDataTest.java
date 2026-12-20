package com.warmmesh.integration;

import com.warmmesh.config.AppConfig;
import com.warmmesh.local.LocalAuth;
import com.warmmesh.local.SeedData;
import com.warmmesh.local.TemplateTables;
import com.warmmesh.support.ApiTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** The demonstration data must load, show the documented numbers, and survive being loaded again. */
class SeedDataTest extends ApiTest {

    @Test
    void theScenarioShowsAShortageOfTwentyBlankets(@TempDir Path folder) {
        AppConfig config = TemplateTables.create(DB, "test", "");
        LocalAuth accounts = new LocalAuth(SeedData.loadAll(), folder.resolve("accounts.json"));
        for (int run = 0; run < 2; run++) {
            for (SeedData seed : SeedData.loadAll()) {
                seed.writeUsers(DB, config);
                seed.writeDemoRecords(DB, config, accounts);
            }
        }
        var overview = send("GET", "/demand/overview", null, null, claims("scenario-admin", "ADMIN"));
        var blankets = overview.body().at("/items/0");
        assertEquals(160, blankets.get("availableStock").asInt());
        assertEquals(180, blankets.get("outstandingDemand").asInt());
        assertEquals(20, blankets.get("supplyGap").asInt());

        var requests = send("GET", "/requests", null, null, claims("scenario-admin", "ADMIN"));
        assertEquals(3, requests.body().get("items").size());

        var volunteers = send("GET", "/volunteers", null, null, claims("scenario-admin", "ADMIN"));
        assertEquals(2, volunteers.body().get("items").size());
    }
}
