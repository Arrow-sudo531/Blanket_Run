package com.warmmesh.handler;

import com.warmmesh.config.AppContext;
import com.warmmesh.dto.AdjustInventoryRequest;
import com.warmmesh.dto.CancelSupplyRequest;
import com.warmmesh.dto.ConfirmPickupRequest;
import com.warmmesh.dto.ConfirmReceiptRequest;
import com.warmmesh.dto.ConfirmReturnRequest;
import com.warmmesh.dto.CreateCentreRequest;
import com.warmmesh.dto.CreateDeliveryRequest;
import com.warmmesh.dto.CreateSupplyRequests;
import com.warmmesh.dto.DecideApplicationRequest;
import com.warmmesh.dto.DeviceRequest;
import com.warmmesh.dto.LinkManagerRequest;
import com.warmmesh.dto.Page;
import com.warmmesh.dto.ProposeReallocationRequest;
import com.warmmesh.dto.ReasonRequest;
import com.warmmesh.dto.RegisterDonationRequest;
import com.warmmesh.dto.RegisterVolunteerRequest;
import com.warmmesh.dto.ReportDiscrepancyRequest;
import com.warmmesh.dto.ReportDisruptionRequest;
import com.warmmesh.dto.ReportLowerNeedRequest;
import com.warmmesh.dto.ResolveDiscrepancyRequest;
import com.warmmesh.dto.SubmitApplicationRequest;
import com.warmmesh.dto.UpdateCentreRequest;
import com.warmmesh.dto.UpdateDeliveryRequest;
import com.warmmesh.dto.UpdateOccupancyRequest;
import com.warmmesh.dto.UpdateOwnVolunteerRequest;
import com.warmmesh.dto.UpdateShelterRequest;
import com.warmmesh.dto.UpdateShelterStockRequest;
import com.warmmesh.dto.UpdateSupplyRequest;
import com.warmmesh.dto.UpdateVolunteerRequest;
import com.warmmesh.dto.UploadDocumentRequest;
import com.warmmesh.dto.ValidateCodeRequest;
import com.warmmesh.dto.VersionedRequest;
import com.warmmesh.dto.VolunteerApplicationRequest;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.ApplicationStatus;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.DeliveryStatus;
import com.warmmesh.model.Discrepancy;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.ReallocationPlan;
import com.warmmesh.model.RequestStatus;
import com.warmmesh.model.Role;
import com.warmmesh.model.ShelterStatus;
import com.warmmesh.model.ShelterType;
import com.warmmesh.model.UrgencyLevel;
import com.warmmesh.model.UserProfile;
import com.warmmesh.model.VolunteerApproval;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.DeliveryReceiptRepository;
import com.warmmesh.repository.DeliveryRepository;
import com.warmmesh.repository.DonationRepository;
import com.warmmesh.repository.ShelterRequestRepository;
import com.warmmesh.service.InventoryService.Availability;
import com.warmmesh.util.Timestamps;
import com.warmmesh.util.Validator;

import java.time.format.DateTimeParseException;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The endpoint table, and the only place that says which role may do what. Literal paths come
 * before parameterised ones. ContractTest keeps it in step with openapi.yaml and template.yaml.
 */
public final class Routes {

    private static final Set<Role> ADMIN = Set.of(Role.ADMIN);
    /** Services limit shelter managers further, to the shelter in their own profile. */
    private static final Set<Role> SHELTER = Set.of(Role.SHELTER);
    private static final Set<Role> ADMIN_OR_SHELTER = Set.of(Role.ADMIN, Role.SHELTER);
    /** Services limit volunteers further, to their own record, their own deliveries and open orders. */
    private static final Set<Role> VOLUNTEER = Set.of(Role.VOLUNTEER);
    private static final Set<Role> ADMIN_OR_VOLUNTEER = Set.of(Role.ADMIN, Role.VOLUNTEER);
    private static final Set<Role> ANY_ROLE = EnumSet.allOf(Role.class);
    /** Anybody with a sign-in account. These routes see only what is the caller's own. */
    private static final Set<Role> SIGNED_IN = Set.of();

