# Database design

All tables use on-demand capacity and point-in-time recovery. They are defined once, in `backend/template.yaml`;
local development and tests create their tables from that file.

Every record also carries `organizationId`, which is what keeps organizations apart.

## Tables

| Table | Key | Attributes |
| --- | --- | --- |
| Users | `userId` (Cognito `sub`) | name, email, role, organizationId, shelterId (managers only), createdAt |
| CollectionCentres | `centreId` | organizationId, name, address, latitude, longitude, coordinatorName, contactNumber, pickupHours {open, close}, status, version, createdAt, updatedAt, requestFingerprint |
| Donations | `donationId` | organizationId, centreId, itemType, quantity, condition, donorName, notes, photoKeys, receivedAt, recordedBy, recordedByName, createdAt, requestFingerprint |
| Inventory | `centreId` + `itemType` | organizationId, totalReceived, available, reserved, inTransit, delivered, netAdjustments, version, updatedAt |
| Shelters | `shelterId` | organizationId, name, shelterType, organizationName, description, address, city, state, postalCode, latitude, longitude, managerName, managerEmail, contactNumber, deliveryHours {open, close}, capacity, currentOccupancy, expectedOccupancy, occupancyUpdatedAt, status, version, createdAt, updatedAt, requestFingerprint |
| ShelterStock | `shelterId` + `itemType` | organizationId, usableQuantity, reportedBy, reportedByName, reportedAt, version |
| ShelterRequests | `requestId` | requestBatchId, organizationId, organizationStatus, shelterId, itemType, requestedQuantity, openQuantity, committedQuantity, fulfilledQuantity, urgency, requiredBy, reason, notes, status, createdBy, createdByName, updatedBy, updatedByName, version, createdAt, updatedAt, requestFingerprint |
| ShelterApplications | `userId` (Cognito `sub`) | organizationId, applicantName, applicantEmail, shelter and documents (both JSON), status, reason, submittedAt, decidedAt, decidedByName, shelterId, version |
| Volunteers | `volunteerId` (derived from the user ID) | organizationId, userId, name, email, contactNumber, vehicleType, carryingCapacity, serviceArea, availability, approvalStatus, activeDeliveryIds, version, createdAt, updatedAt |
| Deliveries | `deliveryId` | organizationId, organizationStatus, status, centreId, shelterId, requestId, volunteerId, itemType, quantity, requiredCapacity, priority, requiredBy, pickupInstructions, deliveryInstructions, notes, issue, openPlanId, parentDeliveryId, createdBy, createdByName, claimedAt, pickedUpAt, pickedUpByName, arrivedAt, completedAt, receivedQuantity, verifiedBy, verifiedByName, openDiscrepancyId, closedAt, closeReason, version, createdAt, updatedAt |
| ReallocationPlans | `planId` | organizationId, deliveryId, originalDeliveryVersion, originalShelterId, originalRequestId, itemType, quantity, destinations, reason, declineReason, status, proposedBy, proposedByName, acceptedAt, appliedAt, closedAt, version, createdAt |
| VerificationTokens | `deliveryId` | generationId, tokenHash, shelterId, volunteerId, deliveryVersion, status, createdAt, expiresAt, usedAt, usedBy, retentionExpiry. The current code only, as a SHA-256 hash. No point-in-time recovery; DynamoDB deletes records 30 days after they expired |
| DeliveryReceipts | `deliveryId` | receiptId, organizationId, centreId, centreName, shelterId, shelterName, volunteerId, volunteerName, requestId, parentDeliveryId, itemType, expectedQuantity, receivedQuantity, pickedUpAt, arrivedAt, verifiedAt, verifiedBy, verifiedByName. Never changed |
| VerificationDiscrepancies | `discrepancyId` | organizationId, organizationStatus, deliveryId, shelterId, shelterName, centreName, volunteerId, volunteerName, itemType, expectedQuantity, reportedQuantity, reason, condition, custody, notes, status, reportedBy, reportedByName, createdAt, resolution, resolutionDetails, resolvedBy, resolvedByName, resolvedAt, version |
| AuditEvents | `eventId` | organizationId, entityType, entityId, action, performedBy, performedByName, details, shelterId (shelter events only), correlationId, timestamp, requestFingerprint (adjustments and cancellations only) |
| Devices | `id` (`device#` and the push token, or `event#` and an event ID) | userId, updatedAt, expiresAt. Says where to send notifications and which events were already sent. DynamoDB deletes expired records |

