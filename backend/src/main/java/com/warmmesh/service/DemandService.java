package com.warmmesh.service;

import com.warmmesh.dto.DemandOverviewResponse;
import com.warmmesh.model.Centre;
import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.InventoryRecord;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.ShelterRequest;
import com.warmmesh.model.ShelterStatus;
import com.warmmesh.model.ShelterStock;
import com.warmmesh.model.UserProfile;
import com.warmmesh.repository.CentreRepository;
import com.warmmesh.repository.InventoryRepository;
import com.warmmesh.repository.ShelterRepository;
import com.warmmesh.repository.ShelterRequestRepository;
import com.warmmesh.repository.ShelterStockRepository;
import com.warmmesh.util.Timestamps;

import java.time.Clock;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/** Compares current stock with current demand. It describes the present; it does not predict or allocate. */
public final class DemandService {

    private final CentreRepository centres;
    private final InventoryRepository inventory;
    private final ShelterRepository shelters;
    private final ShelterStockRepository stock;
    private final ShelterRequestRepository requests;
    private final Clock clock;

    public DemandService(CentreRepository centres, InventoryRepository inventory, ShelterRepository shelters,
                         ShelterStockRepository stock, ShelterRequestRepository requests, Clock clock) {
        this.centres = centres;
        this.inventory = inventory;
        this.shelters = shelters;
        this.stock = stock;
        this.requests = requests;
        this.clock = clock;
    }

    public DemandOverviewResponse overview(UserProfile actor) {
        String organizationId = actor.organizationId();
        List<Centre> allCentres = centres.all(organizationId);
        Set<String> activeCentres = allCentres.stream().filter(c -> c.status() == CentreStatus.ACTIVE)
                .map(Centre::centreId).collect(Collectors.toSet());
        Set<String> activeShelters = shelters.all(organizationId).stream()
                .filter(s -> s.status() == ShelterStatus.ACTIVE).map(Shelter::shelterId).collect(Collectors.toSet());
        List<InventoryRecord> held = inventory.forCentres(allCentres.stream().map(Centre::centreId).toList());
        List<ShelterStock> onSite = stock.forShelters(activeShelters);
        List<ShelterRequest> demand = requests.active(organizationId);
        return new DemandOverviewResponse(Arrays.stream(ItemType.values())
                .map(type -> item(type, held, activeCentres, demand, activeShelters, onSite)).toList(),
                Timestamps.now(clock));
    }

    private static DemandOverviewResponse.Item item(
            ItemType type, List<InventoryRecord> held, Set<String> activeCentres, List<ShelterRequest> demand,
            Set<String> activeShelters, List<ShelterStock> onSite) {
        long available = available(type, held, activeCentres, true);
        List<ShelterRequest> ofType = demand.stream().filter(r -> r.itemType() == type).toList();
        List<ShelterRequest> counted = ofType.stream().filter(r -> activeShelters.contains(r.shelterId())).toList();
        long outstanding = counted.stream().mapToLong(ShelterRequest::openQuantity).sum();
        return new DemandOverviewResponse.Item(type, available, outstanding,
                Math.max(0, outstanding - available),
                Math.max(0, available - outstanding),
                counted.size(),
                available(type, held, activeCentres, false),
                ofType.stream().mapToLong(ShelterRequest::openQuantity).sum() - outstanding,
                onSite.stream().filter(s -> s.itemType() == type).mapToLong(ShelterStock::usableQuantity).sum());
    }

    private static long available(
            ItemType type, List<InventoryRecord> held, Set<String> activeCentres, boolean atActive) {
        return held.stream()
                .filter(r -> r.itemType() == type && activeCentres.contains(r.centreId()) == atActive)
                .mapToLong(InventoryRecord::available).sum();
    }
}
