package com.warmmesh.service;

import com.warmmesh.dto.ConfirmReceiptRequest;
import com.warmmesh.dto.DeliveryReceiptResponse;
import com.warmmesh.dto.Page;
import com.warmmesh.dto.VerifiableDeliveryResponse;
import com.warmmesh.dto.VerificationCodeResponse;
import com.warmmesh.dto.VerificationSummaryResponse;
import com.warmmesh.dto.VerificationSummaryResponse.ItemQuantity;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.Centre;
import com.warmmesh.model.Delivery;
import com.warmmesh.model.DeliveryReceipt;
import com.warmmesh.model.Discrepancy;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.InventoryRecord;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.Role;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.ShelterRequest;
import com.warmmesh.model.ShelterStock;
import com.warmmesh.model.UserProfile;
import com.warmmesh.model.VerificationToken;
import com.warmmesh.model.VerificationToken.Status;
import com.warmmesh.model.Volunteer;
import com.warmmesh.repository.DeliveryReceiptRepository;
import com.warmmesh.repository.ShelterStockRepository;
import com.warmmesh.repository.VerificationTokenRepository;
import com.warmmesh.repository.VolunteerRepository;
import com.warmmesh.service.DispatchStore.Step;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Timestamps;
import com.warmmesh.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;
import software.amazon.awssdk.services.dynamodb.model.TransactionCanceledException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static com.warmmesh.model.DeliveryStatus.AWAITING_VERIFICATION;
import static com.warmmesh.model.DeliveryStatus.DELIVERED;
import static com.warmmesh.model.DeliveryStatus.REQUIRES_REVIEW;

/**
 * The handover. The volunteer shows a code that only the server can make, and the receiving shelter
 * confirms what it counted. {@link #confirm} is the only way in which a delivery becomes DELIVERED.
 */
public final class VerificationService {

    private static final Pattern CODE = Pattern.compile("WARMESH:v1:(DEL-[0-9A-Z]{16}):([A-Za-z0-9_-]{43})");
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int SECRET_BYTES = 32;

    private final DispatchStore store;
    private final VerificationTokenRepository tokens;
    private final DeliveryReceiptRepository receipts;
    private final ShelterStockRepository shelterStock;
    private final Duration validity;

    public VerificationService(DispatchStore store, VerificationTokenRepository tokens,
                               DeliveryReceiptRepository receipts, ShelterStockRepository shelterStock,
                               Duration validity) {
        this.store = store;
        this.tokens = tokens;
        this.receipts = receipts;
        this.shelterStock = shelterStock;
        this.validity = validity;
    }

    /** A delivery with a code that works at this moment, for the shelter of the caller. */
    record Verifiable(Delivery delivery, VerificationToken token) {
    }

    /** Makes a new code for the volunteer's own delivery. The one before it stops working. */
    public VerificationCodeResponse issue(UserProfile user, String deliveryId) {
        Delivery delivery = store.require(user, deliveryId);
        DispatchStore.requireState(delivery, delivery.version(), "verified", AWAITING_VERIFICATION);
        byte[] secret = new byte[SECRET_BYTES];
        RANDOM.nextBytes(secret);
        String text = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
        String expiresAt = Timestamps.now(Clock.offset(store.clock(), validity));
        try {
            tokens.replace(new VerificationToken(deliveryId, Ids.random("GEN"), Ids.fingerprint(text),
                    delivery.shelterId(), delivery.volunteerId(), delivery.version(), Status.ACTIVE, store.now(),
                    expiresAt, null, null));
        } catch (TransactionCanceledException e) {
            throw alreadyVerified();
        }
        return new VerificationCodeResponse(deliveryId, "WARMESH:v1:" + deliveryId + ":" + text, expiresAt,
                validity.toSeconds());
    }

    /** Shows what would be confirmed. Nothing changes. */
    public VerifiableDeliveryResponse validate(UserProfile user, String code) {
        Verifiable found = check(user, code);
        Delivery d = found.delivery();
        return new VerifiableDeliveryResponse(d.deliveryId(), d.status(), centre(d).name(), shelter(d).name(),
                volunteer(d).name(), d.itemType(), d.quantity(), d.pickedUpAt(), d.arrivedAt(),
                found.token().expiresAt(), d.version());
    }

