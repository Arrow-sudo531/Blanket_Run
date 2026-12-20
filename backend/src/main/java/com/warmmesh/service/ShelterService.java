package com.warmmesh.service;

import com.warmmesh.dto.CategoryDemand;
import com.warmmesh.dto.Page;
import com.warmmesh.dto.RegisterShelterRequest;
import com.warmmesh.dto.ShelterResponse;
import com.warmmesh.dto.ShelterStockResponse;
import com.warmmesh.dto.ShelterSummaryResponse;
import com.warmmesh.dto.UpdateOccupancyRequest;
import com.warmmesh.dto.UpdateShelterRequest;
import com.warmmesh.dto.UpdateShelterStockRequest;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.PickupHours;
import com.warmmesh.model.Role;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.ShelterRequest;
import com.warmmesh.model.ShelterStatus;
import com.warmmesh.model.ShelterStock;
import com.warmmesh.model.ShelterType;
import com.warmmesh.model.UrgencyLevel;
import com.warmmesh.model.UserProfile;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.DynamoGateway;
import com.warmmesh.repository.ShelterRepository;
import com.warmmesh.repository.ShelterRequestRepository;
import com.warmmesh.repository.ShelterStockRepository;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Timestamps;
import com.warmmesh.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;
import software.amazon.awssdk.services.dynamodb.model.TransactionCanceledException;

import java.time.Clock;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.warmmesh.service.Changes.or;

/** Shelters and what they report. Shelters are deactivated, never deleted, so their records keep their context. */
public final class ShelterService {

    private static final int MAX_PEOPLE = 100_000;
    private static final int MAX_QUANTITY = 100_000;

    private final DynamoGateway gateway;
    private final ShelterRepository shelters;
    private final ShelterStockRepository stock;
    private final ShelterRequestRepository requests;
    private final AuditRepository audit;
    private final Clock clock;
    private final ShelterAccess access;

    public ShelterService(DynamoGateway gateway, ShelterRepository shelters, ShelterStockRepository stock,
                          ShelterRequestRepository requests, AuditRepository audit, Clock clock) {
        this.gateway = gateway;
        this.shelters = shelters;
        this.stock = stock;
        this.requests = requests;
        this.audit = audit;
        this.clock = clock;
        this.access = new ShelterAccess(shelters);
    }

    /** Null filters mean "any"; a filtered page may hold fewer than {@code limit} shelters. */
    public Page<ShelterResponse> list(
            UserProfile actor, ShelterStatus status, ShelterType type, int limit, String cursor) {
        Page<Shelter> page = shelters.page(actor.organizationId(), limit, cursor);
        List<Shelter> matching = page.items().stream()
                .filter(s -> (status == null || s.status() == status) && (type == null || s.shelterType() == type))
                .toList();
        if (matching.isEmpty()) {
            return new Page<>(List.of(), page.nextCursor());
        }
        Map<String, List<ShelterStock>> stockOf = stock
                .forShelters(matching.stream().map(Shelter::shelterId).toList()).stream()
                .collect(Collectors.groupingBy(ShelterStock::shelterId));
        Map<String, List<ShelterRequest>> activeOf = requests.active(actor.organizationId()).stream()
                .collect(Collectors.groupingBy(ShelterRequest::shelterId));
        return new Page<>(matching.stream().map(s -> ShelterResponse.of(s,
                stockOf.getOrDefault(s.shelterId(), List.of()),
                activeOf.getOrDefault(s.shelterId(), List.of()))).toList(), page.nextCursor());
    }

    public ShelterResponse get(UserProfile actor, String shelterId) {
        return complete(access.require(actor, shelterId));
    }

    public ShelterStockResponse stock(UserProfile actor, String shelterId) {
        access.require(actor, shelterId);
        return new ShelterStockResponse(shelterId, ShelterStockResponse.itemsOf(stock.forShelters(List.of(shelterId))));
    }

    public ShelterSummaryResponse summary(UserProfile actor) {
        List<Shelter> all = shelters.all(actor.organizationId());
        List<Shelter> active = all.stream().filter(s -> s.status() == ShelterStatus.ACTIVE).toList();
        Set<String> activeIds = active.stream().map(Shelter::shelterId).collect(Collectors.toSet());
        List<ShelterRequest> demand = requests.active(actor.organizationId()).stream()
                .filter(r -> activeIds.contains(r.shelterId())).toList();
        return new ShelterSummaryResponse(
                all.size(),
                active.size(),
                active.stream().mapToLong(Shelter::currentOccupancy).sum(),
                active.stream().mapToLong(Shelter::capacity).sum(),
                demand.size(),
                demand.stream().filter(r -> r.urgency() == UrgencyLevel.CRITICAL).count(),
                demand.stream().mapToLong(ShelterRequest::openQuantity).sum(),
                CategoryDemand.of(demand),
                Timestamps.now(clock));
    }

