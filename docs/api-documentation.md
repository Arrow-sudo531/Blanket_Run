# API documentation

The contract is [`contracts/openapi.yaml`](../contracts/openapi.yaml). It lists only what is implemented. This page
covers the rules that apply to every endpoint, and what is planned.

## Implemented

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Liveness; the only public endpoint |
| `GET /me` | The signed-in user's profile; any role |
| `GET`, `POST /centres` | List and register centres |
| `GET`, `PATCH /centres/{id}` | Read and update a centre, including its status |
| `GET /inventory` | Stock by centre and item |
| `GET /inventory/summary` | Totals overall, by item and by centre |
| `GET /inventory/{centreId}` | One centre and its stock |
| `POST /inventory/adjustments` | Correct a quantity, with a reason |
| `GET`, `POST /donations` | List and register donations |
| `GET /donations/{id}` | Read one donation |
| `GET /audit-events` | Audit history |
| `GET /shelters` | List shelters. A shelter is added by approving its application |
| `GET /shelters/summary` | Shelters, occupants and outstanding demand of the organization |
| `GET`, `PATCH /shelters/{shelterId}` \* | Read and update a shelter, including its status |
| `PATCH /shelters/{shelterId}/occupancy` \* | Report how many people are there |
| `GET`, `PATCH /shelters/{shelterId}/stock` \* | Read and report the supplies on site |
| `GET /shelters/{shelterId}/history` \* | Audit history of a shelter and its requests |
| `GET`, `POST /application` † | Read or submit the caller's own application for a shelter account |
| `POST /application/documents` † | Get an address to upload a photo or document to |
| `GET /shelter-applications` | Applications of the organization, by status |
| `GET /shelter-applications/{applicantId}` | One application, with addresses that show its documents |
| `POST /shelter-applications/{applicantId}/decision` | Approve or reject it |
| `GET /shelter-managers` | Manager accounts of the organization, linked or not |
| `PATCH /shelter-managers/{userId}` | Link an account to a shelter, or remove the link |
| `GET`, `POST /requests` \* | List requests, and create one for each item needed |
| `GET /requests/summary` \* | Active requests by status, urgency and item |
| `GET`, `PATCH /requests/{requestId}` \* | Read and change a request |
| `POST /requests/{requestId}/cancel` \* | Cancel a request that nothing is committed to |
| `GET /requests/{requestId}/history` \* | Audit history of a request |
| `GET /demand/overview` | Available stock against outstanding demand, by item |
| `POST /requests/{requestId}/report-lower-need` \* | Say that less is needed than is already committed, which puts deliveries under review |
| `GET /dispatch/summary` | Deliveries by status, reserved and in-transit items, volunteers |
| `GET`, `POST /deliveries` | List deliveries, and publish an order |
| `GET /deliveries/available` ‡ | Open orders that the volunteer could claim now |
| `GET /deliveries/mine` ‡ | The volunteer's own deliveries |
| `GET /deliveries/{deliveryId}` § | One delivery |
| `PATCH /deliveries/{deliveryId}` | Change an order; once claimed, its quantity can only be lowered |
| `GET /deliveries/{deliveryId}/history` | Audit history of a delivery |
| `POST /deliveries/{deliveryId}/claim` ‡ | Claim an order, which reserves the stock |
| `POST /deliveries/{deliveryId}/cancel` § | Cancel before pickup; a volunteer only their own |
| `POST /deliveries/{deliveryId}/confirm-pickup` | Confirm the counted quantity at the centre |
| `POST /deliveries/{deliveryId}/arrived` ‡ | Report arrival at the shelter |
| `POST /deliveries/{deliveryId}/report-disruption` § | Report a problem, which opens a review |
| `POST /deliveries/{deliveryId}/resolve` | End a review without changes |
| `POST /deliveries/{deliveryId}/confirm-return` | Count collected supplies back in |
| `GET`, `POST /volunteers` | List volunteers, and give an account the volunteer role |
| `GET`, `PATCH /volunteers/{volunteerId}` | Read and change a volunteer, including approval |
| `GET`, `PATCH /volunteers/me` ‡ | The volunteer's own profile and availability |
| `GET`, `POST /volunteer-application` † | Read or submit the caller's own application to volunteer |
| `POST /devices`, `POST /devices/remove` † | Register an installation of the app for notifications, or remove it |
| `GET`, `POST /reallocation-plans` | List plans, and propose new destinations for supplies in transit |
| `GET /reallocation-plans/{planId}` § | One plan |
| `POST /reallocation-plans/{planId}/accept` ‡ | Accept it, which creates the new deliveries |
| `POST /reallocation-plans/{planId}/decline` ‡ | Decline it, with a reason; the delivery stays under review |
| `POST /reallocation-plans/{planId}/withdraw` | Withdraw it before that |
| `POST /deliveries/{deliveryId}/qr-token` ‡ | Make the code that the shelter scans. It replaces the one before it |
| `GET /deliveries/{deliveryId}/receipt` § | The receipt of a verified delivery |
| `POST /verification/validate` ¶ | What a scanned code stands for. Changes nothing |
| `POST /verification/confirm` ¶ | Complete the delivery with the counted quantity |
| `POST /verification/discrepancies` ¶ | Report a different count, which opens a review |
| `GET /verification/receipts` \*, `GET /verification/receipts/{deliveryId}` \* | Receipts, by shelter, volunteer, centre, item and date |
| `GET /verification/summary` | Waiting and verified deliveries, discrepancies, verified quantities by item |
| `GET /verification/discrepancies`, `GET`, `PATCH /verification/discrepancies/{discrepancyId}` | Read reports, and decide them: `RECOUNT` or `QUANTITY_CORRECTED` |

