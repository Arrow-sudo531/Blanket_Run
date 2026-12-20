# WarmMesh

Winter relief logistics: collection centres, shelters, administrators and delivery volunteers on one
shared backend.

Four modules and the volunteers' app work so far. The other three modules are placeholder pages; see [the roadmap](docs/development-roadmap.md).

- **Donation Inventory.** Administrators register donations, manage collection centres, see stock by centre
  and item, correct stock with a reason, and review an audit history that cannot be edited.
- **Shelter Requests.** Administrators approve shelters, follow their occupancy and supplies, and compare
  demand with stock. Shelters sign up with photos and an identity document, and get access only once an
  administrator approves them. Shelter managers have a portal of their own, where they report occupancy and on-site
  supplies and create, change and cancel requests. A request never reserves or moves donated stock.
- **Dispatch Management.** Administrators publish delivery orders, manage volunteers, confirm pickups, and handle
  cancellations, problems and new destinations. An order is an offer: stock is reserved only when a volunteer claims it.
- **QR Verification.** The volunteer shows a one-time code, and the receiving shelter scans it, counts the supplies and confirms. Only then
  is a delivery completed, with its stock, the request, the shelter's supplies and a receipt. A different count goes to an administrator.
- **Volunteer app.** Volunteers apply, claim deliveries, report problems, answer new destinations, report arrival and show the delivery code from
  an Android app. [What was tested on a phone](mobile/README.md#what-was-tested).

| Folder | Contents |
| --- | --- |
| `web/` | React, TypeScript and Vite website: the admin portal and the shelter portal |
| `backend/` | Java 21 Lambda, AWS SAM template, local development server |
| `contracts/` | OpenAPI contract, the source of the web app's types |
| `mobile/` | The volunteers' Android app: React Native and Expo. [Run and build it](mobile/README.md) |
| `docs/` | [Architecture](docs/architecture.md), [database](docs/database-design.md), [API](docs/api-documentation.md), [roadmap](docs/development-roadmap.md) |
| `scripts/` | Run all checks; deploy; create accounts; act as a test volunteer locally |

## Run it locally

You need JDK 21 with `JAVA_HOME` pointing to it, Maven 3.9 or later, and Node.js 22.12 or 24. You do not
need Docker or an AWS account: the local API starts DynamoDB Local itself.

1. Start the API on port 3001, with fictional demonstration records:

   ```powershell
   cd backend
   mvn -q test-compile exec:java "-Dexec.args=--seed"
   ```

2. In a second terminal, start the website on port 5173:

   ```powershell
   cd web
   npm install
   Copy-Item .env.example .env.development.local
   npm run dev
   ```

3. Open http://localhost:5173, choose Sign in, and use an account from one of the seed files. Each file is an
   organization of its own, so one administrator never sees the other's shelters. Sign-in leads to the portal of the account's role.

   | File | What it shows |
   | --- | --- |
   | [`seed.json`](backend/src/test/resources/local/seed.json) | A season of donations, with an administrator, who also reviews shelters that sign up |
   | [`seed-scenario.json`](backend/src/test/resources/local/seed-scenario.json) | Two centres and three shelters that need more blankets than there are, with an administrator |

**Open a shelter account.** The seed files contain none. On the sign-in page, choose Create a shelter account, then
enter the shelter's details and add a photo and an identity document. Use made-up ones. The account has no access
until `admin@warmmesh.test` approves it under Shelter Requests, Applications, with the buttons in the list. After a rejection, the applicant sees
the reason and can correct the application. The local server does not confirm email addresses; Cognito does.

The portal has no other way to add a shelter. An administrator can move a manager's account to another shelter on
the shelters' pages, under Portal access.

**Try the scenario.** As the scenario's administrator, open Shelter Requests, then Demand overview: 160 blankets
available, 180 requested, a gap of 20. Under Supply requests, change shelter A's request from 70
blankets to 40. The overview now shows 150 requested and a surplus of 10, the centres' stock has not
changed, and the history shows both values.

**Try a delivery.** Use any administrator whose organization has stock and an approved shelter with a request.

1. Under Dispatch Management, choose New delivery order, and publish 40 blankets. The centre's stock does not change yet.
2. Nobody can claim it in the portal, because only volunteers may. They do it in [the app](mobile/README.md). Without a phone, this script calls the same API with a
   test account (`volunteer@warmmesh.test` for `seed.json`, `volunteer.a@warmmesh.test` for the scenario):

   ```powershell
   ./scripts/local-volunteer.ps1 available
   ./scripts/local-volunteer.ps1 claim DEL-...
   ```

   Available falls by 40 and reserved rises by 40.
3. Confirm the pickup in the portal with the counted quantity. The 40 move from reserved to in transit.
4. Report the arrival with `./scripts/local-volunteer.ps1 arrive DEL-...`. The delivery now waits for the shelter.
5. Sign in as the shelter's manager, preferably in a private window, and open QR Verification. Scan the code in the app, or print one with the
   script and paste it under "No camera?":

   ```powershell
   ./scripts/local-volunteer.ps1 code DEL-...
   ```

6. Count 40, tick the statement and confirm. The 40 move from in transit to delivered, the request is fulfilled by 40, the shelter has
   40 more on site, and both portals and the app show the receipt. Entering 35 is refused: choose Report quantity discrepancy, and decide
   it as the administrator under QR Verification, Discrepancies.

`Get-Help ./scripts/local-volunteer.ps1` lists the other steps, such as reporting a problem, or accepting or declining a new destination. The
script only talks to this computer.

Data is kept in `backend/.local-db`, including accounts that signed up and their documents. Delete that folder to start again. Leave out `--seed` to start with no
records. Seeding again never overwrites what is already there. A database from an earlier phase gains the new tables and
indexes when the API starts; its records are not touched. Signing in again is necessary after the API restarts. To try things
without touching your records, use another folder, which `mvn clean` deletes: `"-Dexec.args=--seed --data=target/scratch-db"`.

On Apple silicon, or to inspect the data with other tools, use DynamoDB Local in Docker instead:

```powershell
docker compose -f backend/docker-compose.yml up -d
$env:DYNAMODB_ENDPOINT = "http://localhost:8000"
```

Then start the API from the same terminal.

## Check it

```powershell
./scripts/check.ps1
```

This runs the backend tests (against an in-memory DynamoDB Local, with tables created from
`template.yaml`), then the lint, tests and type checks of the website and the app, and the website's production build.

After changing `contracts/openapi.yaml`, run `npm run gen:types` in `web` and in `mobile`. A backend test fails if the
contract, the SAM template and the router do not list the same endpoints.

## Deploy it

> Nothing has been deployed yet. `sam build` works and the packaged API has been run against DynamoDB Local,
> but API Gateway, Cognito sign-in and sign-up, push notifications, document storage in S3, the IAM policy and Amplify have not been exercised on AWS. Deploying
> creates billable AWS resources.

**Check that it is ready.** This runs every check and builds the Lambda package. It never contacts your AWS
account. It needs the SAM CLI (`winget install Amazon.SAM-CLI`).

```powershell
./scripts/deploy-backend.ps1 -PrepareOnly
```

**Backend.** This also needs the AWS CLI (`winget install Amazon.AWSCLI`) and credentials for the target
account. The script shows which account it will use, then the planned changes, and asks before making them.

```powershell
./scripts/deploy-backend.ps1 -Region ap-south-1
```

`-Stage` is `dev` unless you say otherwise. The outputs printed at the end are used below.

**First administrator.** Nobody can assign themselves a role, so create the account with:

```powershell
./scripts/create-admin.ps1 -StackName warmmesh-dev -Email you@example.org -Name "Your Name" -OrganizationId org-your-organization
```

**Let shelters sign up.** Sign-up is closed until you name the organization whose administrators review the
applications. Run this once; later deployments remember it.

```powershell
./scripts/deploy-backend.ps1 -Region ap-south-1 -SignupOrganizationId org-your-organization
```

Cognito's built-in email sends only a small number of confirmation codes a day. Connect Amazon SES to the user pool
before opening sign-up to many people. You will be storing identity documents: decide who may read the bucket and
how long to keep them.

**A further manager for a shelter.** Create the account with the shelter's ID, which is on its page:

```powershell
./scripts/create-shelter-manager.ps1 -StackName warmmesh-dev -Email manager@example.org -Name "Their Name" -ShelterId SHL-0123456789ABCDEF
```

The organization comes from the shelter. Administrators can later move the account to another shelter in the portal,
under Portal access on the shelters' pages.

**Volunteers.** Where sign-up is open, volunteers apply in the app, and an administrator approves them under Dispatch Management,
Volunteers. Or create the account with the script below, and register it on the same page. Either way, only an administrator's approval lets
them claim deliveries. The app needs the outputs `ApiUrl`, `UserPoolId` and `MobileUserPoolClientId`; see [how to build it](mobile/README.md#build-an-apk-to-hand-out).

```powershell
./scripts/create-volunteer.ps1 -StackName warmmesh-dev -Email volunteer@example.org -Name "Their Name"
```

**Delivery codes** work for 10 minutes. To change that, set the template's `VerificationTokenMinutes` parameter, from 1 to 60. The shelter's scanner
needs a camera, and browsers offer one only to pages with an `https` address or on `localhost`. Amplify's addresses are `https`.

**Website.** Connect the repository to AWS Amplify Hosting, which reads [`amplify.yml`](amplify.yml).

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
3. Run `deploy-backend.ps1` again with `-WebOrigin https://your-amplify-address` (no trailing slash). Until
   then the browser blocks the site's API calls. Later deployments remember it.

`VITE_` variables are public. Never put AWS keys in them; the API uses its IAM role.

**Removing a deployment.** Tables, the documents bucket and the user pool are kept when the stack is deleted, so that records are not
lost by accident. Delete them yourself if you really want them gone; the
same stage cannot be deployed again while the old tables exist.

## Public demonstration

The homepage can offer judges and visitors ready-made accounts of a demonstration organization,
`org-warmmesh-demo`, which holds fictional centres, shelters, volunteers and deliveries at every stage.

```powershell
./scripts/demo-data.ps1 -StackName warmmesh-dev -Region ap-south-1
```

The script deletes every record of `org-warmmesh-demo`, and nothing else, then fills it again through the API's own code
and replaces the demonstration's sign-in accounts. Run it again to reset the demonstration. The three published
passwords are kept in `demo-accounts.local.json`, which git ignores; the homepage shows them once the `VITE_DEMO_`
variables in [`web/.env.example`](web/.env.example) are set in Amplify. Without those variables there is no demo section.

While the demonstration runs, the stack's `SignupOrganizationId` is `org-warmmesh-demo`, so shelters and volunteers who
sign up join it. Set it back to your own organization afterwards.