`requestFingerprint` is a hash of the creating request. It tells a retry from a different request that reuses the
same idempotency key.

`receivedAt` is a calendar date (`YYYY-MM-DD`). Other times are UTC with milliseconds at a fixed width, so that
string order is time order.

## Indexes and access patterns

| Need | How |
| --- | --- |
| Centres of an organization | CollectionCentres `organizationId-createdAt-index` for the IDs, then a consistent batch read |
| Donations of an organization by date | Donations `organizationId-receivedAt-index` |
| Donations of a centre by date | Donations `centreId-receivedAt-index` |
| Stock of one centre, or of all centres | Consistent batch read of `centreId` x `itemType`; every key is known, so no index is needed |
| Audit events of an organization by time | AuditEvents `organizationId-timestamp-index` |
| History of one record | AuditEvents `entityId-timestamp-index` |
| History of a shelter and its requests | AuditEvents `shelterId-timestamp-index` |
| Manager accounts of an organization | Users `organizationId-createdAt-index` for the IDs, then a consistent batch read |
| Applications of an organization, newest first | ShelterApplications `organizationId-submittedAt-index` for the IDs, then a consistent batch read |
| Shelters of an organization | Shelters `organizationId-createdAt-index` for the IDs, then a consistent batch read |
| Supplies on site, for one shelter or many | Consistent batch read of `shelterId` x `itemType` |
| Requests of an organization by date | ShelterRequests `organizationId-createdAt-index` |
| Requests by status, and all active demand | ShelterRequests `organizationStatus-createdAt-index`; the key is `organizationId#status` |
| Requests of a shelter by date | ShelterRequests `shelterId-createdAt-index` |
| Volunteers of an organization | Volunteers `organizationId-createdAt-index` |
| Deliveries of an organization by date | Deliveries `organizationId-createdAt-index` |
| Deliveries by status, open orders and counts | Deliveries `organizationStatus-createdAt-index`; the key is `organizationId#status` |
| Deliveries of a volunteer, centre, shelter or request | Deliveries `volunteerId-`, `centreId-`, `shelterId-` and `requestId-createdAt-index` |
| Plans of an organization, or for one delivery | ReallocationPlans `organizationId-createdAt-index` and `deliveryId-createdAt-index` |

| The current code of a delivery | Consistent read of VerificationTokens by `deliveryId` |
| Receipts of an organization, shelter, volunteer or centre by date | DeliveryReceipts `organizationId-`, `shelterId-`, `volunteerId-` and `centreId-verifiedAt-index` |
| Discrepancies by date, by status, or of one delivery | VerificationDiscrepancies `organizationId-`, `organizationStatus-` and `deliveryId-createdAt-index` |

The indexes of Shelters, ShelterRequests, and the dispatch and verification tables hold only keys. The records are then read consistently by ID, so a
quantity is never out of date, and filters apply to the current record.

No request scans a table.

## Inventory invariant

```
totalReceived + netAdjustments = available + reserved + inTransit + delivered
```

Every counter except `netAdjustments` stays at zero or above. Every operation that touches the counters keeps the two
sides equal:

| Operation | Left side | Right side |
| --- | --- | --- |
| Register a donation of *q* | totalReceived + *q* | available + *q* |
| Adjust by *c* | netAdjustments + *c* | available + *c*, only if the result is not negative |
| Claim a delivery of *q* | | available - *q*, reserved + *q*, only if *q* is available |
| Cancel or lower it before pickup | | reserved - *q*, available + *q* |
| Confirm its pickup | | reserved - *q*, inTransit + *q* |
| Verify a delivery of *q* | | inTransit - *q*, delivered + *q* |
| Accept a count that is *m* short | netAdjustments - *m* | inTransit - *m* |
| Confirm a return of *r* out of *q* | netAdjustments - (*q* - *r*) | inTransit - *q*, available + *r* |

An order that nobody has claimed is in none of these counters. Only a verification raises `delivered`.

## Request invariant

```
requestedQuantity = openQuantity + committedQuantity + fulfilledQuantity
```