    /**
     * Checks the details of a new shelter and returns what has to be written. Only the approval of an
     * application stores it. The first write fails if the shelter exists.
     */
    List<TransactWriteItem> prepare(Caller caller, RegisterShelterRequest request, String shelterId) {
        UserProfile actor = caller.user();
        String now = Timestamps.now(clock);
        Validator v = new Validator();
        v.required("shelterType", request.shelterType());
        people(v, "capacity", request.capacity(), 1);
        occupancy(v, request.currentOccupancy(), request.expectedOccupancy());
        List<RegisterShelterRequest.Stock> reported = or(request.stock(), List.of());
        requireDistinct(v, "stock", reported, RegisterShelterRequest.Stock::itemType);
        for (int i = 0; i < reported.size(); i++) {
            quantity(v, "stock." + i, reported.get(i).itemType(), reported.get(i).usableQuantity());
        }
        Shelter shelter = validated(v, new Shelter(shelterId, actor.organizationId(), request.name(),
                request.shelterType(), request.organizationName(), request.description(), request.address(),
                request.city(), request.state(), request.postalCode(), orNaN(request.latitude()),
                orNaN(request.longitude()), request.managerName(), request.managerEmail(),
                request.contactNumber(), request.deliveryHours(), orZero(request.capacity()),
                orZero(request.currentOccupancy()), toLong(request.expectedOccupancy()), now,
                ShelterStatus.ACTIVE, 1, now, now));

        List<ShelterStock> reports = reported.stream().map(s -> new ShelterStock(shelterId, s.itemType(),
                actor.organizationId(), s.usableQuantity(), actor.userId(), actor.name(), now, 1)).toList();
        List<TransactWriteItem> writes = new ArrayList<>();
        writes.add(shelters.create(shelter));
        reports.forEach(report -> writes.add(stock.put(report)));
        writes.add(audit.append(caller.event(Ids.derived("EVT", shelterId), EntityType.SHELTER, shelterId,
                AuditAction.SHELTER_REGISTERED, shelter, Map.of(
                        "capacity", shelter.capacity(),
                        "currentOccupancy", shelter.currentOccupancy(),
                        "status", shelter.status(),
                        "stock", reports.stream().collect(Collectors.toMap(
                                ShelterStock::itemType, ShelterStock::usableQuantity))), now), null));
        return writes;
    }

    /** Shelter managers may change only how their shelter is reached and described. */
    public ShelterResponse update(Caller caller, String shelterId, UpdateShelterRequest request) {
        Shelter before = access.require(caller.user(), shelterId);
        if (caller.user().role() != Role.ADMIN) {
            refuseAdminFields(request);
        }
        Changes.requireVersion(request.version(), before.version());
        Validator v = new Validator();
        if (request.capacity() != null) {
            people(v, "capacity", request.capacity(), 1);
        }
        Shelter after = validated(v, new Shelter(shelterId, before.organizationId(),
                or(request.name(), before.name()),
                or(request.shelterType(), before.shelterType()),
                or(request.organizationName(), before.organizationName()),
                or(request.description(), before.description()),
                or(request.address(), before.address()),
                or(request.city(), before.city()),
                or(request.state(), before.state()),
                or(request.postalCode(), before.postalCode()),
                or(request.latitude(), before.latitude()),
                or(request.longitude(), before.longitude()),
                or(request.managerName(), before.managerName()),
                or(request.managerEmail(), before.managerEmail()),
                or(request.contactNumber(), before.contactNumber()),
                or(request.deliveryHours(), before.deliveryHours()),
                or(toLong(request.capacity()), before.capacity()),
                before.currentOccupancy(), before.expectedOccupancy(), before.occupancyUpdatedAt(),
                or(request.status(), before.status()),
                before.version() + 1, before.createdAt(), Timestamps.now(clock)));

        Changes changes = new Changes()
                .compare("name", before.name(), after.name())
                .compare("shelterType", before.shelterType(), after.shelterType())
                .compare("organizationName", before.organizationName(), after.organizationName())
                .compare("description", before.description(), after.description())
                .compare("address", before.address(), after.address())
                .compare("city", before.city(), after.city())
                .compare("state", before.state(), after.state())
                .compare("postalCode", before.postalCode(), after.postalCode())
                .compare("latitude", before.latitude(), after.latitude())
                .compare("longitude", before.longitude(), after.longitude())
                .compareRedacted("managerName", before.managerName(), after.managerName())
                .compareRedacted("managerEmail", before.managerEmail(), after.managerEmail())
                .compareRedacted("contactNumber", before.contactNumber(), after.contactNumber())
                .compare("deliveryHours", hours(before.deliveryHours()), hours(after.deliveryHours()))
                .compare("capacity", before.capacity(), after.capacity())
                .compare("status", before.status(), after.status());
        return changes.isEmpty() ? complete(before)
                : save(caller, before, after, AuditAction.SHELTER_UPDATED, changes);
    }

