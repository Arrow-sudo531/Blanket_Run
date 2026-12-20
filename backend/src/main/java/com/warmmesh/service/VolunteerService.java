package com.warmmesh.service;

import com.warmmesh.dto.Page;
import com.warmmesh.dto.RegisterVolunteerRequest;
import com.warmmesh.dto.UpdateOwnVolunteerRequest;
import com.warmmesh.dto.UpdateVolunteerRequest;
import com.warmmesh.dto.VolunteerApplicantResponse;
import com.warmmesh.dto.VolunteerApplicationRequest;
import com.warmmesh.dto.VolunteerResponse;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.AuditEvent;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.Role;
import com.warmmesh.model.UserProfile;
import com.warmmesh.model.Volunteer;
import com.warmmesh.model.VolunteerApproval;
import com.warmmesh.model.VolunteerAvailability;
import com.warmmesh.repository.UserRepository;
import com.warmmesh.repository.VolunteerRepository;
import com.warmmesh.service.DispatchStore.Step;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import static com.warmmesh.service.Changes.or;

/**
 * Volunteers apply in their app, or administrators register them. Either way an administrator approves
 * them, and an applicant has no role, and so no access, until then. Nobody can give themselves the role.
 */
public final class VolunteerService {

    private final DispatchStore store;
    private final UserRepository users;
    private final AccountDirectory accounts;
    private final String signupOrganizationId;

    /** @param signupOrganizationId the organization that reviews applications; blank when sign-up is closed */
    public VolunteerService(DispatchStore store, UserRepository users, AccountDirectory accounts,
                            String signupOrganizationId) {
        this.store = store;
        this.users = users;
        this.accounts = accounts;
        this.signupOrganizationId = signupOrganizationId;
    }

    /** What anybody who is signed in can see about their own application. */
    public VolunteerApplicantResponse application(String userId) {
        AccountDirectory.Account account = accounts.find(userId);
        Volunteer volunteer = own(userId);
        return new VolunteerApplicantResponse(account.name(), account.email(), !signupOrganizationId.isBlank(),
                volunteer == null ? null : VolunteerResponse.of(volunteer));
    }

    /** Applies, or changes an application that was not approved, which then waits for approval again. */
    public VolunteerApplicantResponse apply(String userId, VolunteerApplicationRequest body, String correlationId) {
        Validator v = new Validator();
        String contact = v.phone("contactNumber", body.contactNumber());
        v.required("vehicleType", body.vehicleType());
        capacity(v, body.carryingCapacity());
        String area = v.text("serviceArea", body.serviceArea(), 2, 200);
        v.throwIfInvalid();
        if (users.find(userId) != null) {
            throw ApiException.conflict("ACCOUNT_ACTIVE", "This account already has access to WarmMesh.");
        }
        if (signupOrganizationId.isBlank()) {
            throw ApiException.forbidden("SIGN_UP_CLOSED", "New volunteers cannot apply at the moment.");
        }
        AccountDirectory.Account account = accounts.find(userId);
        store.run(null, null, null, eventId -> {
            Volunteer before = own(userId);
            Changes.requireVersion(body.version(), before == null ? 0 : before.version());
            String now = store.now();
            Volunteer after = new Volunteer(VolunteerRepository.idOf(userId), signupOrganizationId, userId,
                    account.name(), account.email(), contact, body.vehicleType(), body.carryingCapacity(), area,
                    VolunteerAvailability.AVAILABLE, VolunteerApproval.PENDING, List.of(),
                    before == null ? now : before.createdAt(), now, body.version() + 1);
            // Names the applicant in the history. It is never stored as a profile.
            Caller applicant = new Caller(profile(after, now), correlationId);
            return new Step<>(after, List.of(before == null ? store.volunteers().create(after)
                    : store.volunteers().update(after, before.version())),
                    event(eventId, applicant, AuditAction.VOLUNTEER_APPLIED, after,
                            Map.of("vehicleType", after.vehicleType(), "carryingCapacity", after.carryingCapacity()),
                            now));
        });
        return application(userId);
    }

    private Volunteer own(String userId) {
        String id = VolunteerRepository.idOf(userId);
        return store.volunteers().findAll(List.of(id)).get(id);
    }