Endpoints marked \* also accept the `SHELTER` role, for the manager's own shelter only. Those marked † need only a
valid sign-in, not a role, and concern only the caller. Those marked ‡ require `VOLUNTEER`, and administrators cannot use them. Those marked § accept
`ADMIN`, and `VOLUNTEER` for their own deliveries and plans. Those marked ¶ require `SHELTER`, and nobody else can use them. Everything else except
`/health` and `/me` requires `ADMIN`.

## Rules

**Shelter managers.** The shelter comes from the manager's `Users` record. Another shelter, or a request of one, is
`NOT_FOUND`. A manager may change only `description`, `managerName`, `managerEmail`, `contactNumber` and
`deliveryHours`; any other field is refused with `FORBIDDEN`.

**Applications.** Each account has one. It needs one `ID_PROOF`, 1 to 6 `SHELTER_PHOTO` (JPEG, PNG or WebP) and at
most one `REGISTRATION_PROOF`; documents may also be PDF, and every file is at most 10 MB. A pending application cannot
be changed; a rejected one can be submitted again with its current `version`. Approval creates the shelter as active.

**Changing a request.** Send the `version` you read. `requestedQuantity` is the new total, and the outstanding
quantity is calculated from it. It cannot go below what is committed or fulfilled. A field that is left out or null
does not change; an empty string clears `notes` or `requiredBy`. A new `requiredBy` must be in the future.

**Cancelling a request.** Only when nothing is committed or fulfilled. It stays readable, with its history, and no
longer counts as demand. Nothing can be deleted, reopened or marked as fulfilled through the API.

**Reports.** An occupancy report replaces the previous one as a whole. A stock report contains only the items to
update, each with its own `version`, which is 0 for an item that was never reported.

**Demand.** `supplyGap` is demand beyond stock, and `surplus` is stock beyond demand; at most one of them is above
zero. Only active centres and active shelters count. Their inactive counterparts, and what shelters already hold, are
reported in separate fields.

