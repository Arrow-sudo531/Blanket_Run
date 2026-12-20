package com.warmmesh.service;

import com.warmmesh.dto.DiscrepancyResponse;
import com.warmmesh.dto.Page;
import com.warmmesh.dto.ReportDiscrepancyRequest;
import com.warmmesh.dto.ResolveDiscrepancyRequest;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.Delivery;
import com.warmmesh.model.DeliveryIssue;
import com.warmmesh.model.DeliveryStatus;
import com.warmmesh.model.Discrepancy;
import com.warmmesh.model.Discrepancy.Resolution;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.UserProfile;
import com.warmmesh.repository.VerificationTokenRepository;
import com.warmmesh.service.DispatchStore.Step;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * What happens when a shelter counts something else than expected. No stock moves because of a report.
 * Both ways to resolve one here lead back to a new code and a new count by the shelter: an
 * administrator can never complete a delivery.
 */
public final class DiscrepancyService {

    private final DispatchStore store;
    private final VerificationService verification;
    private final VerificationTokenRepository tokens;

    public DiscrepancyService(
            DispatchStore store, VerificationService verification, VerificationTokenRepository tokens) {
        this.store = store;
        this.verification = verification;
        this.tokens = tokens;
    }

    public Created<DiscrepancyResponse> report(Caller caller, ReportDiscrepancyRequest body, IdempotencyKey key) {
        UserProfile user = caller.user();
        Validator v = new Validator();
        v.range("reportedQuantity", body.reportedQuantity(), 0, 100_000, "Must be a whole number, 0 or more.");
        v.required("reason", body.reason());
        v.required("custody", body.custody());
        String condition = v.optionalText("condition", body.condition(), 500);
        String notes = v.optionalText("notes", body.notes(), 1000);
        v.throwIfInvalid();
        String id = key.deriveId("DSC");
        Created<Discrepancy> result = store.run(key, Ids.fingerprint("discrepancy", body),
                () -> require(user, id), eventId -> {
            VerificationService.Verifiable found = verification.check(user, body.verificationCode());
            Delivery before = found.delivery();
            Changes.requireVersion(body.expectedDeliveryVersion(), before.version());
            if (body.reportedQuantity() == before.quantity() && !body.reason().allowsExpectedQuantity()) {
                throw ApiException.validation(Map.of("reportedQuantity",
                        "This is the expected quantity. Confirm the delivery instead."));
            }
            String now = store.now();
            Shelter shelter = store.shelters().find(before.organizationId(), before.shelterId());
            Discrepancy report = new Discrepancy(id, before.organizationId(), before.deliveryId(), before.shelterId(),
                    shelter.name(), store.centres().find(before.organizationId(), before.centreId()).name(),
                    before.volunteerId(),
                    store.volunteers().find(before.organizationId(), before.volunteerId()).name(), before.itemType(),
                    before.quantity(), body.reportedQuantity(), body.reason(), condition, body.custody(), notes,
                    Discrepancy.Status.OPEN, user.userId(), user.name(), now, null, null, null, null, null, 1);
            Delivery after = before.with(now, d -> {
                d.status = DeliveryStatus.REQUIRES_REVIEW;
                d.openDiscrepancyId = id;
                // The volunteer reads this, so the manager is not named.
                d.issue = new DeliveryIssue(DeliveryIssue.Kind.RECEIPT_DISCREPANCY, report.reportedQuantity()
                        + " counted at the shelter instead of " + before.quantity() + ".", report.reportedQuantity(),
                        "The shelter", now);
            });
            return new Step<>(report, List.of(store.discrepancies().create(report),
                    store.deliveries().update(after, before.version()), tokens.revoke(found.token())),
                    store.event(eventId, caller, AuditAction.DISCREPANCY_REPORTED, after, Map.of("discrepancyId", id,
                            "reportedQuantity", report.reportedQuantity(), "reason", report.reason(),
                            "custody", report.custody()), now));
        });
        return new Created<>(view(user, result.value()), result.replayed());
    }