    private Routes() {
    }

    /** @param shelterId the shelter a SHELTER user manages; null for other roles */
    record Me(String userId, String name, String email, Role role, String organizationId, String shelterId) {
    }

    public static List<Route> all(AppContext app) {
        return List.of(
                new Route("GET", "/health", null, r -> Response.ok(Map.of(
                        "status", "ok", "service", "warmmesh-api", "stage", app.config().stage()))),
                new Route("GET", "/me", ANY_ROLE, r -> Response.ok(me(r.user()))),

                new Route("GET", "/centres", ADMIN, r -> Response.ok(app.centres().list(
                        r.user(), r.query("status", CentreStatus.class), r.limit(), r.query("cursor")))),
                new Route("POST", "/centres", ADMIN, r -> Response.created(app.centres().create(
                        r.user(), r.body(CreateCentreRequest.class), r.idempotencyKey()))),
                new Route("GET", "/centres/{id}", ADMIN, r -> Response.ok(app.centres().get(
                        r.user(), r.path("id")))),
                new Route("PATCH", "/centres/{id}", ADMIN, r -> Response.ok(app.centres().update(
                        r.user(), r.path("id"), r.body(UpdateCentreRequest.class)))),

                new Route("GET", "/inventory", ADMIN, r -> Response.ok(new Page<>(app.inventory().list(
                        r.user(), r.query("centreId"), r.query("itemType", ItemType.class),
                        r.query("availability", Availability.class)), null))),
                new Route("GET", "/inventory/summary", ADMIN, r -> Response.ok(app.inventory().summary(r.user()))),
                new Route("POST", "/inventory/adjustments", ADMIN, r -> Response.created(app.inventory().adjust(
                        r.user(), r.body(AdjustInventoryRequest.class), r.idempotencyKey()))),
                new Route("GET", "/inventory/{centreId}", ADMIN, r -> Response.ok(app.inventory().forCentre(
                        r.user(), r.path("centreId")))),

                new Route("POST", "/donations", ADMIN, r -> Response.created(app.donations().register(
                        r.user(), r.body(RegisterDonationRequest.class), r.idempotencyKey()))),
                new Route("GET", "/donations", ADMIN, r -> Response.ok(app.donations().list(
                        r.user(), donationFilter(r), r.limit(), r.query("cursor")))),
                new Route("GET", "/donations/{id}", ADMIN, r -> Response.ok(app.donations().get(
                        r.user(), r.path("id")))),

                new Route("GET", "/audit-events", ADMIN, r -> Response.ok(app.audit().list(
                        r.user(), auditFilter(r, r.query("entityId"), null), r.limit(), r.query("cursor")))),

                new Route("GET", "/shelters", ADMIN, r -> Response.ok(app.shelters().list(
                        r.user(), r.query("status", ShelterStatus.class), r.query("shelterType", ShelterType.class),
                        r.limit(), r.query("cursor")))),
                new Route("GET", "/shelters/summary", ADMIN, r -> Response.ok(app.shelters().summary(r.user()))),
                new Route("GET", "/shelters/{shelterId}", ADMIN_OR_SHELTER, r -> Response.ok(app.shelters().get(
                        r.user(), r.path("shelterId")))),
                new Route("PATCH", "/shelters/{shelterId}", ADMIN_OR_SHELTER, r -> Response.ok(
                        app.shelters().update(r.caller(), r.path("shelterId"), r.body(UpdateShelterRequest.class)))),
                new Route("PATCH", "/shelters/{shelterId}/occupancy", ADMIN_OR_SHELTER, r -> Response.ok(
                        app.shelters().reportOccupancy(
                                r.caller(), r.path("shelterId"), r.body(UpdateOccupancyRequest.class)))),
                new Route("GET", "/shelters/{shelterId}/stock", ADMIN_OR_SHELTER, r -> Response.ok(
                        app.shelters().stock(r.user(), r.path("shelterId")))),
                new Route("PATCH", "/shelters/{shelterId}/stock", ADMIN_OR_SHELTER, r -> Response.ok(
                        app.shelters().reportStock(
                                r.caller(), r.path("shelterId"), r.body(UpdateShelterStockRequest.class)))),
                new Route("GET", "/shelters/{shelterId}/history", ADMIN_OR_SHELTER, r -> Response.ok(
                        app.audit().listForShelter(r.user(), auditFilter(r, null, r.path("shelterId")),
                                r.limit(), r.query("cursor")))),

                new Route("GET", "/application", SIGNED_IN, r -> Response.ok(app.applications().mine(r.subject()))),
                new Route("POST", "/application", SIGNED_IN, r -> Response.ok(app.applications().submit(
                        r.subject(), r.body(SubmitApplicationRequest.class), r.id()))),
                new Route("POST", "/application/documents", SIGNED_IN, r -> Response.ok(app.applications().upload(
                        r.subject(), r.body(UploadDocumentRequest.class)))),
                new Route("GET", "/shelter-applications", ADMIN, r -> Response.ok(app.applications().list(
                        r.user(), r.query("status", ApplicationStatus.class), r.limit(), r.query("cursor")))),
                new Route("GET", "/shelter-applications/{applicantId}", ADMIN, r -> Response.ok(
                        app.applications().get(r.user(), r.path("applicantId")))),
                new Route("POST", "/shelter-applications/{applicantId}/decision", ADMIN, r -> Response.ok(
                        app.applications().decide(r.caller(), r.path("applicantId"),
                                r.body(DecideApplicationRequest.class)))),

                new Route("GET", "/shelter-managers", ADMIN, r -> Response.ok(app.shelterManagers().list(r.user()))),
                new Route("PATCH", "/shelter-managers/{userId}", ADMIN, r -> Response.ok(
                        app.shelterManagers().link(r.caller(), r.path("userId"), r.body(LinkManagerRequest.class)))),

                new Route("GET", "/requests", ADMIN_OR_SHELTER, r -> Response.ok(app.shelterRequests().list(
                        r.user(), requestFilter(r), r.limit(), r.query("cursor")))),
                new Route("POST", "/requests", ADMIN_OR_SHELTER, r -> Response.created(app.shelterRequests().create(
                        r.caller(), r.body(CreateSupplyRequests.class), r.idempotencyKey()))),
                new Route("GET", "/requests/summary", ADMIN_OR_SHELTER, r -> Response.ok(
                        app.shelterRequests().summary(r.user()))),
                new Route("GET", "/requests/{requestId}", ADMIN_OR_SHELTER, r -> Response.ok(
                        app.shelterRequests().get(r.user(), r.path("requestId")))),
                new Route("PATCH", "/requests/{requestId}", ADMIN_OR_SHELTER, r -> Response.ok(
                        app.shelterRequests().update(
                                r.caller(), r.path("requestId"), r.body(UpdateSupplyRequest.class)))),
                new Route("POST", "/requests/{requestId}/cancel", ADMIN_OR_SHELTER, r -> Response.done(
                        app.shelterRequests().cancel(r.caller(), r.path("requestId"),
                                r.body(CancelSupplyRequest.class), r.idempotencyKey()))),
                new Route("GET", "/requests/{requestId}/history", ADMIN_OR_SHELTER, r -> Response.ok(
                        app.shelterRequests().history(
                                r.user(), r.path("requestId"), r.limit(), r.query("cursor")))),

                new Route("POST", "/requests/{requestId}/report-lower-need", ADMIN_OR_SHELTER, r -> Response.done(
                        app.deliveries().reportLowerNeed(r.caller(), r.path("requestId"),
                                r.body(ReportLowerNeedRequest.class), r.idempotencyKey()))),

                new Route("GET", "/demand/overview", ADMIN, r -> Response.ok(app.demand().overview(r.user()))),

                new Route("GET", "/dispatch/summary", ADMIN, r -> Response.ok(app.dispatch().summary(r.user()))),

                new Route("GET", "/deliveries", ADMIN, r -> Response.ok(app.deliveries().list(
                        r.user(), deliveryFilter(r), r.limit(), r.query("cursor")))),
                new Route("POST", "/deliveries", ADMIN, r -> Response.created(app.deliveries().create(
                        r.caller(), r.body(CreateDeliveryRequest.class), r.idempotencyKey()))),
                new Route("GET", "/deliveries/available", VOLUNTEER, r -> Response.ok(app.deliveries().available(
                        r.user(), r.limit(), r.query("cursor")))),
                new Route("GET", "/deliveries/mine", VOLUNTEER, r -> Response.ok(app.deliveries().mine(
                        r.user(), r.limit(), r.query("cursor")))),
                new Route("GET", "/deliveries/{deliveryId}", ADMIN_OR_VOLUNTEER, r -> Response.ok(
                        app.deliveries().get(r.user(), r.path("deliveryId")))),
                new Route("PATCH", "/deliveries/{deliveryId}", ADMIN, r -> Response.ok(app.deliveries().update(
                        r.caller(), r.path("deliveryId"), r.body(UpdateDeliveryRequest.class)))),
                new Route("GET", "/deliveries/{deliveryId}/history", ADMIN, r -> Response.ok(app.deliveries().history(
                        r.user(), r.path("deliveryId"), r.limit(), r.query("cursor")))),
                new Route("POST", "/deliveries/{deliveryId}/claim", VOLUNTEER, r -> Response.done(
                        app.deliveries().claim(r.caller(), r.path("deliveryId"),
                                r.body(VersionedRequest.class), r.idempotencyKey()))),
                new Route("POST", "/deliveries/{deliveryId}/confirm-pickup", ADMIN, r -> Response.done(
                        app.deliveries().confirmPickup(r.caller(), r.path("deliveryId"),
                                r.body(ConfirmPickupRequest.class), r.idempotencyKey()))),
                new Route("POST", "/deliveries/{deliveryId}/arrived", VOLUNTEER, r -> Response.done(
                        app.deliveries().arrived(r.caller(), r.path("deliveryId"),
                                r.body(VersionedRequest.class), r.idempotencyKey()))),
                new Route("POST", "/deliveries/{deliveryId}/report-disruption", ADMIN_OR_VOLUNTEER, r -> Response.done(
                        app.deliveries().reportDisruption(r.caller(), r.path("deliveryId"),
                                r.body(ReportDisruptionRequest.class), r.idempotencyKey()))),
                new Route("POST", "/deliveries/{deliveryId}/cancel", ADMIN_OR_VOLUNTEER, r -> Response.done(
                        app.deliveries().cancel(r.caller(), r.path("deliveryId"),
                                r.body(ReasonRequest.class), r.idempotencyKey()))),
                new Route("POST", "/deliveries/{deliveryId}/resolve", ADMIN, r -> Response.done(
                        app.deliveries().resolve(r.caller(), r.path("deliveryId"),
                                r.body(ReasonRequest.class), r.idempotencyKey()))),
                new Route("POST", "/deliveries/{deliveryId}/confirm-return", ADMIN, r -> Response.done(
                        app.deliveries().confirmReturn(r.caller(), r.path("deliveryId"),
                                r.body(ConfirmReturnRequest.class), r.idempotencyKey()))),

                new Route("POST", "/deliveries/{deliveryId}/qr-token", VOLUNTEER, r -> Response.ok(
                        app.verification().issue(r.user(), r.path("deliveryId")))),
                new Route("GET", "/deliveries/{deliveryId}/receipt", ADMIN_OR_VOLUNTEER, r -> Response.ok(
                        app.verification().receipt(r.user(), r.path("deliveryId")))),
                // Only the receiving shelter can confirm. Administrators can watch, and resolve a different count.
                new Route("POST", "/verification/validate", SHELTER, r -> Response.ok(app.verification().validate(
                        r.user(), r.body(ValidateCodeRequest.class).verificationCode()))),
                new Route("POST", "/verification/confirm", SHELTER, r -> Response.created(app.verification().confirm(
                        r.caller(), r.body(ConfirmReceiptRequest.class), r.idempotencyKey()))),
                new Route("GET", "/verification/summary", ADMIN, r -> Response.ok(
                        app.verification().summary(r.user()))),
                new Route("GET", "/verification/receipts", ADMIN_OR_SHELTER, r -> Response.ok(
                        app.verification().receipts(r.user(), receiptFilter(r), r.limit(), r.query("cursor")))),
                new Route("GET", "/verification/receipts/{deliveryId}", ADMIN_OR_SHELTER, r -> Response.ok(
                        app.verification().receipt(r.user(), r.path("deliveryId")))),
                new Route("POST", "/verification/discrepancies", SHELTER, r -> Response.created(
                        app.discrepancies().report(r.caller(), r.body(ReportDiscrepancyRequest.class),
                                r.idempotencyKey()))),
                new Route("GET", "/verification/discrepancies", ADMIN, r -> Response.ok(app.discrepancies().list(
                        r.user(), r.query("status", Discrepancy.Status.class), r.query("deliveryId"), r.limit(),
                        r.query("cursor")))),
                new Route("GET", "/verification/discrepancies/{discrepancyId}", ADMIN, r -> Response.ok(
                        app.discrepancies().get(r.user(), r.path("discrepancyId")))),
                new Route("PATCH", "/verification/discrepancies/{discrepancyId}", ADMIN, r -> Response.ok(
                        app.discrepancies().resolve(r.caller(), r.path("discrepancyId"),
                                r.body(ResolveDiscrepancyRequest.class)))),
                new Route("GET", "/volunteers", ADMIN, r -> Response.ok(app.volunteers().list(
                        r.user(), r.query("approvalStatus", VolunteerApproval.class), r.limit(), r.query("cursor")))),
                new Route("POST", "/volunteers", ADMIN, r -> Response.created(app.volunteers().register(
                        r.caller(), r.body(RegisterVolunteerRequest.class), r.idempotencyKey()))),
                new Route("GET", "/volunteers/me", VOLUNTEER, r -> Response.ok(app.volunteers().mine(r.user()))),
                new Route("PATCH", "/volunteers/me", VOLUNTEER, r -> Response.ok(app.volunteers().updateMine(
                        r.caller(), r.body(UpdateOwnVolunteerRequest.class)))),
                new Route("GET", "/volunteers/{volunteerId}", ADMIN, r -> Response.ok(app.volunteers().get(
                        r.user(), r.path("volunteerId")))),
                new Route("PATCH", "/volunteers/{volunteerId}", ADMIN, r -> Response.ok(app.volunteers().update(
                        r.caller(), r.path("volunteerId"), r.body(UpdateVolunteerRequest.class)))),

                new Route("GET", "/volunteer-application", SIGNED_IN, r -> Response.ok(
                        app.volunteers().application(r.subject()))),
                new Route("POST", "/volunteer-application", SIGNED_IN, r -> Response.ok(app.volunteers().apply(
                        r.subject(), r.body(VolunteerApplicationRequest.class), r.id()))),
                new Route("POST", "/devices", SIGNED_IN, r -> Response.ok(app.devices().register(
                        r.subject(), r.body(DeviceRequest.class)))),
                new Route("POST", "/devices/remove", SIGNED_IN, r -> Response.ok(app.devices().remove(
                        r.subject(), r.body(DeviceRequest.class)))),

                new Route("GET", "/reallocation-plans", ADMIN, r -> Response.ok(app.reallocations().list(
                        r.user(), r.query("deliveryId"), r.query("status", ReallocationPlan.Status.class),
                        r.limit(), r.query("cursor")))),
                new Route("POST", "/reallocation-plans", ADMIN, r -> Response.created(app.reallocations().propose(
                        r.caller(), r.body(ProposeReallocationRequest.class), r.idempotencyKey()))),
                new Route("GET", "/reallocation-plans/{planId}", ADMIN_OR_VOLUNTEER, r -> Response.ok(
                        app.reallocations().get(r.user(), r.path("planId")))),
                new Route("POST", "/reallocation-plans/{planId}/accept", VOLUNTEER, r -> Response.done(
                        app.reallocations().accept(r.caller(), r.path("planId"),
                                r.body(VersionedRequest.class), r.idempotencyKey()))),
                new Route("POST", "/reallocation-plans/{planId}/decline", VOLUNTEER, r -> Response.done(
                        app.reallocations().decline(r.caller(), r.path("planId"),
                                r.body(ReasonRequest.class), r.idempotencyKey()))),
                new Route("POST", "/reallocation-plans/{planId}/withdraw", ADMIN, r -> Response.done(
                        app.reallocations().withdraw(r.caller(), r.path("planId"),
                                r.body(VersionedRequest.class), r.idempotencyKey()))));
    }

