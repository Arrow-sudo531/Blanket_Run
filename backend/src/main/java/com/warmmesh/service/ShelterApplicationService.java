package com.warmmesh.service;

import com.warmmesh.dto.ApplicantResponse;
import com.warmmesh.dto.DecideApplicationRequest;
import com.warmmesh.dto.DocumentUploadResponse;
import com.warmmesh.dto.Page;
import com.warmmesh.dto.ShelterApplicationResponse;
import com.warmmesh.dto.SubmitApplicationRequest;
import com.warmmesh.dto.UploadDocumentRequest;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.ApplicationStatus;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.AuditEvent;
import com.warmmesh.model.DocumentKind;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.Role;
import com.warmmesh.model.ShelterApplication;
import com.warmmesh.model.UserProfile;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.DynamoGateway;
import com.warmmesh.repository.ShelterApplicationRepository;
import com.warmmesh.repository.UserRepository;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Timestamps;
import com.warmmesh.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;
import software.amazon.awssdk.services.dynamodb.model.TransactionCanceledException;

import java.time.Clock;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Sign-up for shelters. Anybody may create a sign-in account, but it has no user profile and so no
 * access. Approval creates the profile and the shelter in one transaction; nothing else does.
 */
public final class ShelterApplicationService {

    private static final long MAX_FILE_BYTES = 10 * 1024 * 1024;
    private static final int MAX_PHOTOS = 6;
    private static final Set<String> IMAGES = Set.of("image/jpeg", "image/png", "image/webp");
    private static final String PDF = "application/pdf";
    /** Also keeps path separators out of storage keys. */
    private static final Pattern DOCUMENT_ID = Pattern.compile("DOC-[0-9A-Z]{16}");

    private final DynamoGateway gateway;
    private final ShelterApplicationRepository applications;
    private final UserRepository users;
    private final ShelterService shelters;
    private final AuditRepository audit;
    private final DocumentStore documents;
    private final AccountDirectory accounts;
    private final String organizationId;
    private final Clock clock;

    /** @param organizationId the organization that reviews applications; blank when sign-up is closed */
    public ShelterApplicationService(DynamoGateway gateway, ShelterApplicationRepository applications,
                                     UserRepository users, ShelterService shelters, AuditRepository audit,
                                     DocumentStore documents, AccountDirectory accounts, String organizationId,
                                     Clock clock) {
        this.gateway = gateway;
        this.applications = applications;
        this.users = users;
        this.shelters = shelters;
        this.audit = audit;
        this.documents = documents;
        this.accounts = accounts;
        this.organizationId = organizationId;
        this.clock = clock;
    }

    public ApplicantResponse mine(String userId) {
        AccountDirectory.Account account = accounts.find(userId);
        ShelterApplication application = applications.find(userId);
        return new ApplicantResponse(account.name(), account.email(), !organizationId.isBlank(),
                application == null ? null : withDocuments(application));
    }

    /** Files wait in a holding area that empties itself, and are kept only once they are submitted. */
    public DocumentUploadResponse upload(String userId, UploadDocumentRequest request) {
        requireMayApply(userId);
        Validator v = new Validator();
        if (request.contentType() == null || !allowed(DocumentKind.ID_PROOF, request.contentType())) {
            v.reject("contentType", "Upload a JPEG, PNG, WebP or PDF file.");
        }
        v.range("size", request.size(), 1, MAX_FILE_BYTES, "The file must not be larger than 10 MB.");
        v.throwIfInvalid();
        String documentId = Ids.random("DOC");
        return new DocumentUploadResponse(documentId,
                documents.uploadUrl(pendingKey(userId, documentId), request.contentType(), request.size()));
    }