    /**
     * Lets the delivery be verified again. RECOUNT keeps its quantity. QUANTITY_CORRECTED lowers it to what
     * was counted: the missing items leave the stock as an adjustment, and the shelter needs them again.
     */
    public DiscrepancyResponse resolve(Caller caller, String discrepancyId, ResolveDiscrepancyRequest body) {
        UserProfile actor = caller.user();
        Validator v = new Validator();
        v.required("resolution", body.resolution());
        if (body.resolution() == Resolution.RETURNED || body.resolution() == Resolution.REASSIGNED) {
            v.reject("resolution", "Confirm the return, or propose a new destination, on the delivery itself.");
        }
        String details = v.text("details", body.details(), 5, 500);
        v.throwIfInvalid();
        Created<Discrepancy> result = store.run(null, null, null, eventId -> {
            Discrepancy before = require(actor, discrepancyId);
            Changes.requireVersion(body.version(), before.version());
            if (before.status() != Discrepancy.Status.OPEN) {
                throw ApiException.conflict("DISCREPANCY_RESOLVED", "This discrepancy has already been resolved.");
            }
            Delivery delivery = store.require(actor, before.deliveryId());
            DispatchStore.requireNoPlan(delivery);
            String now = store.now();
            boolean corrected = body.resolution() == Resolution.QUANTITY_CORRECTED;
            long missing = delivery.quantity() - before.reportedQuantity();
            if (corrected && before.reportedQuantity() == 0) {
                throw ApiException.conflict("CANNOT_CORRECT_QUANTITY",
                        "Nothing usable arrived. Confirm the return of the supplies on the delivery instead.");
            }
            if (corrected && missing <= 0) {
                throw ApiException.conflict("CANNOT_CORRECT_QUANTITY",
                        "Only missing items can be written off. Ask for a recount, or return the delivery.");
            }
            Delivery after = delivery.with(now, d -> {
                d.status = DeliveryStatus.AWAITING_VERIFICATION;
                d.issue = null;
                d.openDiscrepancyId = null;
                if (corrected) {
                    d.quantity = before.reportedQuantity();
                }
            });
            Discrepancy resolved = before.resolved(body.resolution(), details, actor, now);
            List<TransactWriteItem> writes = new ArrayList<>(List.of(
                    store.discrepancies().update(resolved, before.version()),
                    store.deliveries().update(after, delivery.version())));
            Map<String, Object> more = new LinkedHashMap<>(Map.of("discrepancyId", discrepancyId,
                    "resolution", body.resolution(), "reason", details));
            if (corrected) {
                writes.add(store.inventory().writeOff(delivery.centreId(), delivery.itemType(), missing, now));
                store.commitDemand(writes, caller,
                        store.shelters().find(delivery.organizationId(), delivery.shelterId()),
                        store.requests().find(delivery.organizationId(), delivery.requestId()), -missing,
                        delivery.deliveryId(), now);
                more.put("missing", missing);
            }
            return new Step<>(resolved, writes,
                    store.event(eventId, caller, AuditAction.DISCREPANCY_RESOLVED, after, more, now));
        });
        return view(actor, result.value());
    }

    public Page<DiscrepancyResponse> list(
            UserProfile actor, Discrepancy.Status status, String deliveryId, int limit, String cursor) {
        Page<Discrepancy> page =
                store.discrepancies().page(actor.organizationId(), status, deliveryId, limit, cursor);
        return new Page<>(page.items().stream().map(d -> view(actor, d)).toList(), page.nextCursor());
    }

    public DiscrepancyResponse get(UserProfile actor, String discrepancyId) {
        return view(actor, require(actor, discrepancyId));
    }

    private DiscrepancyResponse view(UserProfile user, Discrepancy d) {
        return DiscrepancyResponse.of(d,
                store.deliveries().find(user.organizationId(), d.deliveryId()).status());
    }

    private Discrepancy require(UserProfile user, String discrepancyId) {
        Discrepancy found = store.discrepancies().find(user.organizationId(), discrepancyId);
        if (found == null || !ShelterAccess.mayUse(user, found.shelterId())) {
            throw ApiException.notFound("Discrepancy not found.");
        }
        return found;
    }
}