Changing a request sets `openQuantity` again from the other three. Claiming a delivery moves its quantity from open to committed; cancelling
or returning it moves it back. Verifying it moves it from committed to fulfilled.

| Status | Meaning | Counts as demand |
| --- | --- | --- |
| OPEN | Nothing committed or fulfilled | Yes |
| PARTIALLY_COMMITTED | Some committed, none fulfilled | Yes |
| FULLY_COMMITTED | All committed, none outstanding | Yes, with nothing outstanding |
| PARTIALLY_FULFILLED | Some fulfilled | Yes |
| FULFILLED | All fulfilled | No |
| CANCELLED | Closed before anything was committed; quantities stay as they were | No |

Status always follows from the quantities, except for CANCELLED, the only change a person can make. Requests of
inactive shelters keep their status but are left out of outstanding demand.

## Transactions

**Register a donation**

1. Put the donation, if its ID does not exist. This is the idempotency check.
2. Check that the centre belongs to the organization and is active.
3. Add to the stock counters, creating the record the first time.
4. Put the audit event, if its ID does not exist.

**Adjust stock**: put the audit event, if its ID does not exist; check that the centre belongs to the organization; change the counters,
if enough is available.

**Create or update a centre**: write the centre, if it is new or its version is unchanged; put the audit event.

**Report occupancy, or update a shelter**: write the shelter, if its version is unchanged; put the audit event.

**Report on-site supplies**: put each report, if the one it replaces is unchanged; check the shelter's organization; put the audit event.

**Link or unlink a manager**: change `shelterId` of the user, if it has not changed since it was read; put the audit event.

**Submit an application**: put it, if there is none or its version is unchanged; put the audit event.

**Approve an application**: write it, if its version is unchanged; put the user, if it does not exist; put the shelter,
if it does not exist, and its supplies; put both audit events. Rejecting writes the application and one audit event.

**Create requests**: put one request for each item, if the first ID does not exist; check that the shelter is active;
put one audit event for each request. They are all stored, or none is.

**Change a request**: write it, if its version is unchanged; check that the shelter is active; put the audit event.

**Cancel a request**: write it, if its version is unchanged; put the audit event.

**Publish an order**: put the delivery, if it does not exist; check that the centre and the shelter are active; put the audit event. Stock and the
request are read but not changed.

**Claim an order**

1. Write the delivery, if its version is unchanged. Only a pending one gets this far.
2. Write the volunteer, if their version is unchanged, with the delivery as their current one.
3. Move the stock, if enough is available.
4. Write the request, if its version is unchanged.
5. Check that the centre and the shelter are active.
6. Put the audit events of the delivery and the request.

**Cancel a claimed delivery**: the same records, in reverse. The status changes in the same transaction, so a second attempt finds it cancelled
and gives nothing back twice. **Confirm a pickup**: write the delivery, move the stock, put the audit event.

**Accept a reallocation plan**: write the plan and the original delivery, if both versions are unchanged; put one delivery for each destination; write
the volunteer and every request involved; put the audit events. Stock does not change, because the supplies stay in transit.

**Issue a delivery code**: put the token over the one before it, unless that one was used. No other record changes.

**Verify a delivery**

1. Write the delivery as delivered, if its version is unchanged.
2. Move the stock from inTransit to delivered, if that much is in transit.
3. Write the request, if its version is unchanged, with the quantity moved from committed to fulfilled.
4. Mark the token as used, if it is still the same generation and active.
5. Put the receipt, if the delivery has none.
6. Write the volunteer, if their version is unchanged, without this delivery.
7. Add to the shelter's supplies, if its record is unchanged.
8. Put the audit events of the delivery, the request and the shelter.

**Report a discrepancy**: put the report; write the delivery, if its version is unchanged; revoke the token; put the audit event. Stock does not change.
**Resolve it**: write the report and the delivery, if both versions are unchanged; put the audit event. Accepting a lower count also writes the missing items off
and releases them from the request.

When two transactions touch the same record at once, DynamoDB cancels one. The backend retries it with backoff,
and returns `CONCURRENT_UPDATE` only if that keeps failing.

## Planned tables

These are outlines for later phases. They do not exist yet.

| Table | Key | Purpose |
| --- | --- | --- |
| WeatherForecasts | `areaId` + `forecastTime`, with a TTL | Forecasts and the derived cold risk |
