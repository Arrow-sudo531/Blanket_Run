# Architecture

```
Browser (React, Amplify Hosting)     Android app (React Native)
   |  access token                      |  access token
   v                                    v
API Gateway HTTP API -- JWT authorizer (Cognito)
   |
   v
Lambda, Java 21:  handler -> service -> repository
   |
   v
DynamoDB:  Users, CollectionCentres, Donations, Inventory, Shelters, ShelterStock,
           ShelterRequests, ShelterApplications, Volunteers, Deliveries, ReallocationPlans,
           VerificationTokens, DeliveryReceipts, VerificationDiscrepancies, AuditEvents, Devices
   |  stream of AuditEvents
   v
Notification Lambda --> Expo push service --> Firebase Cloud Messaging --> Android app

Browser <-- short-lived addresses --> S3: photos and identity documents of applicants
```

## Backend

One Lambda serves every endpoint, so there is one cold start and one place for errors, logging and
authorization. A second Lambda only sends notifications.

| Package | Responsibility |
| --- | --- |
| `handler` | Routing, request decoding, error mapping. `Routes` is the endpoint table, with the roles allowed to call each one |
| `security` | Turns verified claims into a user |
| `service` | Validation, business rules, transactions |
| `repository` | DynamoDB expressions; the only code that knows attribute names |
| `model`, `dto` | Stored records, and request and response bodies |

Dependencies are wired by hand in `AppContext`. A dependency injection framework would slow down cold starts and
save little here.

## Decisions

**Identity comes from the server.** API Gateway verifies the Cognito access token. The backend then requires two
things to agree: the token's group, and the role in the `Users` record. The organization comes only from that
record. A record in another organization is reported as not found, which does not reveal that it exists.

**A shelter manager reaches one shelter.** Their `Users` record names it. `ShelterAccess` checks every request
against that record, never against a shelter ID sent by the browser, and reports other shelters as not found. An
administrator sets the link on the shelter's page, for accounts of their own organization only. Updates by the
Lambda's IAM role can change that one attribute of a user, never a role or an organization.

**Signing up gives no access.** Anybody can create a sign-in account, but without a `Users` record every endpoint
except the account's own application refuses it. Approval by an administrator adds the account to the `SHELTER` group
and, in one transaction, creates the record and the shelter. The role is a constant in `UserRepository`. IAM cannot
restrict the role inside a new record, so that limit rests on the code, with the Cognito group as a second check.

**Identity documents stay private.** Browsers exchange files with a private S3 bucket through addresses that work for
ten minutes and, for uploads, one exact type and size. The API checks the stored type and size again on submission, but
does not look inside the file or scan it for malware. Files that were never submitted are deleted after two days.
Submitted ones are kept, including those of rejected applications.

| | Administrator | Shelter manager |
| --- | --- | --- |
| Shelters | Approve applications, read, update, activate and deactivate all | Read their own; change its description, manager, contact details and delivery hours |
| Occupancy and on-site supplies | Report for any shelter | Report for their own |
| Supply requests | Create, change and cancel for any active shelter | The same, for their own |
| Applications for shelter accounts | Read, approve and reject those of their organization | Read their own, and submit it until approved |
| Summary, demand overview, centres, donations, inventory, audit | Yes | No |
| Report a lower need once supplies are committed | For any shelter | For their own |
| Deliveries, volunteers, reallocation plans | Publish orders, manage volunteers, confirm pickups and returns, decide reviews, propose plans | No |
| Verification | Read all receipts; decide discrepancies. Cannot verify | Verify deliveries to their own shelter, report a discrepancy, read its receipts |

**A volunteer reaches open orders and their own deliveries.** An administrator registers an existing sign-in account,
or a person applies in the app and an administrator approves. Until then an applicant reaches only their own application. Nobody can approve themselves, and an account with another role is refused. Every delivery endpoint takes the volunteer from the token, never
from the request. Before claiming, an approved volunteer sees an order without names and phone numbers of contacts or internal
notes. Other volunteers' deliveries are reported as not found. Only volunteers can claim, report arrival or accept a plan: an
administrator cannot do it for them. Only administrators can confirm a pickup or a return.