    /** The first application, or a new version of a rejected one. Repeating a submission changes nothing. */
    public ShelterApplicationResponse submit(String userId, SubmitApplicationRequest request, String correlationId) {
        requireMayApply(userId);
        ShelterApplication before = applications.find(userId);
        if (before != null && before.status() == ApplicationStatus.PENDING) {
            if (sameAs(before, request)) {
                return withDocuments(before);
            }
            throw ApiException.conflict("APPLICATION_PENDING",
                    "Your application is already waiting for review. You can change it only if it is rejected.");
        }
        Changes.requireVersion(request.version(), before == null ? 0 : before.version());

        AccountDirectory.Account account = accounts.find(userId);
        String now = Timestamps.now(clock);
        Validator v = new Validator();
        if (request.shelter() == null) {
            v.required("shelter", null);
        }
        List<ShelterApplication.Document> files = files(v, userId, before, request);
        v.throwIfInvalid();
        // Reports the same problems as a direct registration would. The writes are made on approval.
        UserProfile applicant = profile(userId, account.name(), account.email(), organizationId, null, now);
        shelters.prepare(new Caller(applicant, correlationId), request.shelter(), shelterIdOf(userId));

        Set<String> kept = before == null ? Set.of() : ids(before);
        files.stream().map(ShelterApplication.Document::documentId).filter(id -> !kept.contains(id))
                .forEach(id -> documents.copy(pendingKey(userId, id), keptKey(userId, id)));
        ShelterApplication after = new ShelterApplication(userId, organizationId, account.name(), account.email(),
                request.shelter(), files, ApplicationStatus.PENDING, null, now, null, null, null,
                request.version() + 1);
        try {
            gateway.transact(List.of(
                    applications.save(after, request.version()),
                    audit.append(event(after, AuditAction.APPLICATION_SUBMITTED, userId, account.name(),
                            Map.of("version", after.version()), now, correlationId), null)));
        } catch (TransactionCanceledException e) {
            throw DynamoGateway.conditionFailed(e, 0) ? Changes.stale() : e;
        }
        return withDocuments(after);
    }

    /** A null status means "any"; a filtered page may hold fewer than {@code limit} applications. */
    public Page<ShelterApplicationResponse> list(
            UserProfile actor, ApplicationStatus status, int limit, String cursor) {
        Page<ShelterApplication> page = applications.page(actor.organizationId(), limit, cursor);
        return new Page<>(page.items().stream().filter(a -> status == null || a.status() == status)
                .map(a -> ShelterApplicationResponse.of(a, d -> null)).toList(), page.nextCursor());
    }

    public ShelterApplicationResponse get(UserProfile actor, String userId) {
        return withDocuments(require(actor, userId));
    }

    public ShelterApplicationResponse decide(Caller caller, String userId, DecideApplicationRequest request) {
        ShelterApplication before = require(caller.user(), userId);
        Validator v = new Validator();
        v.required("decision", request.decision());
        boolean approve = request.decision() == DecideApplicationRequest.Decision.APPROVE;
        String reason = approve ? null : v.text("reason", request.reason(), 5, 500);
        v.throwIfInvalid();
        Changes.requireVersion(request.version(), before.version());
        if (before.status() != ApplicationStatus.PENDING) {
            throw ApiException.conflict("APPLICATION_DECIDED", "This application has already been decided.");
        }

        String now = Timestamps.now(clock);
        String shelterId = approve ? shelterIdOf(userId) : null;
        ShelterApplication after = new ShelterApplication(userId, before.organizationId(), before.applicantName(),
                before.applicantEmail(), before.shelter(), before.documents(),
                approve ? ApplicationStatus.APPROVED : ApplicationStatus.REJECTED, reason, before.submittedAt(),
                now, caller.user().name(), shelterId, before.version() + 1);
        List<TransactWriteItem> writes = new ArrayList<>();
        writes.add(applications.save(after, before.version()));
        if (approve) {
            UserProfile manager = profile(userId, before.applicantName(), before.applicantEmail(),
                    before.organizationId(), shelterId, now);
            writes.add(users.createManager(manager));
            writes.addAll(shelters.prepare(
                    new Caller(manager, caller.correlationId()), before.shelter(), shelterId));
            // Harmless if the transaction then fails: without a profile, the group grants nothing.
            accounts.grant(userId, Role.SHELTER);
        }
        writes.add(audit.append(event(after,
                approve ? AuditAction.APPLICATION_APPROVED : AuditAction.APPLICATION_REJECTED,
                caller.user().userId(), caller.user().name(), approve ? Map.of() : Map.of("reason", reason), now,
                caller.correlationId()), null));
        try {
            gateway.transact(writes);
        } catch (TransactionCanceledException e) {
            if (DynamoGateway.conditionFailed(e, 0)) {
                throw Changes.stale();
            }
            if (approve && DynamoGateway.conditionFailed(e, 1)) {
                throw alreadyActive();
            }
            throw e;
        }
        return withDocuments(after);
    }

    private void requireMayApply(String userId) {
        if (users.find(userId) != null) {
            throw alreadyActive();
        }
        if (organizationId.isBlank()) {
            throw ApiException.forbidden("SIGN_UP_CLOSED", "New shelters cannot sign up at the moment.");
        }
    }

    private static ApiException alreadyActive() {
        return ApiException.conflict("ACCOUNT_ACTIVE", "This account already has access to WarmMesh.");
    }