    /** Repeating the same numbers is still recorded, because it confirms that they are current. */
    public ShelterResponse reportOccupancy(Caller caller, String shelterId, UpdateOccupancyRequest request) {
        Shelter before = access.require(caller.user(), shelterId);
        Validator v = new Validator();
        occupancy(v, request.currentOccupancy(), request.expectedOccupancy());
        v.throwIfInvalid();
        Changes.requireVersion(request.version(), before.version());
        String now = Timestamps.now(clock);
        Shelter after = new Shelter(shelterId, before.organizationId(), before.name(), before.shelterType(),
                before.organizationName(), before.description(), before.address(), before.city(), before.state(),
                before.postalCode(), before.latitude(), before.longitude(), before.managerName(),
                before.managerEmail(), before.contactNumber(), before.deliveryHours(), before.capacity(),
                request.currentOccupancy(), toLong(request.expectedOccupancy()), now, before.status(),
                before.version() + 1, before.createdAt(), now);
        return save(caller, before, after, AuditAction.SHELTER_OCCUPANCY_UPDATED, new Changes()
                .compare("currentOccupancy", before.currentOccupancy(), after.currentOccupancy())
                .compare("expectedOccupancy", before.expectedOccupancy(), after.expectedOccupancy()));
    }

    /** Replaces the reported quantity of each given item type; the previous one goes into the audit event. */
    public ShelterStockResponse reportStock(Caller caller, String shelterId, UpdateShelterStockRequest request) {
        UserProfile actor = caller.user();
        Shelter shelter = access.require(actor, shelterId);
        Validator v = new Validator();
        List<UpdateShelterStockRequest.Item> items = or(request.items(), List.of());
        if (items.isEmpty()) {
            v.reject("items", "Report at least one item.");
        }
        requireDistinct(v, "items", items, UpdateShelterStockRequest.Item::itemType);
        for (int i = 0; i < items.size(); i++) {
            quantity(v, "items." + i, items.get(i).itemType(), items.get(i).usableQuantity());
            v.required("items." + i + ".version", items.get(i).version());
        }
        v.throwIfInvalid();

        Map<ItemType, ShelterStock> current = stock.forShelters(List.of(shelterId)).stream()
                .collect(Collectors.toMap(ShelterStock::itemType, Function.identity()));
        String now = Timestamps.now(clock);
        Changes changes = new Changes();
        List<TransactWriteItem> writes = new ArrayList<>();
        writes.add(shelters.requireOwned(actor.organizationId(), shelterId));
        for (UpdateShelterStockRequest.Item item : items) {
            ShelterStock before = current.get(item.itemType());
            Changes.requireVersion(item.version(), before == null ? 0 : before.version());
            ShelterStock after = new ShelterStock(shelterId, item.itemType(), actor.organizationId(),
                    item.usableQuantity(), actor.userId(), actor.name(), now, item.version() + 1);
            writes.add(stock.put(after));
            changes.compare(item.itemType().name(),
                    before == null ? null : before.usableQuantity(), after.usableQuantity());
        }
        writes.add(audit.append(caller.event(Ids.random("EVT"), EntityType.SHELTER, shelterId,
                AuditAction.SHELTER_STOCK_UPDATED, shelter, Map.of("changes", changes.toMap()), now), null));
        transactOrStale(writes);
        return stock(actor, shelterId);
    }