**An order is an offer, not a reservation.** Publishing checks stock and demand but changes neither, so several orders can compete for the
same blankets. Claiming checks everything again and reserves the stock in the same transaction. An order that has stopped fitting is
marked as blocked, with the reason, and volunteers no longer see it.

**One claim wins.** The claim transaction has conditions on the order, the volunteer, the stock, the request, the centre and the shelter.
If two volunteers claim at once, or two orders want the last stock, DynamoDB lets one through. The other is tried again against the new
state and gets a `409` that says why.

**Supplies in transit never go back to stock by themselves.** A problem, a lower need or a wrong count puts the delivery under review. An
administrator then resumes it, confirms what physically came back, or proposes other destinations, which take effect only when the volunteer
accepts. If they decline, with a reason, the delivery stays under review. Nothing is allocated automatically.

**Only the receiving shelter completes a delivery.** One endpoint sets `DELIVERED`, and it needs the volunteer's current code, a manager of
that shelter and the counted quantity. Volunteers and administrators are refused. [How it works](#verification).

**A request is only a statement of need.** `ShelterRequestService` never writes to inventory, so
creating, changing or cancelling a request cannot touch donated stock. Supplies that a shelter already holds are in
a table of their own and are never counted as available stock. `DemandService` reads both sides to compare them; it
predicts and allocates nothing.

**Changes need the current version.** Shelters, stock reports and requests carry a version. An update based on an
older one is refused with `STALE_VERSION`, and the form offers to load the latest details, so nobody overwrites
somebody else's change without seeing it.

**Submissions are idempotent.** The client creates an `Idempotency-Key` for each intended action. The donation ID
is a hash of the organization, user and key, so a retry collides with the original donation and cannot add stock
again. No separate table of keys is needed, and the protection never expires.

**Stock changes only by arithmetic.** There is no operation that sets a quantity. Donations and adjustments add to
counters inside a transaction that also writes the record explaining the change.

**The audit trail is append-only.** The code has no update or delete for donations and audit events, and the
Lambda's IAM role does not allow either. Audit events leave out donor names and contact details.

**Development sign-in cannot reach production.** `LocalServer` and `LocalAuth` are in the test source tree, so
they are not in the Lambda package. They put the same handler behind HTTP and supply the claims that API Gateway
would. In the web app, the local sign-in code is removed from production builds.

**Lists load whole, then sort in the browser.** DynamoDB cannot sort by an arbitrary column or search text. The API
filters by date, centre, item and action, and pages with cursors. The portal loads every match up to 5,000 rows, so
tables can sort and search on any column, and a CSV holds exactly what the table shows. Past the cap, the portal says
so. If an organization outgrows that, add a search index rather than a table scan.

**Reads after a write.** Stock and centre details are read consistently from the tables. The order of lists
comes from global secondary indexes, which lag slightly, so the portal refreshes once more shortly after a change.

## Delivery lifecycle

```
PENDING -- claim --> CLAIMED -- pickup --> IN_TRANSIT -- arrived --> AWAITING_VERIFICATION -- shelter verifies --> DELIVERED
   |                    |  ^                  |  ^               |  ^
 cancel               cancel| resolve         |  | resolve       |  | resolve
   v                    v   v                 v  v               v  v
CANCELLED <---------- REQUIRES_REVIEW (problem, wrong count, lower need, plan proposed, discrepancy)
   ^                        |
   +---- confirm return ----+---- volunteer accepts a plan ----> SUPERSEDED, with new IN_TRANSIT deliveries
```

| Step | Who | Stock | Request |
| --- | --- | --- | --- |
| Publish | Administrator | No change | No change |
| Claim | Volunteer | available to reserved | open to committed |
| Cancel before a claim | Administrator | No change | No change |
| Cancel after a claim, before pickup | Administrator, or the volunteer | reserved to available | committed to open |
| Confirm pickup, count matches | Administrator | reserved to inTransit | No change |
| Confirm pickup, count differs | Administrator | No change; under review | No change |
| Report arrival | Volunteer | No change | No change |
| Verify | Manager of the shelter | inTransit to delivered | committed to fulfilled |
| Report a discrepancy | Manager of the shelter | No change; under review | No change |
| Resolve it: recount | Administrator | No change | No change |
| Resolve it: accept the lower count | Administrator | missing items from inTransit to netAdjustments | missing items from committed to open |
| Confirm return | Administrator | inTransit to available; missing items to netAdjustments | committed to open |
| Accept a plan | Volunteer | No change | committed moves between the requests |

When a shelter needs less:

- **No claim yet.** The request is edited. Orders that no longer fit are marked, and can be lowered or cancelled.
- **Claimed or in transit.** The quantity cannot be edited below what is committed. The shelter or an administrator reports the lower need, and
  enough deliveries are put under review to cover the difference, those not yet collected first. A claimed order can then be lowered, which releases
  the difference at once.
- **After pickup.** The supplies are returned or reallocated. A plan can split them between up to five requests for the same item, and
  its quantities must add up to what is in transit. Each new delivery names the one it came from.

## The volunteer app

The app signs in to the same Cognito user pool with an account in the `VOLUNTEER` group and sends its access token. It needs its own app
client, so that the website and the app can be changed separately.

| Screen | Endpoint |
| --- | --- |
| Application | `GET`, `POST /volunteer-application` |
| Profile, availability | `GET`, `PATCH /volunteers/me` |
| Notifications | `POST /devices`, `POST /devices/remove` |
| Open orders | `GET /deliveries/available`: fits the vehicle, and can be claimed now |
| Claim | `POST /deliveries/{id}/claim`. On `409`, show the message and load the list again |
| My deliveries | `GET /deliveries/mine`; `GET /deliveries/{id}` for contacts and instructions |
| On the way | `POST /deliveries/{id}/arrived`, `/report-disruption`, `/cancel` (before pickup only) |
| Delivery code | `POST /deliveries/{id}/qr-token`, only when the screen opens or the volunteer asks; `GET /deliveries/{id}` every 5 seconds meanwhile |
| Receipt | `GET /deliveries/{id}/receipt` |
| New destination | `openPlanId` on the delivery; `GET /reallocation-plans/{id}`, `POST /reallocation-plans/{id}/accept`, `/decline` |

Send the `version` last read, and one `Idempotency-Key` for each tap, repeated on every retry. A lost reply is then harmless. The app asks for
changes every 15 to 30 seconds while it is open, so it does not depend on notifications. [How it is built](../mobile/README.md#how-it-is-put-together). `scripts/local-volunteer.ps1` makes the same calls.

**Notifications follow the database.** The notification Lambda reads the stream of `AuditEvents`, and those are written in the same transaction as the
change they describe, so a change that was refused notifies nobody. Messages hold no personal details. `Devices` keeps the push token of each
installation, and forgets it after 90 days without use.

## Verification

```
Volunteer's app                      API                                     Shelter portal
  Show Delivery QR  -- qr-token -->  new code, hash stored, old one replaced
  shows the code   ...............................................scans....  validate: what would be confirmed
                                                                             manager counts, ticks, confirms
                                     one transaction  <------- confirm ----  quantity, version, code
  asks every 5 s   <- DELIVERED ---  receipt          ----------------------> receipt
```

**The code** is `WARMESH:v1:<delivery ID>:<secret>`. The secret is 256 random bits; DynamoDB holds only its SHA-256 hash. It carries no
quantities, names or credentials, and whatever it claims, the server reads the delivery, shelter and quantity from its own records. It is sent in request bodies
only, and is never logged, put in an address or included in a receipt or notification.

**One code at a time.** Each delivery has one token record, so a new code replaces the one before it. A code works for 10 minutes by the server's
clock. The check compares the time itself and does not wait for DynamoDB to delete anything; records are removed 30 days later. Reporting a discrepancy
revokes the code, and a verified delivery gets no new one.

**Scanning changes nothing.** `validate` finds the delivery and says why it cannot be verified: wrong, expired, replaced or used code, another shelter, or
a delivery under review. Whether the code is right is settled first, so nobody learns about a delivery without it. `confirm` checks all of it again.

**Confirming is one transaction** over the delivery, centre stock, request, token, receipt, volunteer, the shelter's own supplies and three audit
events. Each write has a condition, so of two managers who confirm at once, one gets the receipt and the other an explanation. A repeated request with the
same key gets the receipt that exists. The volunteer is released from this delivery only, and keeps others they still have.

**The counted quantity must match exactly.** Anything else is refused and has to be reported as a discrepancy, which pauses the delivery and
moves nothing. The administrator then chooses:

| Decision | Effect |
| --- | --- |
| Recount | The delivery waits for verification again, unchanged |
| Accept the lower count | The delivery is lowered to it. The missing items leave stock as an adjustment, and the shelter needs them again |
| Confirm return, or reallocate | As for any delivery under review; the report is closed with it |

After the first two, the shelter still has to verify with a new code. No decision completes a delivery.

**Receipts** are written by that transaction, one for each delivery. The Lambda's role can create and read them, but not change or delete them.

**The shelter's supplies.** A verified delivery adds to what the shelter has on site, and its history says so. A manager's own report replaces that figure, so it must
include verified supplies and leave out those that arrived but are not verified; the form says this. A report that was started before a verification is
refused as outdated, so it cannot erase the delivery.

**The camera** stays in the browser. ZXing decodes the picture on the device, prefers the rear camera, and the stream is stopped on a result, on closing and
when the page is left. Without a camera, the manager can type the complete code, which the app shows on request. A delivery ID is not enough.

## Web app

| Folder | Responsibility |
| --- | --- |
| `features/<module>` | API calls, queries and labels of one module. Future modules hold a `module.ts` that describes their placeholder |
| `pages/admin`, `pages/shelter` | The two portals. Both use the layout, route guard and shelter components below; `usePortal` decides where links lead |
| `components/common`, `layout`, `ui` | Reusable table, form, state and navigation parts; `ui` is shadcn/ui |
| `components/inventory`, `shelters`, `dispatch`, `audit` | Dialogs, panels and charts of one module |
| `services` | The Axios client and the authentication providers |
| `schemas` | Zod schemas that mirror the contract's limits |
| `types` | Generated from the OpenAPI contract |

The homepage at `/` is public and asks the API for nothing. `/portal` sends whoever is signed in to the portal of their role, and everybody else to
`/login`. The homepage has its own colours, set by `.quiet-utility` in `index.css`. Its photo is licensed; `pages/home/heroPhoto.ts` holds the credit.

Maps use React Leaflet with OpenStreetMap images. The browser asks the tile server for the area it shows, so that
server learns roughly where a user is looking; `VITE_MAP_TILE_URL` changes the provider. Coordinates can always be
typed instead.

The dispatch map joins the two ends of a claimed delivery with a dashed line. It is not a route, distances are labelled as straight lines, and no
volunteer position is collected or shown.

Filters live in the URL, so a filtered view can be linked to and survives a reload.

## Planned infrastructure

None of this is provisioned yet.

| Service | Purpose |
| --- | --- |
| S3 | Donation photographs, uploaded with presigned URLs; `Donations.photoKeys` is reserved for the keys |
| DynamoDB Streams | Start reallocation when stock or deliveries change |
| SNS | Notifications by email or text message |

## Operations

Each request writes one JSON log line with its route, status, duration, request ID and user ID. Logs never include
tokens, names, contact details or request bodies. Error responses carry the same request ID.

Known limits:

- There are no CloudWatch alarms.
- The website does not set a content security policy.
- Passwords are reset by an operator, not by the user.
- Administrators are created by script. Shelters sign up; a further manager for an existing shelter needs the script.
- Nothing tells an administrator about a new application, or an applicant about the decision, outside the portal.
- Documents are not deleted automatically once an application is decided.
- A volunteer stays assigned after arrival, and so cannot claim again, until the shelter has verified the delivery.
- Nobody can verify for a shelter without a working manager account. The supplies then have to be returned or reallocated.
- A count above the expected quantity, damaged supplies and wrong items have no accounting of their own. They are recorded in the report, and end in a
  recount, a return or a reallocation. Extra items are registered as a donation or adjustment by hand.
- Accepting a lower count writes the missing items off. If they turn up, add them with a stock adjustment.
- A receipt is saved as a PDF with the browser's print dialog. Nothing generates a file on the server.
- The app shows the result of a verification within a few seconds by asking, not by being told.
- A lower need can only be reported again once the delivery it paused has been decided.
- Shelter managers cannot see deliveries on their way; they see the committed quantity, and a delivery once its code is scanned.
- Problems of unclaimed orders are worked out when the list is read, from current stock and demand.
- The shelter and demand summaries are calculated from every shelter and active request each time they are asked
  for. That is simple and always right, but an organization with thousands of them will want stored totals.