    /**
     * Completes the delivery: stock, demand, what the shelter has on site, the volunteer, the code and the
     * receipt all change in one transaction, or nothing does. Of two managers who confirm at the same
     * time one succeeds, and the other is told that it was verified already.
     */
    public Created<DeliveryReceiptResponse> confirm(Caller caller, ConfirmReceiptRequest body, IdempotencyKey key) {
        UserProfile user = caller.user();
        Validator v = new Validator();
        v.range("receivedQuantity", body.receivedQuantity(), 0, 100_000, "Must be a whole number, 0 or more.");
        v.throwIfInvalid();
        String deliveryId = parse(body.verificationCode()).group(1);
        Created<DeliveryReceipt> result = store.run(key, Ids.fingerprint("verify", body),
                () -> require(user, deliveryId), eventId -> {
            Verifiable found = check(user, body.verificationCode());
            Delivery before = found.delivery();
            Changes.requireVersion(body.expectedDeliveryVersion(), before.version());
            long quantity = before.quantity();
            if (body.receivedQuantity() != quantity) {
                throw ApiException.conflict("QUANTITY_MISMATCH", "This delivery is for " + quantity
                        + " items. Report a discrepancy if you counted something else.");
            }
            String now = store.now();
            Delivery after = before.with(now, d -> {
                d.status = DELIVERED;
                d.completedAt = now;
                d.receivedQuantity = quantity;
                d.verifiedBy = user.userId();
                d.verifiedByName = user.name();
            });
            Shelter shelter = shelter(before);
            Volunteer volunteer = volunteer(before);
            ShelterRequest request = store.requests().find(before.organizationId(), before.requestId());
            DeliveryReceipt receipt = new DeliveryReceipt(deliveryId, Ids.derived("RCP", deliveryId),
                    before.organizationId(), before.centreId(), centre(before).name(), before.shelterId(),
                    shelter.name(), before.volunteerId(), volunteer.name(), before.requestId(),
                    before.parentDeliveryId(), before.itemType(), quantity, quantity, before.pickedUpAt(),
                    before.arrivedAt(), now, user.userId(), user.name());
            List<TransactWriteItem> writes = new ArrayList<>(List.of(
                    store.deliveries().update(after, before.version()),
                    store.inventory().deliver(before.centreId(), before.itemType(), quantity, now),
                    store.requests().update(request.fulfil(quantity, now), request.version()),
                    tokens.use(found.token(), user.userId(), now),
                    receipts.create(receipt),
                    store.volunteers().update(volunteer.without(deliveryId, now), volunteer.version())));
            addToShelterStock(writes, caller, shelter, before, now);
            writes.add(store.audit().append(caller.event(Ids.random("EVT"), EntityType.SHELTER_REQUEST,
                    request.requestId(), AuditAction.REQUEST_FULFILLED, shelter, Map.of("itemType", before.itemType(),
                            "quantity", quantity, "deliveryId", deliveryId), now), null));
            return new Step<>(receipt, writes, store.event(eventId, caller, AuditAction.DELIVERY_VERIFIED, after,
                    Map.of("receiptId", receipt.receiptId(), "receivedQuantity", quantity,
                            "volunteerName", volunteer.name()), now));
        });
        return new Created<>(DeliveryReceiptResponse.of(result.value()), result.replayed());
    }

    /** Raises the version of the stock, so a report that was started before the receipt is refused as outdated. */
    private void addToShelterStock(List<TransactWriteItem> writes, Caller caller, Shelter shelter, Delivery d,
                                   String now) {
        UserProfile user = caller.user();
        ShelterStock before = shelterStock.forShelters(List.of(d.shelterId())).stream()
                .filter(s -> s.itemType() == d.itemType()).findFirst().orElse(null);
        long had = before == null ? 0 : before.usableQuantity();
        Changes changes = new Changes();
        changes.compare(d.itemType().name(), before == null ? null : had, had + d.quantity());
        writes.add(shelterStock.put(new ShelterStock(d.shelterId(), d.itemType(), d.organizationId(),
                had + d.quantity(), user.userId(), user.name(), now, before == null ? 1 : before.version() + 1)));
        writes.add(store.audit().append(caller.event(Ids.random("EVT"), EntityType.SHELTER, d.shelterId(),
                AuditAction.SHELTER_STOCK_UPDATED, shelter,
                Map.of("deliveryId", d.deliveryId(), "changes", changes.toMap()), now), null));
    }