    private ShelterResponse save(
            Caller caller, Shelter before, Shelter after, AuditAction action, Changes changes) {
        transactOrStale(List.of(
                shelters.update(after, before.version()),
                audit.append(caller.event(Ids.random("EVT"), EntityType.SHELTER, after.shelterId(), action,
                        after, Map.of("changes", changes.toMap()), after.updatedAt()), null)));
        return complete(after);
    }

    /** Every condition in these transactions compares a version. */
    private void transactOrStale(List<TransactWriteItem> writes) {
        try {
            gateway.transact(writes);
        } catch (TransactionCanceledException e) {
            throw e.cancellationReasons().stream().anyMatch(r -> "ConditionalCheckFailed".equals(r.code()))
                    ? Changes.stale() : e;
        }
    }

    private ShelterResponse complete(Shelter shelter) {
        return ShelterResponse.of(shelter, stock.forShelters(List.of(shelter.shelterId())),
                requests.ofShelter(shelter.shelterId()).stream().filter(r -> r.status().isActive()).toList());
    }

    private static Shelter validated(Validator v, Shelter s) {
        String name = v.text("name", s.name(), 2, 120);
        String organization = v.optionalText("organizationName", s.organizationName(), 120);
        String description = v.optionalText("description", s.description(), 1000);
        String address = v.text("address", s.address(), 5, 300);
        String city = v.text("city", s.city(), 2, 80);
        String state = v.text("state", s.state(), 2, 80);
        String postalCode = v.postalCode("postalCode", s.postalCode());
        v.range("latitude", s.latitude(), -90, 90, "Must be between -90 and 90.");
        v.range("longitude", s.longitude(), -180, 180, "Must be between -180 and 180.");
        String manager = v.text("managerName", s.managerName(), 2, 120);
        String email = v.email("managerEmail", s.managerEmail());
        String contact = v.phone("contactNumber", s.contactNumber());
        v.hours("deliveryHours", s.deliveryHours());
        v.throwIfInvalid();
        return new Shelter(s.shelterId(), s.organizationId(), name, s.shelterType(), organization, description,
                address, city, state, postalCode, s.latitude(), s.longitude(), manager, email, contact,
                s.deliveryHours(), s.capacity(), s.currentOccupancy(), s.expectedOccupancy(),
                s.occupancyUpdatedAt(), s.status(), s.version(), s.createdAt(), s.updatedAt());
    }

    /** Occupancy above capacity is accepted on purpose: the record has to show the real situation. */
    private static void occupancy(Validator v, Integer current, Integer expected) {
        people(v, "currentOccupancy", current, 0);
        if (expected != null) {
            people(v, "expectedOccupancy", expected, 0);
        }
    }

    private static void people(Validator v, String field, Integer value, int min) {
        v.range(field, value, min, MAX_PEOPLE, "Must be a whole number from " + min + " to 100,000.");
    }

    private static void quantity(Validator v, String path, ItemType itemType, Integer quantity) {
        v.required(path + ".itemType", itemType);
        v.range(path + ".usableQuantity", quantity, 0, MAX_QUANTITY, "Must be a whole number from 0 to 100,000.");
    }

    static <T> void requireDistinct(Validator v, String field, List<T> items, Function<T, ItemType> type) {
        Set<ItemType> seen = EnumSet.noneOf(ItemType.class);
        if (!items.stream().map(type).filter(Objects::nonNull).allMatch(seen::add)) {
            v.reject(field, "List each item category only once.");
        }
    }

    private static void refuseAdminFields(UpdateShelterRequest r) {
        boolean allowed = Stream.of(r.name(), r.shelterType(), r.organizationName(), r.address(),
                r.city(), r.state(), r.postalCode(), r.latitude(), r.longitude(), r.capacity(), r.status())
                .allMatch(Objects::isNull);
        if (!allowed) {
            throw ApiException.forbidden("FORBIDDEN",
                    "Only an administrator can change a shelter's name, type, location, capacity or status.");
        }
    }

    private static String hours(PickupHours hours) {
        return hours.open() + "-" + hours.close();
    }

    private static Long toLong(Integer value) {
        return value == null ? null : value.longValue();
    }

    private static long orZero(Integer value) {
        return value == null ? 0 : value;
    }

    /** NaN fails the range check, which reports a missing coordinate against its field. */
    private static double orNaN(Double value) {
        return value == null ? Double.NaN : value;
    }
}
