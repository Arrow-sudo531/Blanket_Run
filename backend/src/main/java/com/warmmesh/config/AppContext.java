package com.warmmesh.config;

import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.CentreRepository;
import com.warmmesh.repository.DeliveryReceiptRepository;
import com.warmmesh.repository.DeliveryRepository;
import com.warmmesh.repository.DeviceRepository;
import com.warmmesh.repository.DiscrepancyRepository;
import com.warmmesh.repository.DonationRepository;
import com.warmmesh.repository.DynamoGateway;
import com.warmmesh.repository.InventoryRepository;
import com.warmmesh.repository.ReallocationPlanRepository;
import com.warmmesh.repository.ShelterApplicationRepository;
import com.warmmesh.repository.ShelterRepository;
import com.warmmesh.repository.ShelterRequestRepository;
import com.warmmesh.repository.ShelterStockRepository;
import com.warmmesh.repository.UserRepository;
import com.warmmesh.repository.VerificationTokenRepository;
import com.warmmesh.repository.VolunteerRepository;
import com.warmmesh.service.AccountDirectory;
import com.warmmesh.service.AuditService;
import com.warmmesh.service.CentreService;
import com.warmmesh.service.DeliveryService;
import com.warmmesh.service.DemandService;
import com.warmmesh.service.DeviceService;
import com.warmmesh.service.DiscrepancyService;
import com.warmmesh.service.DispatchService;
import com.warmmesh.service.DispatchStore;
import com.warmmesh.service.DocumentStore;
import com.warmmesh.service.DonationService;
import com.warmmesh.service.InventoryService;
import com.warmmesh.service.ReallocationService;
import com.warmmesh.service.ShelterApplicationService;
import com.warmmesh.service.ShelterManagerService;
import com.warmmesh.service.ShelterRequestService;
import com.warmmesh.service.ShelterService;
import com.warmmesh.service.VerificationService;
import com.warmmesh.service.VolunteerService;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;

import java.time.Clock;
import java.time.Duration;

/** Composition root: wires repositories and services once per Lambda execution environment. */
public record AppContext(
        AppConfig config,
        Clock clock,
        UserRepository users,
        CentreService centres,
        InventoryService inventory,
        DonationService donations,
        AuditService audit,
        ShelterService shelters,
        ShelterManagerService shelterManagers,
        ShelterApplicationService applications,
        ShelterRequestService shelterRequests,
        DemandService demand,
        DispatchService dispatch,
        DeliveryService deliveries,
        VolunteerService volunteers,
        ReallocationService reallocations,
        DeviceService devices,
        VerificationService verification,
        DiscrepancyService discrepancies) {

    public static AppContext create(DynamoDbClient client, DocumentStore documents, AccountDirectory accounts,
                                    AppConfig config, Clock clock) {
        DynamoGateway gateway = new DynamoGateway(client);
        UserRepository users = new UserRepository(gateway, config.usersTable());
        CentreRepository centres = new CentreRepository(gateway, config.centresTable());
        InventoryRepository inventory = new InventoryRepository(gateway, config.inventoryTable());
        DonationRepository donations = new DonationRepository(gateway, config.donationsTable());
        AuditRepository audit = new AuditRepository(gateway, config.auditEventsTable());
        ShelterRepository shelters = new ShelterRepository(gateway, config.sheltersTable());
        ShelterStockRepository shelterStock = new ShelterStockRepository(gateway, config.shelterStockTable());
        ShelterRequestRepository requests =
                new ShelterRequestRepository(gateway, config.shelterRequestsTable());
        ShelterApplicationRepository applications =
                new ShelterApplicationRepository(gateway, config.shelterApplicationsTable());
        DispatchStore dispatch = new DispatchStore(gateway, new DeliveryRepository(gateway, config.deliveriesTable()),
                new VolunteerRepository(gateway, config.volunteersTable()), centres, shelters, requests, inventory,
                new DiscrepancyRepository(gateway, config.discrepanciesTable()), audit, clock);
        VerificationTokenRepository tokens =
                new VerificationTokenRepository(gateway, config.verificationTokensTable());
        VerificationService verification = new VerificationService(dispatch, tokens,
                new DeliveryReceiptRepository(gateway, config.deliveryReceiptsTable()), shelterStock,
                Duration.ofMinutes(config.verificationTokenMinutes()));
        ShelterService shelterService = new ShelterService(gateway, shelters, shelterStock, requests, audit, clock);
        return new AppContext(
                config,
                clock,
                users,
                new CentreService(gateway, centres, inventory, audit, clock),
                new InventoryService(gateway, centres, inventory, audit, clock),
                new DonationService(gateway, centres, donations, inventory, audit, clock),
                new AuditService(audit, shelters),
                shelterService,
                new ShelterManagerService(gateway, users, shelters, audit, clock),
                new ShelterApplicationService(gateway, applications, users, shelterService, audit, documents, accounts,
                        config.signupOrganizationId(), clock),
                new ShelterRequestService(gateway, shelters, requests, audit, clock),
                new DemandService(centres, inventory, shelters, shelterStock, requests, clock),
                new DispatchService(dispatch),
                new DeliveryService(dispatch),
                new VolunteerService(dispatch, users, accounts, config.signupOrganizationId()),
                new ReallocationService(dispatch,
                        new ReallocationPlanRepository(gateway, config.reallocationPlansTable())),
                new DeviceService(new DeviceRepository(gateway, config.devicesTable()), clock),
                verification,
                new DiscrepancyService(dispatch, verification, tokens));
    }
}
