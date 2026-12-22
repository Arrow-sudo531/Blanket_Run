# WarmMesh

**Winter relief logistics for collection centres, shelters and delivery volunteers**

WarmMesh tracks donated supplies from intake to a signed-off delivery receipt. Coordinators can see which centres have stock, which shelters need supplies and who has collected each order. Shelter managers confirm what actually arrived.

[Quick start](#run-it-locally) · [Try a delivery](#try-a-delivery) · [Architecture](#architecture) · [Development](#development) · [Deployment](#deployment) · [Roadmap](docs/development-roadmap.md)

## What each person can do

| Role | Where | Main tasks |
| --- | --- | --- |
| Administrator | Web portal | Register donations, manage centres, approve applicants, compare demand with stock, publish orders and resolve discrepancies |
| Shelter manager | Web portal | Report occupancy and supplies, request items, scan delivery codes and review receipts for their shelter |
| Volunteer | Android app | Set availability, claim orders, report problems, review destination changes and present a delivery code |

The current implementation covers donation inventory, shelter requests, dispatch, QR verification and the Android volunteer app. **Impact Analytics** and the shelter portal's **Incoming Deliveries** page are planned. See the [roadmap](docs/development-roadmap.md) for remaining work and the [mobile test notes](mobile/README.md#what-was-tested) for device coverage.

## How a delivery works

Suppose a centre has **100 blankets** and a shelter requests **60**. An administrator publishes an order for **40**. The centre still has 100 available until a volunteer claims the order.

| Event | Available | Reserved | In transit | Delivered | Uncommitted demand |
| --- | ---: | ---: | ---: | ---: | ---: |
| Order published | 100 | 0 | 0 | 0 | 60 |
| Volunteer claims | 60 | 40 | 0 | 0 | 20 |
| Administrator confirms pickup | 60 | 0 | 40 | 0 | 20 |
| Volunteer reports arrival | 60 | 0 | 40 | 0 | 20 |
| Shelter confirms receipt | 60 | 0 | 0 | 40 | 20 |

Only the receiving shelter can complete the delivery. Scanning the code previews the order. Confirming the count updates the centre's inventory, the request and the shelter's on-site supplies, and creates a receipt in one transaction.

If the manager counts **38** blankets, they report the discrepancy. The delivery pauses for review. An administrator can request a recount or accept the lower quantity. Accepting 38 records the missing two as a stock adjustment and reopens that part of the request. The shelter still verifies the revised delivery with a fresh code.

For a change of destination, an administrator can propose splitting a load across shelters. The volunteer must accept the plan before the new deliveries take effect.

## Architecture

```mermaid
flowchart LR
    Web["Web portals"] --> API["API Gateway"]
    App["Android app"] --> API
    Auth["Cognito"] -->|Token verification| API
    API --> Backend["Java 21 Lambda"]
    Backend --> DB[("DynamoDB")]
    Backend -->|Temporary file access| Files["Private S3 bucket"]
    DB -->|Audit event stream| Notify["Notification Lambda"]
    Notify --> Push["Expo and FCM"]
    Push --> App
```

| Directory | Purpose |
| --- | --- |
| [web](web/) | React, TypeScript and Vite. Role-based routes, TanStack Query, Leaflet maps and browser QR scanning |
| [mobile](mobile/) | React Native, Expo Router and TypeScript. Volunteer workflows, notifications and offline access to active delivery details |
| [backend](backend/) | Java 21, Maven and AWS SAM. API handlers, business rules, DynamoDB repositories and a local test server |
| [contracts](contracts/openapi.yaml) | OpenAPI contract shared by the backend and both TypeScript clients |
| [scripts](scripts/) | PowerShell tools for checks, account provisioning, local delivery simulation and deployment |
| [docs](docs/) | [System design](docs/architecture.md), [data model](docs/database-design.md), [API guide](docs/api-documentation.md) and [roadmap](docs/development-roadmap.md) |

### Data consistency

- The backend checks the signed-in user's role against their stored profile and scopes access to their organization. A shelter manager is linked to one shelter.
- A claim checks the order, volunteer, stock and demand together. Concurrent claims cannot reserve the same order twice.
- Version checks protect edits from overwriting newer changes. Operations that accept an idempotency key reuse that key on retry to avoid duplicate submissions.
- Audit events record stock movements and decisions. The [database guide](docs/database-design.md) describes the accounting rules for cancellations, returns and reallocation.

## Run it locally

You need JDK 21 with `JAVA_HOME` pointing to it, Maven 3.9 or later, and Node.js 22.12 or 24. You do not
need Docker or an AWS account. The local API starts DynamoDB Local itself.

Run each block from the repository root in a separate PowerShell terminal. Copy the example configuration only on first setup to preserve existing settings.

1. Start the API on port 3001, with fictional demonstration records:

   ```powershell
   cd backend
   mvn -q test-compile exec:java "-Dexec.args=--seed"
   ```

2. In a second terminal, start the website on port 5173:

   ```powershell
   cd web
   npm ci
   Copy-Item .env.example .env.development.local
   npm run dev
   ```

3. Open http://localhost:5173, choose Sign in, and use a local account. The API generates a separate password for each seed account on first start. Find the email and password in `backend/.local-db/seed-passwords.local.json` (or your custom data directory). Keep this file private. Restart the updated API before using the local volunteer script. Each seed file is an
   organization of its own, so one administrator never sees the other's shelters. Sign-in leads to the portal of the account's role.

   | File | What it shows |
   | --- | --- |
   | [`seed.json`](backend/src/test/resources/local/seed.json) | A season of donations, with an administrator, who also reviews shelters that sign up |
   | [`seed-scenario.json`](backend/src/test/resources/local/seed-scenario.json) | Two centres and three shelters that need more blankets than there are, with an administrator |

**Open a shelter account.** The seed files contain none. On the sign-in page, choose Create a shelter account, then
enter the shelter's details and add a photo and an identity document. Use made-up ones. The account has no access
until the default local administrator approves it under Shelter Requests, Applications, with the buttons in the list. After a rejection, the applicant sees
the reason and can correct the application. The local server does not confirm email addresses; Cognito does.

The portal has no other way to add a shelter. An administrator can move a manager's account to another shelter on
the shelters' pages, under Portal access.

**Try the scenario.** As the scenario's administrator, open Shelter Requests, then Demand overview: 160 blankets
available, 180 requested, a gap of 20. Under Supply requests, change shelter A's request from 70
blankets to 40. The overview now shows 150 requested and a surplus of 10, the centres' stock has not
changed, and the history shows both values.

### Local data and optional Docker setup

Data is kept in `backend/.local-db`, including accounts that signed up and their documents. Leave out `--seed` with a fresh data directory to start with no
records. Seeding again never overwrites what is already there. A database from an earlier phase gains the new tables and
indexes when the API starts; its records are not touched. Signing in again is necessary after the API restarts. To try things
without touching your records, use another folder, which `mvn clean` deletes: `"-Dexec.args=--seed --data=target/scratch-db"`.

On Apple silicon, or to inspect the data with other tools, use DynamoDB Local in Docker instead:

```powershell
docker compose -f backend/docker-compose.yml up -d
$env:DYNAMODB_ENDPOINT = "http://localhost:8000"
```

Then start the API from the same terminal.

## Try a delivery

Use the default local organization for this walkthrough. Create a shelter account with fictional documents, approve it from the administrator portal, then sign in as the manager in a separate browser profile. Create a request for at least 40 blankets and choose a centre with enough stock.

1. **Administrator** — Open Dispatch Management, choose **New delivery order** and publish 40 blankets against the request.
2. **Volunteer** — Claim the order in the [Android app](mobile/README.md). To simulate the volunteer without a phone, run the following from the repository root in PowerShell.

   ```powershell
   ./scripts/local-volunteer.ps1 available
   $deliveryId = Read-Host "Enter the delivery ID shown above"
   ./scripts/local-volunteer.ps1 claim $deliveryId
   ```

3. **Administrator** — Confirm pickup with the counted quantity. Check that reserved stock falls by 40 and in-transit stock rises by 40.
4. **Volunteer** — Report arrival and show the QR code in the app. For the simulated volunteer, use the same terminal.

   ```powershell
   ./scripts/local-volunteer.ps1 arrive $deliveryId
   ./scripts/local-volunteer.ps1 code $deliveryId
   ```

5. **Shelter manager** — Open **QR Verification**, scan the code or use **No camera?** to paste the locally generated code. Count the blankets, tick the confirmation and submit.
6. **Check the result** — Find the receipt, verify that the shelter's on-site count rose by 40 and review the request history. To test a mismatch on another delivery, choose **Report quantity discrepancy** before confirming.

Run `Get-Help ./scripts/local-volunteer.ps1` for cancellation, disruption and reallocation actions. Keep delivery codes out of screenshots, logs and issues.

## Development

Install dependencies in both client directories before running the full suite. If you already installed the web dependencies during setup, skip the first three commands.

```powershell
Push-Location web
npm ci
Pop-Location
Push-Location mobile
npm ci
Pop-Location
./scripts/check.ps1
```

| Scope | Commands from that directory |
| --- | --- |
| Backend | `mvn verify` runs Java tests with DynamoDB Local |
| Web | `npm run lint`, `npm test`, `npm run build` check lint, tests, types and the production build |
| Mobile | `npm run typecheck`, `npm run lint`, `npm test` check types, lint and tests |

### Changing the API

1. Update the [OpenAPI contract](contracts/openapi.yaml), [Java routes](backend/src/main/java/com/warmmesh/handler/Routes.java) and [SAM template](backend/template.yaml) together.
2. Run `npm run gen:types` separately in `web` and `mobile`. Commit both generated files with the contract change.
3. Add tests for the affected roles and state changes. Run the full checks. [ContractTest](backend/src/test/java/com/warmmesh/unit/ContractTest.java) compares the router, deployment template and contract.

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| Sign-in stops working after an API restart | Sign in again. The local server starts a new session store. |
| A shelter or order is missing | Check that the accounts belong to the same seeded organization and that the applicant has been approved. Check volunteer availability and vehicle capacity. |
| A form reports an outdated version | Reload the latest record and review changes before submitting again. |
| Camera access is unavailable | Use localhost or HTTPS, grant camera permission, or enter the full code manually. |
| A phone cannot reach the local API | Reconnect USB and repeat the port forwarding steps in the [Android guide](mobile/README.md#run-it-on-a-phone-against-the-local-api). |

## Privacy and safe demonstrations

- Use fictional names, contact details, addresses, photos and documents for development and demonstrations. Keep real applicant records out of fixtures and bug reports.
- Keep local configuration, database files, backups, credentials and signing material out of Git. Treat all `VITE_` and `EXPO_PUBLIC_` values as visible to users.
- Leave the optional homepage demo disabled for real deployments. Enabling it displays the configured sign-in details to visitors. Use only isolated, disposable demonstration accounts. The demo reset script replaces the demonstration organization's data.
- Before accepting identity documents, define who may review them and when they must be deleted. Submitted files, including those from rejected applications, are retained. The current upload checks cover file type and size only.

## Deployment

> AWS resources can incur charges. The [roadmap](docs/development-roadmap.md#before-relying-on-it) lists cloud and device checks still needed before operational use.

With the AWS SAM CLI installed, prepare the backend package locally from the repository root.

```powershell
./scripts/deploy-backend.ps1 -PrepareOnly
```

### Backend and accounts

1. Configure the AWS CLI for the intended account. Run [deploy-backend.ps1](scripts/deploy-backend.ps1) with `-Region` and the desired `-Stage`. Review the account and proposed changes before confirming.
2. Use [create-admin.ps1](scripts/create-admin.ps1) to provision the first administrator. Supply the stack name, administrator details and organization ID privately.
3. To open registration, redeploy with `-SignupOrganizationId` set to the organization responsible for reviewing applications. Verify email delivery before inviting applicants.
4. Review shelter and volunteer applications in the administrator portal. For additional accounts, see [create-shelter-manager.ps1](scripts/create-shelter-manager.ps1) and [create-volunteer.ps1](scripts/create-volunteer.ps1). Volunteers still need registration and approval.
5. Configure the Android app with its own Cognito client. Follow the [APK build guide](mobile/README.md#build-an-apk-to-hand-out) and [notification setup](mobile/README.md#push-notifications).

### Web hosting

Connect the repository to AWS Amplify Hosting, which reads [`amplify.yml`](amplify.yml).

1. Add these environment variables in the Amplify console:

   | Variable | Value |
   | --- | --- |
   | `AMPLIFY_MONOREPO_APP_ROOT` | `web` |
   | `VITE_AUTH_MODE` | `cognito` |
   | `VITE_API_URL` | `ApiUrl` output |
   | `VITE_COGNITO_USER_POOL_ID` | `UserPoolId` output |
   | `VITE_COGNITO_CLIENT_ID` | `UserPoolClientId` output |
   | `VITE_MAP_TILE_URL` | Optional. Map images come from OpenStreetMap's public server, which is meant for light use; for a busy site, set the address of your own tile provider |

2. Add a rewrite so that page addresses work on reload: source
   `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>`, target
   `/index.html`, type `200 (Rewrite)`.
3. Run `deploy-backend.ps1` again with `-WebOrigin https://your-site.example.org` (no trailing slash). Until
   then the browser blocks the site's API calls. Later deployments remember it.

`VITE_` variables are public. Never put AWS keys in them; the API uses its IAM role.

**Removing a deployment.** Tables, the documents bucket and the user pool are kept when the stack is deleted, so that records are not
lost by accident. Retained resources may incur charges. Review retention requirements before removing data or reusing the stage name.
