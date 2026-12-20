package com.warmmesh.local;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.warmmesh.config.AppConfig;
import com.warmmesh.config.AppContext;
import com.warmmesh.dto.CreateCentreRequest;
import com.warmmesh.dto.CreateSupplyRequests;
import com.warmmesh.dto.RegisterDonationRequest;
import com.warmmesh.dto.RegisterShelterRequest;
import com.warmmesh.dto.RegisterVolunteerRequest;
import com.warmmesh.dto.UpdateCentreRequest;
import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.DonationCondition;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.PickupHours;
import com.warmmesh.model.Role;
import com.warmmesh.model.ShelterType;
import com.warmmesh.model.UrgencyLevel;
import com.warmmesh.model.UserProfile;
import com.warmmesh.model.VehicleType;
import com.warmmesh.model.VolunteerApproval;
import com.warmmesh.service.AccountDirectory;
import com.warmmesh.service.Caller;
import com.warmmesh.service.IdempotencyKey;
import com.warmmesh.service.ShelterFixtures;
import com.warmmesh.util.Timestamps;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * Fictional demonstration data, one organization per file. Records go through the real services, so
 * seeded stock and requests obey the same rules as anything entered in the app, and seeding twice
 * changes nothing.
 */
public record SeedData(String organizationId, List<SeedUser> users, List<SeedCentre> centres,
                       List<SeedDonation> donations, List<SeedShelter> shelters, List<SeedRequest> requests,
                       List<SeedVolunteer> volunteers) {

    public SeedData {
        shelters = shelters == null ? List.of() : shelters;
        requests = requests == null ? List.of() : requests;
        volunteers = volunteers == null ? List.of() : volunteers;
    }

    public record SeedUser(String userId, String name, String email, String password, Role role) {
    }

    public record SeedCentre(String key, String name, String address, double latitude, double longitude,
                             String coordinatorName, String contactNumber, PickupHours pickupHours,
                             boolean inactive) {
    }

    /** @param daysAgo backdates the whole donation, so that the history spans several days */
    public record SeedDonation(String centre, ItemType itemType, int quantity, DonationCondition condition,
                               String donorName, int daysAgo, String notes) {
    }

    public record SeedShelter(String key, String name, ShelterType shelterType, String address, String city,
                              String state, String postalCode, double latitude, double longitude,
                              String managerName, String managerEmail, String contactNumber,
                              PickupHours deliveryHours, int capacity, int currentOccupancy,
                              Integer expectedOccupancy, Map<ItemType, Integer> stock) {
    }

    public record SeedRequest(String shelter, ItemType itemType, int quantity, UrgencyLevel urgency,
                              String reason, Integer requiredInDays) {
    }

    /** @param email of one of the users */
    public record SeedVolunteer(String email, String contactNumber, VehicleType vehicleType, int carryingCapacity,
                                String serviceArea) {
    }

    /** Every data set: general demonstration stock, and the supply and demand scenario. */
    public static List<SeedData> loadAll() {
        return Stream.of("/local/seed.json", "/local/seed-scenario.json").map(SeedData::load).toList();
    }

    private static SeedData load(String resource) {
        try (InputStream in = SeedData.class.getResourceAsStream(resource)) {
            return new ObjectMapper().readValue(in, SeedData.class);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /**
     * Profiles for the local sign-in users; always needed, with or without demonstration records. A
     * profile that exists is left alone, so that a manager linked in the portal stays linked.
     */
    public void writeUsers(DynamoDbClient client, AppConfig config) {
        for (SeedUser user : users) {
            Map<String, AttributeValue> item = Map.of(
                    "userId", AttributeValue.fromS(user.userId()),
                    "name", AttributeValue.fromS(user.name()),
                    "email", AttributeValue.fromS(user.email()),
                    "role", AttributeValue.fromS(user.role().name()),
                    "organizationId", AttributeValue.fromS(organizationId),
                    "createdAt", AttributeValue.fromS(Timestamps.now(Clock.systemUTC())));
            try {
                client.putItem(r -> r.tableName(config.usersTable()).item(item)
                        .conditionExpression("attribute_not_exists(userId)"));
            } catch (ConditionalCheckFailedException e) {
                // Written by an earlier start.
            }
        }
    }

    public void writeDemoRecords(DynamoDbClient client, AppConfig config, AccountDirectory accounts) {
        UserProfile actor = admin();
        writeVolunteers(AppContext.create(client, null, accounts, config, Clock.systemUTC()), new Caller(actor, "seed"));
        int earliest = donations.stream().mapToInt(SeedDonation::daysAgo).max().orElse(0);
        AppContext setUp = contextDaysAgo(client, config, earliest + 1);
        Map<String, String> ids = new HashMap<>();
        boolean alreadySeeded = false;
        for (SeedCentre c : centres) {
            var created = setUp.centres().create(actor, new CreateCentreRequest(c.name(), c.address(),
                    c.latitude(), c.longitude(), c.coordinatorName(), c.contactNumber(), c.pickupHours()),
                    new IdempotencyKey(actor, "seed-centre-" + c.key()));
            ids.put(c.key(), created.value().centreId());
            alreadySeeded |= created.replayed();
        }
        if (alreadySeeded) {
            return;
        }
        for (int i = 0; i < donations.size(); i++) {
            SeedDonation d = donations.get(i);
            contextDaysAgo(client, config, d.daysAgo()).donations().register(actor,
                    new RegisterDonationRequest(ids.get(d.centre()), d.itemType(), d.quantity(), d.condition(),
                            d.donorName(), LocalDate.now().minusDays(d.daysAgo()).toString(), d.notes()),
                    new IdempotencyKey(actor, "seed-donation-" + i));
        }
        AppContext now = contextDaysAgo(client, config, 0);
        centres.stream().filter(SeedCentre::inactive).forEach(c -> now.centres().update(actor, ids.get(c.key()),
                new UpdateCentreRequest(null, null, null, null, null, null, null, CentreStatus.INACTIVE, null)));
        writeShelters(client, now, new Caller(actor, "seed"));
    }

    private void writeVolunteers(AppContext app, Caller caller) {
        for (SeedVolunteer v : volunteers) {
            app.volunteers().register(caller, new RegisterVolunteerRequest(v.email(), v.contactNumber(),
                    v.vehicleType(), v.carryingCapacity(), v.serviceArea(), VolunteerApproval.APPROVED),
                    new IdempotencyKey(caller.user(), "seed-volunteer-" + v.email().replaceAll("[^A-Za-z0-9]", "-")));
        }
    }

    private void writeShelters(DynamoDbClient client, AppContext app, Caller caller) {
        Map<String, String> ids = new HashMap<>();
        for (SeedShelter s : shelters) {
            String shelterId = new IdempotencyKey(admin(), "seed-shelter-" + s.key()).deriveId("SHL");
            ShelterFixtures.register(client, app, caller, new RegisterShelterRequest(s.name(), s.shelterType(),
                    null, "Fictional demonstration shelter", s.address(), s.city(), s.state(), s.postalCode(),
                    s.latitude(), s.longitude(), s.managerName(), s.managerEmail(), s.contactNumber(),
                    s.deliveryHours(), s.capacity(), s.currentOccupancy(), s.expectedOccupancy(),
                    s.stock().entrySet().stream()
                            .map(e -> new RegisterShelterRequest.Stock(e.getKey(), e.getValue())).toList()),
                    shelterId);
            ids.put(s.key(), shelterId);
        }
        for (int i = 0; i < requests.size(); i++) {
            SeedRequest r = requests.get(i);
            String requiredBy = r.requiredInDays() == null ? null
                    : Instant.now().plus(Duration.ofDays(r.requiredInDays())).toString();
            app.shelterRequests().create(caller, new CreateSupplyRequests(ids.get(r.shelter()),
                    List.of(new CreateSupplyRequests.Item(r.itemType(), r.quantity())), r.urgency(), requiredBy,
                    r.reason(), null), new IdempotencyKey(caller.user(), "seed-request-" + i));
        }
    }

    private UserProfile admin() {
        SeedUser admin = users.stream().filter(u -> u.role() == Role.ADMIN).findFirst().orElseThrow();
        return new UserProfile(admin.userId(), admin.name(), admin.email(), admin.role(), organizationId, null, null);
    }

    private static AppContext contextDaysAgo(DynamoDbClient client, AppConfig config, int days) {
        return AppContext.create(client, null, null, config, Clock.offset(Clock.systemUTC(), Duration.ofDays(-days)));
    }
}