    private ShelterApplication require(UserProfile actor, String userId) {
        ShelterApplication application = applications.find(actor.organizationId(), userId);
        if (application == null) {
            throw ApiException.notFound("Application not found.");
        }
        return application;
    }

    /** Looks every file up in the applicant's own folder; types come from storage, not from the request. */
    private List<ShelterApplication.Document> files(
            Validator v, String userId, ShelterApplication before, SubmitApplicationRequest request) {
        List<SubmitApplicationRequest.Document> sent = request.documents() == null ? List.of() : request.documents();
        require(v, sent, DocumentKind.SHELTER_PHOTO, 1, MAX_PHOTOS, "Add from 1 to " + MAX_PHOTOS + " photos.");
        require(v, sent, DocumentKind.ID_PROOF, 1, 1, "Add one identity document.");
        require(v, sent, DocumentKind.REGISTRATION_PROOF, 0, 1, "Add at most one registration document.");
        if (sent.stream().anyMatch(d -> d.kind() == null || d.documentId() == null
                || !DOCUMENT_ID.matcher(d.documentId()).matches())
                || sent.stream().map(SubmitApplicationRequest.Document::documentId).distinct().count() != sent.size()) {
            v.reject("documents", "Send each document once, with its ID and kind.");
        }
        v.throwIfInvalid();

        Map<String, String> known = new LinkedHashMap<>();
        if (before != null) {
            before.documents().forEach(d -> known.put(d.documentId(), d.contentType()));
        }
        List<ShelterApplication.Document> files = new ArrayList<>();
        for (SubmitApplicationRequest.Document d : sent) {
            String contentType = known.get(d.documentId());
            if (contentType == null) {
                DocumentStore.StoredFile stored = documents.describe(pendingKey(userId, d.documentId()));
                contentType = stored == null || stored.size() > MAX_FILE_BYTES ? null : stored.contentType();
            }
            if (contentType == null) {
                v.reject(d.kind().name(), "This file is no longer available. Remove it and upload it again.");
            } else if (!allowed(d.kind(), contentType)) {
                v.reject(d.kind().name(), "This type of file is not accepted here.");
            }
            files.add(new ShelterApplication.Document(d.documentId(), d.kind(), contentType));
        }
        return files;
    }

    private static void require(Validator v, List<SubmitApplicationRequest.Document> sent, DocumentKind kind,
                                int min, int max, String message) {
        long count = sent.stream().filter(d -> d.kind() == kind).count();
        if (count < min || count > max) {
            v.reject(kind.name(), message);
        }
    }

    private static boolean allowed(DocumentKind kind, String contentType) {
        return IMAGES.contains(contentType) || kind != DocumentKind.SHELTER_PHOTO && PDF.equals(contentType);
    }

    private static boolean sameAs(ShelterApplication stored, SubmitApplicationRequest request) {
        return request.documents() != null && stored.shelter().equals(request.shelter())
                && stored.documents().stream().map(d -> new SubmitApplicationRequest.Document(d.documentId(), d.kind()))
                .toList().equals(request.documents());
    }

    private static Set<String> ids(ShelterApplication application) {
        return Set.copyOf(application.documents().stream().map(ShelterApplication.Document::documentId).toList());
    }

    private ShelterApplicationResponse withDocuments(ShelterApplication a) {
        return ShelterApplicationResponse.of(a,
                d -> documents.viewUrl(keptKey(a.userId(), d.documentId()), d.contentType()));
    }

    private static UserProfile profile(
            String userId, String name, String email, String organizationId, String shelterId, String now) {
        return new UserProfile(userId, name, email, Role.SHELTER, organizationId, shelterId, now);
    }

    /** The same each time, so that one application can never create two shelters. */
    private static String shelterIdOf(String userId) {
        return Ids.derived("SHL", "application", userId);
    }

    private static AuditEvent event(ShelterApplication a, AuditAction action, String by, String byName,
                                    Map<String, Object> more, String now, String correlationId) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("shelterName", a.shelter().name().trim());
        details.putAll(more);
        return new AuditEvent(Ids.random("EVT"), a.organizationId(), EntityType.SHELTER_APPLICATION, a.userId(),
                action, by, byName, details, now, a.shelterId(), correlationId);
    }

    private static String pendingKey(String userId, String documentId) {
        return "pending/" + userId + "/" + documentId;
    }

    private static String keptKey(String userId, String documentId) {
        return "documents/" + userId + "/" + documentId;
    }
}
