package com.warmmesh.service;

import com.warmmesh.dto.DonationResponse;
import com.warmmesh.dto.Page;
import com.warmmesh.dto.RegisterDonationRequest;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.AuditEvent;
import com.warmmesh.model.Centre;
import com.warmmesh.model.Donation;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.UserProfile;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.CentreRepository;
import com.warmmesh.repository.DonationRepository;
import com.warmmesh.repository.DynamoGateway;
import com.warmmesh.repository.InventoryRepository;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Timestamps;
import com.warmmesh.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.TransactionCanceledException;

import java.time.Clock;
import java.util.List;
import java.util.Map;

public final class DonationService {

    static final int MAX_QUANTITY = 100_000;

    private final DynamoGateway gateway;
    private final CentreRepository centres;
    private final DonationRepository donations;
    private final InventoryRepository inventory;
    private final AuditRepository audit;
    private final Clock clock;

    public DonationService(DynamoGateway gateway, CentreRepository centres, DonationRepository donations,
                           InventoryRepository inventory, AuditRepository audit, Clock clock) {
        this.gateway = gateway;
        this.centres = centres;
        this.donations = donations;
        this.inventory = inventory;
        this.audit = audit;
        this.clock = clock;
    }

    /**
     * Records a donation, its stock increase and its audit event in one transaction. The donation
     * ID is derived from the idempotency key, so a retry fails the first condition and is answered
     * with the original donation instead of adding stock again.
     */
    public Created<DonationResponse> register(
            UserProfile actor, RegisterDonationRequest request, IdempotencyKey key) {
        Validator v = new Validator();
        String centreId = v.text("centreId", request.centreId(), 1, 64);
        v.required("itemType", request.itemType());
        v.required("condition", request.condition());
        v.range("quantity", request.quantity(), 1, MAX_QUANTITY,
                "Must be a whole number from 1 to 100,000.");
        v.pastOrToday("receivedAt", request.receivedAt(), clock);
        String donorName = v.optionalText("donorName", request.donorName(), 120);
        String notes = v.optionalText("notes", request.notes(), 1000);
        v.throwIfInvalid();

        String now = Timestamps.now(clock);
        Donation donation = new Donation(key.deriveId("DON"), actor.organizationId(), centreId,
                request.itemType(), request.quantity(), request.condition(), donorName, notes, List.of(),
                request.receivedAt(), actor.userId(), actor.name(), now,
                Ids.fingerprint(centreId, request.itemType(), request.quantity(), request.condition(),
                        donorName, request.receivedAt(), notes));
        AuditEvent event = new AuditEvent(Ids.derived("EVT", donation.donationId()), actor.organizationId(),
                EntityType.DONATION, donation.donationId(), AuditAction.DONATION_REGISTERED,
                actor.userId(), actor.name(),
                Map.of("centreId", centreId, "itemType", donation.itemType(), "quantity", donation.quantity(),
                        "condition", donation.condition(), "receivedAt", donation.receivedAt()),
                now);
        try {
            gateway.transact(List.of(
                    donations.create(donation),
                    centres.requireActive(actor.organizationId(), centreId),
                    inventory.receive(actor.organizationId(), centreId, donation.itemType(), donation.quantity(), now),
                    audit.append(event, null)));
        } catch (TransactionCanceledException e) {
            // Checked first: a retry must succeed even if the centre was deactivated in between.
            if (DynamoGateway.conditionFailed(e, 0)) {
                Donation original = donations.find(actor.organizationId(), donation.donationId());
                IdempotencyKey.requireSameRequest(original.requestFingerprint(), donation.requestFingerprint());
                return new Created<>(withCentreName(original), true);
            }
            if (DynamoGateway.conditionFailed(e, 1)) {
                requireCentre(actor, centreId);
                throw ApiException.conflict("CENTRE_INACTIVE",
                        "This collection centre is inactive and cannot receive donations.");
            }
            throw e;
        }
        return new Created<>(withCentreName(donation), false);
    }

    public DonationResponse get(UserProfile actor, String donationId) {
        Donation donation = donations.find(actor.organizationId(), donationId);
        if (donation == null) {
            throw ApiException.notFound("Donation not found.");
        }
        return withCentreName(donation);
    }

    public Page<DonationResponse> list(
            UserProfile actor, DonationRepository.Filter filter, int limit, String cursor) {
        if (filter.centreId() != null) {
            requireCentre(actor, filter.centreId());
        }
        Page<Donation> page = donations.page(actor.organizationId(), filter, limit, cursor);
        Map<String, Centre> byId = centres.findAll(page.items().stream().map(Donation::centreId).toList());
        return new Page<>(page.items().stream()
                .map(d -> DonationResponse.of(d, byId.get(d.centreId()).name())).toList(), page.nextCursor());
    }

    private DonationResponse withCentreName(Donation donation) {
        return DonationResponse.of(donation,
                centres.find(donation.organizationId(), donation.centreId()).name());
    }

    private void requireCentre(UserProfile actor, String centreId) {
        if (centres.find(actor.organizationId(), centreId) == null) {
            throw ApiException.notFound("Collection centre not found.");
        }
    }
}
