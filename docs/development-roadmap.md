# Development roadmap

| Phase | Module | Status |
| --- | --- | --- |
| 1 | Donation Inventory | Complete locally; not yet deployed |
| 2 | Shelter Requests | Complete locally; not yet deployed |
| 3 | Dispatch Management | Complete locally; not yet deployed |
| 4 | Volunteer app for Android | Tested on one phone with the local API; not yet with Cognito or push notifications |
| 5 | QR Verification | Complete locally with stored data; not yet deployed. Scanning with a real camera has not been tried |
| 6 | Weather Monitoring | Planned |
| 7 | Intelligent Allocation | Planned |
| 8 | Impact Analytics | Planned |

## Before relying on it

Deploy to a `dev` stack and check what local testing cannot: Cognito sign-in, including the first password
change; the API Gateway authorizer; CORS from the Amplify address; and the IAM policy against the real service.
Do it once with an administrator and once with a shelter manager. Then sign up as a new shelter: the emailed code, the
uploads to S3 from the browser, and access after approval without signing in again. Finally register a volunteer, and run a delivery
through verification, with two volunteers claiming the same order at once, and the shelter scanning with a phone's browser.

## Adding a module

1. Describe the endpoints in `contracts/openapi.yaml`, then run `npm run gen:types` in `web` and `mobile`.
2. Add tables and routes to `backend/template.yaml`, with only the IAM actions the new code calls.
3. Add a repository and a service, wire them in `AppContext`, and list the endpoints in `Routes` with their roles.
4. Build the pages under the module's `features` folder and replace its placeholder route in `App.tsx`.

`ContractTest` fails until steps 1 to 3 agree.

## 2. Shelter Requests

Done: shelter sign-up with approval, the shelter directory, occupancy and on-site supplies, supply requests with their history, the
demand overview, and the portal for shelter managers.

What it leaves ready for later phases:

| For | Use |
| --- | --- |
| Weather | `Shelters` coordinates, `currentOccupancy`, `expectedOccupancy` and `capacity`; `ShelterStock` with the time of each report |
| Allocation | Active `ShelterRequests` with `openQuantity`, `urgency` and `requiredBy`; `GET /demand/overview` for the totals |
| Dispatch | `committedQuantity` and `fulfilledQuantity`. `RequestStatus.of` derives the status from them |

Left out on purpose: a request has no confirmation step.

## 3. Dispatch Management

Done: the command centre, delivery orders with their whole lifecycle up to arrival, volunteers, cancellation, returns, reallocation with
splits, the history, and the volunteer app with its sign-up and notifications.

Still to do for this module:

- Run the volunteer app in `mobile/` with Cognito and push notifications, as a release build, and on more phones. [What was tested](../mobile/README.md#what-was-tested).
- Emails or portal alerts for administrators about claims and problems.
- Incoming deliveries in the shelter portal.
- Sending an order to a chosen volunteer, who accepts or declines it.
- More control over volunteer accounts: details, rejection, suspension with a reason, invitations, password reset.
- Running the app without a cable, over Wi-Fi, before AWS is used.

## 5. QR Verification

Done: one-time codes in the app, the shelter's scanner and confirmation, discrepancies with an administrator's decision, receipts, and the
verification module of the admin portal. [How it works](architecture.md#verification).

Still to do for this module:

- Scan a phone's screen with a real camera, in the browsers that shelters use. [What was tested](../mobile/README.md#what-was-tested).
- Emails or portal alerts for administrators about new discrepancies.
- Accounting for partly damaged or wrong supplies, if it turns out to be needed. They are returned or reallocated as a whole for now.

What it leaves ready: `DeliveryReceipts` is the record of what reached whom and when, for analytics; `GET /verification/summary` has the totals.

## 6. Weather Monitoring

A scheduled EventBridge rule starts a separate Lambda that stores forecasts and derives risk and shortage alerts.

- Uses the coordinates of centres and shelters.
- Compares expected demand with `available`, which `GET /inventory/summary` already provides.
- The maps of the shelter module (`components/shelters/ShelterMap`) can show the results. Placeholder pages for both
  portals exist at `/admin/weather` and `/shelter/weather`.

## 7. Intelligent Allocation

Proposes which centre supplies which shelter. An administrator approves before anything moves; an approved proposal becomes a delivery order.

- The algorithm goes in `com.warmmesh.algorithm` as pure functions, so it can be tested without AWS.
- Inputs: available stock, outstanding demand, weather risk and distance. Agree on the fairness measure first, and
  show it with each proposal.


## 8. Impact Analytics

Fulfilment, verified deliveries, stock consistency and distribution efficiency.

- Computed from donations, audit events and delivery receipts. Show only what was measured.

## Smaller items left

- Donation photographs: S3 with presigned uploads, filling in `photoKeys`
- Inviting a further manager to an existing shelter from the portal; linking accounts already works
- Emails about new applications and decisions
- A retention period for identity documents
- Password reset by the user
- Sign-in for collection centre staff, limited to their own centre
- CloudWatch alarms for errors and throttling