    private static UserProfile profile(Volunteer v, String now) {
        return new UserProfile(v.userId(), v.name(), v.email(), Role.VOLUNTEER, v.organizationId(), null, now);
    }

    /** A null status means "any"; a filtered page may hold fewer than {@code limit} volunteers. */
    public Page<VolunteerResponse> list(UserProfile actor, VolunteerApproval status, int limit, String cursor) {
        Page<Volunteer> page = store.volunteers().page(actor.organizationId(), limit, cursor);
        return new Page<>(page.items().stream().filter(v -> status == null || v.approvalStatus() == status)
                .map(VolunteerResponse::of).toList(), page.nextCursor());
    }

    public VolunteerResponse get(UserProfile actor, String volunteerId) {
        return VolunteerResponse.of(require(actor, volunteerId));
    }

    public VolunteerResponse mine(UserProfile user) {
        return VolunteerResponse.of(store.volunteer(user));
    }

    /** Gives a sign-in account that has no access yet the VOLUNTEER role in the caller's organization. */
    public Created<VolunteerResponse> register(Caller caller, RegisterVolunteerRequest body, IdempotencyKey key) {
        UserProfile actor = caller.user();
        Validator v = new Validator();
        String email = v.email("email", body.email());
        String contact = v.phone("contactNumber", body.contactNumber());
        v.required("vehicleType", body.vehicleType());
        capacity(v, body.carryingCapacity());
        String area = v.optionalText("serviceArea", body.serviceArea(), 200);
        v.throwIfInvalid();
        AccountDirectory.Account account = accounts.findByEmail(email);
        if (account == null) {
            throw ApiException.validation(Map.of("email",
                    "No confirmed sign-in account has this email. The volunteer has to create one first."));
        }
        String volunteerId = VolunteerRepository.idOf(account.userId());
        Created<Volunteer> created = store.run(key, Ids.fingerprint("registerVolunteer", body),
                () -> require(actor, volunteerId), eventId -> {
            String now = store.now();
            UserProfile profile = users.find(account.userId());
            if (profile != null && (profile.role() != Role.VOLUNTEER
                    || !profile.organizationId().equals(actor.organizationId()))) {
                throw ApiException.conflict("ACCOUNT_IN_USE", "This account already has another role.");
            }
            Volunteer existing = own(account.userId());
            if (existing != null) {
                throw existing.organizationId().equals(actor.organizationId())
                        ? ApiException.conflict("ALREADY_REGISTERED",
                                "This volunteer is already registered, or has applied. Find them in the list.")
                        : ApiException.conflict("ACCOUNT_IN_USE", "This account is in use by another organization.");
            }
            Volunteer volunteer = new Volunteer(volunteerId, actor.organizationId(), account.userId(), account.name(),
                    account.email(), contact, body.vehicleType(), body.carryingCapacity(), area,
                    VolunteerAvailability.AVAILABLE, or(body.approvalStatus(), VolunteerApproval.PENDING), List.of(),
                    now, now, 1);
            List<TransactWriteItem> writes = new ArrayList<>(List.of(store.volunteers().create(volunteer)));
            if (profile == null) {
                writes.add(users.createVolunteer(profile(volunteer, now)));
            }
            // Harmless if the transaction then fails: without a profile, the group grants nothing.
            accounts.grant(account.userId(), Role.VOLUNTEER);
            return new Step<>(volunteer, writes, event(eventId, caller, AuditAction.VOLUNTEER_REGISTERED, volunteer,
                    Map.of("approvalStatus", volunteer.approvalStatus(), "vehicleType", volunteer.vehicleType(),
                            "carryingCapacity", volunteer.carryingCapacity()), now));
        });
        return new Created<>(VolunteerResponse.of(created.value()), created.replayed());
    }

    public VolunteerResponse update(Caller caller, String volunteerId, UpdateVolunteerRequest body) {
        return change(caller, () -> require(caller.user(), volunteerId), body);
    }

    public VolunteerResponse updateMine(Caller caller, UpdateOwnVolunteerRequest body) {
        return change(caller, () -> store.volunteer(caller.user()), new UpdateVolunteerRequest(
                body.contactNumber(), null, null, body.serviceArea(), body.availability(), null, body.version()));
    }