    private static Me me(UserProfile user) {
        return new Me(user.userId(), user.name(), user.email(), user.role(), user.organizationId(),
                user.shelterId());
    }

    private enum Order {
        asc,
        desc
    }

    private static DonationRepository.Filter donationFilter(Request r) {
        Validator v = new Validator();
        String from = r.query("from");
        String to = r.query("to");
        if (from != null) {
            v.date("from", from);
        }
        if (to != null) {
            v.date("to", to);
        }
        v.throwIfInvalid();
        requireOrdered(from, to);
        return new DonationRepository.Filter(r.query("centreId"), r.query("itemType", ItemType.class),
                from, to, r.query("order", Order.class) == Order.asc);
    }

    private static ShelterRequestRepository.Filter requestFilter(Request r) {
        String from = timestamp(r, "from");
        String to = timestamp(r, "to");
        requireOrdered(from, to);
        return new ShelterRequestRepository.Filter(r.query("shelterId"), r.query("status", RequestStatus.class),
                r.query("itemType", ItemType.class), r.query("urgency", UrgencyLevel.class), from, to);
    }

    private static DeliveryRepository.Filter deliveryFilter(Request r) {
        String from = timestamp(r, "from");
        String to = timestamp(r, "to");
        requireOrdered(from, to);
        return new DeliveryRepository.Filter(r.query("status", DeliveryStatus.class), r.query("centreId"),
                r.query("shelterId"), r.query("requestId"), r.query("volunteerId"),
                r.query("itemType", ItemType.class), r.query("priority", UrgencyLevel.class), from, to);
    }

    private static DeliveryReceiptRepository.Filter receiptFilter(Request r) {
        String from = timestamp(r, "from");
        String to = timestamp(r, "to");
        requireOrdered(from, to);
        return new DeliveryReceiptRepository.Filter(r.query("shelterId"), r.query("volunteerId"),
                r.query("centreId"), r.query("itemType", ItemType.class), from, to);
    }

    private static AuditRepository.Filter auditFilter(Request r, String entityId, String shelterId) {
        String from = timestamp(r, "from");
        String to = timestamp(r, "to");
        requireOrdered(from, to);
        return new AuditRepository.Filter(r.queryAll("entityType", EntityType.class), entityId, shelterId,
                r.query("action", AuditAction.class), from, to);
    }

    private static void requireOrdered(String from, String to) {
        if (from != null && to != null && from.compareTo(to) > 0) {
            throw ApiException.validation(Map.of("to", "Must not be before the start."));
        }
    }

    private static String timestamp(Request r, String name) {
        String value = r.query(name);
        try {
            return value == null ? null : Timestamps.normalize(value);
        } catch (DateTimeParseException e) {
            throw ApiException.validation(Map.of(name, "Must be a UTC date and time, such as 2026-01-31T00:00:00Z."));
        }
    }
}