**Deliveries.** Each step checks the status on the server and needs the `version` you read. The steps are in
[the architecture](architecture.md#delivery-lifecycle). An order for more than is available or outstanding is refused when it is published and again
when it is claimed.

**Verification.** `verificationCode` is the complete text of the QR code and belongs in the body only. Show its countdown from `validForSeconds`, not from
`expiresAt`, because the phone's clock may be wrong. Call `qr-token` when a person asks for a code, not on a timer: each call invalidates the code before it. It
takes no `Idempotency-Key`. To confirm, send `receivedQuantity` and the `version` from `validate` as `expectedDeliveryVersion`. Only a confirmed
delivery becomes `DELIVERED`; no other endpoint sets it. [The whole process](architecture.md#verification).

**Problem reports.** `type` says what kind of problem it is, and may be left out. `latitude` and `longitude` come together, and only if the volunteer
chose to send them. `estimatedDelayMinutes` is optional.

**Authentication.** `Authorization: Bearer <Cognito access token>`. ID tokens are refused.

**Errors** always have this shape. `fields` is filled in for `VALIDATION_FAILED`.

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Some fields need attention.",
    "fields": { "quantity": "Must be a whole number from 1 to 100,000." },
    "requestId": "..."
  }
}
```

| Status | Codes |
| --- | --- |
| 400 | `VALIDATION_FAILED`, `MALFORMED_JSON`, `INVALID_CURSOR`, `IDEMPOTENCY_KEY_REQUIRED` |
| 401 | `UNAUTHENTICATED`; API Gateway's own refusals have the body `{"message":"Unauthorized"}` |
| 403 | `FORBIDDEN`, `NOT_PROVISIONED`, `NO_SHELTER_ASSIGNED`, `SIGN_UP_CLOSED`, `VOLUNTEER_NOT_APPROVED`, `VOLUNTEER_NOT_REGISTERED` |
| 404 | `NOT_FOUND`, including records of other organizations |
| 409 | `CENTRE_INACTIVE`, `INSUFFICIENT_STOCK`, `SHELTER_INACTIVE`, `QUANTITY_BELOW_COMMITTED`, `REQUEST_CLOSED`, `REQUEST_COMMITTED`, `MANAGER_ALREADY_LINKED`, `APPLICATION_PENDING`, `APPLICATION_DECIDED`, `ACCOUNT_ACTIVE`, `STALE_VERSION`, `IDEMPOTENCY_KEY_REUSED`, `CONCURRENT_UPDATE` |
| 409, dispatch | `DELIVERY_UNAVAILABLE`, `INVALID_STATUS`, `ALREADY_COLLECTED`, `NOT_COLLECTED`, `EXCEEDS_DEMAND`, `CAPACITY_EXCEEDED`, `VOLUNTEER_BUSY`, `VOLUNTEER_UNAVAILABLE`, `VOLUNTEER_NOT_VALID`, `ACCOUNT_IN_USE`, `ALREADY_REGISTERED`, `REALLOCATION_OPEN`, `PLAN_CLOSED`, `PLAN_OUTDATED`, `DESTINATION_UNAVAILABLE`, `EDIT_REQUEST_INSTEAD`, `NOTHING_TO_REVIEW` |
| 403, 409, verification | `WRONG_SHELTER` (403), `CODE_NOT_VALID`, `CODE_EXPIRED`, `CODE_REVOKED`, `ALREADY_VERIFIED`, `DELIVERY_UNDER_REVIEW`, `QUANTITY_MISMATCH`, `DISCREPANCY_OPEN`, `DISCREPANCY_RESOLVED`, `CANNOT_CORRECT_QUANTITY` |
| 429 | API Gateway's limit for the verification endpoints, with its own body |
| 500 | `INTERNAL_ERROR` |

**Retries.** Every POST needs an `Idempotency-Key`, except those for applications, where the `version` protects
against doing something twice, and `qr-token` and `validate`. Use one key for one intended action and repeat it when
retrying. A replay returns 200 with `Idempotency-Replayed: true`; the first success returns 201.

**Pagination.** Pass `nextCursor` back as `cursor` until it is null. Do not stop at a short or empty page: filters run
after DynamoDB has read a page.

**Strict bodies.** Unknown fields, `"5"` for a number and `1.5` for a whole number are refused, not converted.

## Planned

None of these exist. Names may change when each phase is designed.

| Phase | Endpoints |
| --- | --- |
| 6 Weather | `GET /weather/forecasts`, `GET /weather/alerts` |
| 7 Allocation | `POST /allocations/proposals`, `POST /allocations/{id}/approve` |
| 8 Analytics | `GET /analytics/impact` |