    private VolunteerResponse change(Caller caller, Supplier<Volunteer> load, UpdateVolunteerRequest body) {
        return VolunteerResponse.of(store.run(null, null, null, eventId -> {
            Volunteer before = load.get();
            Validator v = new Validator();
            String contact = v.phone("contactNumber", or(body.contactNumber(), before.contactNumber()));
            String area = v.optionalText("serviceArea", or(body.serviceArea(), before.serviceArea()), 200);
            if (body.carryingCapacity() != null) {
                capacity(v, body.carryingCapacity());
            }
            v.throwIfInvalid();
            Changes.requireVersion(body.version(), before.version());
            VolunteerApproval approval = or(body.approvalStatus(), before.approvalStatus());
            if (approval != VolunteerApproval.APPROVED && !before.activeDeliveryIds().isEmpty()) {
                throw ApiException.conflict("VOLUNTEER_BUSY",
                        "This volunteer has a delivery under way. Cancel, return or finish it first.");
            }
            String now = store.now();
            Volunteer after = new Volunteer(before.volunteerId(), before.organizationId(), before.userId(),
                    before.name(), before.email(), contact, or(body.vehicleType(), before.vehicleType()),
                    body.carryingCapacity() == null ? before.carryingCapacity() : body.carryingCapacity(), area,
                    or(body.availability(), before.availability()), approval, before.activeDeliveryIds(),
                    before.createdAt(), now, before.version() + 1);
            Changes changes = new Changes()
                    .compareRedacted("contactNumber", before.contactNumber(), after.contactNumber())
                    .compare("vehicleType", before.vehicleType(), after.vehicleType())
                    .compare("carryingCapacity", before.carryingCapacity(), after.carryingCapacity())
                    .compare("serviceArea", before.serviceArea(), after.serviceArea())
                    .compare("availability", before.availability(), after.availability())
                    .compare("approvalStatus", before.approvalStatus(), after.approvalStatus());
            if (changes.isEmpty()) {
                return new Step<Volunteer>(before, List.of(), null);
            }
            List<TransactWriteItem> writes = new ArrayList<>(List.of(
                    store.volunteers().update(after, before.version())));
            if (approval == VolunteerApproval.APPROVED && before.approvalStatus() != approval) {
                giveRole(writes, after, now);
            }
            return new Step<>(after, writes, event(eventId, caller, AuditAction.VOLUNTEER_UPDATED, after,
                    Map.of("changes", changes.toMap()), now));
        }).value());
    }

    /** Somebody who applied has no profile until they are approved. */
    private void giveRole(List<TransactWriteItem> writes, Volunteer volunteer, String now) {
        UserProfile profile = users.find(volunteer.userId());
        if (profile == null) {
            writes.add(users.createVolunteer(profile(volunteer, now)));
        } else if (profile.role() != Role.VOLUNTEER
                || !profile.organizationId().equals(volunteer.organizationId())) {
            throw ApiException.conflict("ACCOUNT_IN_USE", "This account already has another role.");
        }
        // Harmless if the transaction then fails: without a profile, the group grants nothing.
        accounts.grant(volunteer.userId(), Role.VOLUNTEER);
    }

    private Volunteer require(UserProfile actor, String volunteerId) {
        Volunteer volunteer = store.volunteers().find(actor.organizationId(), volunteerId);
        if (volunteer == null) {
            throw ApiException.notFound("Volunteer not found.");
        }
        return volunteer;
    }

    private static void capacity(Validator v, Integer value) {
        v.range("carryingCapacity", value, 1, 100_000, "Must be a whole number from 1 to 100,000.");
    }

    private static AuditEvent event(String eventId, Caller caller, AuditAction action, Volunteer volunteer,
                                    Map<String, Object> more, String now) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("volunteerName", volunteer.name());
        details.putAll(more);
        return new AuditEvent(eventId, volunteer.organizationId(), EntityType.VOLUNTEER, volunteer.volunteerId(),
                action, caller.user().userId(), caller.user().name(), details, now, null, caller.correlationId());
    }
}
