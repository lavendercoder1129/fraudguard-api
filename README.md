# FraudGuard API

FraudGuard is an Express and MongoDB REST API that assesses submitted
financial transactions using explainable risk rules. It stores assessments,
supports a fraud review workflow, and provides a protected transaction API
for analysts and administrators.

This is an educational prototype. It is not intended for production fraud
detection or financial decisions.

## Features

- Transaction creation, retrieval, replacement, partial updates and deletion.
- Explainable risk scores, levels and assessment reasons.
- Pagination, filtering, sorting and transaction time ranges.
- MongoDB persistence with schema validation and indexes.
- Authenticated bearer sessions and role-based access.
- Centralized JSON error responses, rate limits and basic security headers.
- Interactive OpenAPI documentation and automated service and API tests.

## Technology stack

- Node.js 22, Express 5, MongoDB Atlas and Mongoose
- Swagger UI and OpenAPI 3.0.3
- Node.js test runner and native HTTP client
- Git with feature branches
- Docker, Docker Compose, GitHub Actions and GitHub Container Registry

## Run locally

Prerequisites: Node.js 22 or compatible newer version, npm, and a MongoDB
database or Atlas connection string.

```bash
npm ci --ignore-scripts
cp -n .env.example .env
```

Edit `.env` and set `MONGODB_URI` to your database connection string.
The default `PORT` is 3000. Do not commit the real `.env`.

Create the first administrator once. Enter a unique passphrase of at least
15 characters when prompted in Bash.

```bash
read -r -p "Admin email: " admin_email
read -r -s -p "Admin password: " admin_password
printf '\n'
ADMIN_EMAIL="$admin_email" ADMIN_PASSWORD="$admin_password" npm run create-admin
unset admin_email admin_password
```

Start the API:

```bash
npm run dev
```

Use `npm start` to run without the development file watcher.
The health endpoint is available at <http://localhost:3000/health>.
The readiness endpoint at <http://localhost:3000/ready> reports whether
Mongoose has an active database connection.

## Interactive API documentation

Open <http://localhost:3000/api-docs/> in a browser. Swagger UI serves its
assets from the application and displays the OpenAPI specification.

1. Expand **POST /api/auth/login** under Authentication.
2. Click **Try it out**, enter the existing email and password, then click
   **Execute**.
3. Copy the token from the successful response. Click **Authorize** and paste
   only the token, without the Bearer prefix.
4. Expand a protected Transactions operation and click **Try it out**.
5. Enter parameters or a JSON body and execute the request. Check the status
   code and response.
6. Log out using **POST /api/auth/logout**, then clear the authorization
   in Swagger UI.

Authorization is not persisted across page reloads. Bearer tokens expire
after one hour. Keep tokens and passwords private.

The raw specification is at <http://localhost:3000/openapi.json> and
`docs/openapi.json`. You can import it into tools that support OpenAPI.

## API endpoints

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | /health | Public | Check service status |
| GET | /ready | Public | Check database readiness |
| POST | /api/auth/login | Public | Obtain a bearer token |
| GET | /api/auth/me | Authenticated | View current account |
| POST | /api/auth/logout | Authenticated | Revoke the current token |
| POST | /api/auth/users | Admin | Create an account |
| POST | /api/transactions | Admin or analyst | Create and assess |
| GET | /api/transactions | Admin or analyst | List and filter |
| GET | /api/transactions/:id | Admin or analyst | Retrieve by ID |
| PUT | /api/transactions/:id | Admin or analyst | Supply full input and recalculate risk |
| PATCH | /api/transactions/:id | Admin or analyst | Update selected fields |
| DELETE | /api/transactions/:id | Admin | Permanently delete |

List parameters include `page`, `limit`, `reviewStatus`, `riskLevel`,
`country`, `from`, `to`, `sortBy` and `sortOrder`. The date bounds are
inclusive and apply to transactionTime.

Example transaction input:

```json
{
  "customerRef": "cust_demo_001",
  "amount": 120000,
  "currency": "INR",
  "merchantCategory": "electronics",
  "country": "IN",
  "channel": "online"
}
```

The risk service produces a score of 60 and level high for this example,
with reasons explaining the amount and online channel. New transactions
start with pending review status.

## Risk scoring

| Rule | Points |
| --- | ---: |
| Amount at least 100,000 | 50 |
| Amount from 50,000 to below 100,000 | 30 |
| Online channel | 10 |
| Crypto or gift card merchant | 20 |

The amount rules are mutually exclusive. Scores are capped at 100. Levels
are low for scores below 30, medium for scores from 30 to below 60, and
high for scores of 60 or greater. These are illustrative rules and are not
a trained fraud prediction model.

## Architecture

```text
HTTP client / Swagger UI
          |
        Express
          |
Security and route middleware
          |
Controllers --> Risk scoring / Auth services
          |
    Mongoose models
          |
      MongoDB
```

```text
fraudguard-api/
  docs/openapi.json
  docs/deployment.md
  .github/workflows/ci-cd.yml
  Dockerfile
  compose.yaml
  src/
    app.js
    server.js
    config/
    controllers/
    middleware/
    models/
    routes/
    scripts/
    services/
  test/
  package.json
```

## Automated tests

```bash
npm test
npm run test:unit
npm run test:api
```

The test suite covers risk scoring, transaction endpoints and authentication.
API tests use mocked MongoDB operations and do not require Atlas credentials.

## Security and limitations

Passwords are stored as salted scrypt hashes. Only hashed session tokens
are stored in MongoDB. The API restricts login and API request rates per IP,
limits JSON bodies to 100 KB, and sends basic security headers. Transaction
data is shared by the authenticated fraud review team.

The rate limiter uses per-process in-memory counters. Before public
deployment, configure HTTPS and the trusted proxy for your environment,
use a shared rate-limit store for multiple instances, and review account
recovery and audit logging requirements.

## Docker and CI/CD

With Docker Engine running and a configured local `.env`, launch the API:

```bash
docker compose up --build -d --wait --wait-timeout 180
docker compose ps
curl http://localhost:3000/ready
```

The container connects to your existing MongoDB Atlas instance. No database
credentials are included in the image. Stop it with `docker compose down`.

GitHub Actions runs the automated tests and production dependency audit,
builds and checks the Docker image, and publishes the checked release image
to GitHub Container Registry after successful pushes to `main`.

Read [the deployment guide](docs/deployment.md) for the full local, GitHub,
and Docker host deployment steps.