    /**
     * Finds the delivery of a code, and refuses with the reason when it cannot be verified now. Whether the
     * code itself is right is settled first, so that without it nobody learns anything about a delivery.
     */
    Verifiable check(UserProfile user, String code) {
        Matcher parts = parse(code);
        Delivery delivery = store.deliveries().find(user.organizationId(), parts.group(1));
        VerificationToken token = delivery == null ? null : tokens.find(delivery.deliveryId());
        if (token == null || !sameHash(token.tokenHash(), Ids.fingerprint(parts.group(2)))) {
            throw ApiException.conflict("CODE_NOT_VALID", "This code is not valid, or a newer one has replaced it. "
                    + "Ask the volunteer to show the current code.");
        }
        if (!ShelterAccess.mayUse(user, delivery.shelterId())) {
            throw ApiException.forbidden("WRONG_SHELTER", "This delivery is for another shelter.");
        }
        Status status = token.statusAt(store.now());
        if (delivery.status() == DELIVERED || status == Status.USED) {
            throw alreadyVerified();
        }
        if (delivery.status() == REQUIRES_REVIEW) {
            throw ApiException.conflict("DELIVERY_UNDER_REVIEW",
                    "An administrator is reviewing this delivery. It cannot be confirmed until that is settled.");
        }
        if (status == Status.EXPIRED) {
            throw ApiException.conflict("CODE_EXPIRED",
                    "This code has expired. Ask the volunteer to generate a new one.");
        }
        if (status != Status.ACTIVE || delivery.status() != AWAITING_VERIFICATION
                || token.deliveryVersion() != delivery.version()) {
            throw ApiException.conflict("CODE_REVOKED",
                    "The delivery has changed since this code was made. Ask the volunteer to generate a new one.");
        }
        return new Verifiable(delivery, token);
    }

    private static Matcher parse(String code) {
        Matcher parts = CODE.matcher(code == null ? "" : code.trim());
        if (!parts.matches()) {
            throw ApiException.validation(Map.of("verificationCode", "This is not a WarmMesh delivery code."));
        }
        return parts;
    }

    private static boolean sameHash(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    private static ApiException alreadyVerified() {
        return ApiException.conflict("ALREADY_VERIFIED", "This delivery has already been verified.");
    }

    public DeliveryReceiptResponse receipt(UserProfile user, String deliveryId) {
        return DeliveryReceiptResponse.of(require(user, deliveryId));
    }

    /** Administrators see every receipt, volunteers and shelter managers only their own. */
    private DeliveryReceipt require(UserProfile user, String deliveryId) {
        DeliveryReceipt receipt = receipts.find(user.organizationId(), deliveryId);
        boolean allowed = receipt != null && (user.role() == Role.VOLUNTEER
                ? receipt.volunteerId().equals(VolunteerRepository.idOf(user.userId()))
                : ShelterAccess.mayUse(user, receipt.shelterId()));
        if (!allowed) {
            throw ApiException.notFound("Receipt not found.");
        }
        return receipt;
    }

    /** A shelter manager gets the receipts of their own shelter, whatever the filter asks for. */
    public Page<DeliveryReceiptResponse> receipts(
            UserProfile user, DeliveryReceiptRepository.Filter f, int limit, String cursor) {
        String own = ShelterAccess.onlyShelter(user);
        Page<DeliveryReceipt> page = receipts.page(user.organizationId(), own == null ? f
                : new DeliveryReceiptRepository.Filter(own, f.volunteerId(), f.centreId(), f.itemType(), f.from(),
                        f.to()), limit, cursor);
        return new Page<>(page.items().stream().map(DeliveryReceiptResponse::of).toList(), page.nextCursor());
    }

    public VerificationSummaryResponse summary(UserProfile actor) {
        String organization = actor.organizationId();
        Map<ItemType, Long> delivered = store.inventory().forCentres(
                        store.centres().all(organization).stream().map(Centre::centreId).toList()).stream()
                .collect(Collectors.groupingBy(InventoryRecord::itemType,
                        Collectors.summingLong(InventoryRecord::delivered)));
        long open = store.discrepancies().count(organization, Discrepancy.Status.OPEN);
        return new VerificationSummaryResponse(
                store.deliveries().count(organization, AWAITING_VERIFICATION),
                store.deliveries().count(organization, DELIVERED),
                open + store.discrepancies().count(organization, Discrepancy.Status.RESOLVED),
                open,
                Arrays.stream(ItemType.values()).map(i -> new ItemQuantity(i, delivered.getOrDefault(i, 0L))).toList(),
                store.now());
    }

    private Centre centre(Delivery d) {
        return store.centres().find(d.organizationId(), d.centreId());
    }

    private Shelter shelter(Delivery d) {
        return store.shelters().find(d.organizationId(), d.shelterId());
    }

    private Volunteer volunteer(Delivery d) {
        return store.volunteers().find(d.organizationId(), d.volunteerId());
    }
}
