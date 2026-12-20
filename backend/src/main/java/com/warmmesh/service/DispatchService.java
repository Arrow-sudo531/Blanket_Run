package com.warmmesh.service;

import com.warmmesh.dto.DispatchSummaryResponse;
import com.warmmesh.dto.DispatchSummaryResponse.StatusCount;
import com.warmmesh.model.Delivery;
import com.warmmesh.model.DeliveryStatus;
import com.warmmesh.model.UserProfile;
import com.warmmesh.model.Volunteer;
import com.warmmesh.model.VolunteerApproval;
import com.warmmesh.model.VolunteerAvailability;

import java.util.Arrays;
import java.util.List;

/** Totals for the command centre, counted from the stored deliveries and volunteers. */
public final class DispatchService {

    private final DispatchStore store;

    public DispatchService(DispatchStore store) {
        this.store = store;
    }

    public DispatchSummaryResponse summary(UserProfile actor) {
        List<Delivery> open = store.deliveries().open(actor.organizationId());
        List<StatusCount> byStatus = Arrays.stream(DeliveryStatus.values()).map(s -> new StatusCount(s, s.isOpen()
                ? open.stream().filter(d -> d.status() == s).count()
                : store.deliveries().count(actor.organizationId(), s))).toList();
        List<Delivery> pending = open.stream().filter(d -> d.status() == DeliveryStatus.PENDING).toList();
        List<Volunteer> volunteers = store.volunteers().all(actor.organizationId());
        List<Volunteer> approved = volunteers.stream()
                .filter(v -> v.approvalStatus() == VolunteerApproval.APPROVED).toList();
        return new DispatchSummaryResponse(
                byStatus.stream().mapToLong(StatusCount::deliveries).sum(),
                byStatus,
                store.views(actor, pending).stream().filter(d -> !d.problems().isEmpty()).count(),
                open.stream().filter(d -> d.status() != DeliveryStatus.PENDING && !d.collected())
                        .mapToLong(Delivery::quantity).sum(),
                open.stream().filter(Delivery::collected).mapToLong(Delivery::quantity).sum(),
                volunteers.size(),
                approved.size(),
                approved.stream().filter(v -> v.availability() == VolunteerAvailability.AVAILABLE
                        && v.activeDeliveryIds().isEmpty()).count(),
                store.now());
    }
}
