# FraudGuard API

A learning project that assesses submitted transactions with explainable,
rule-based risk checks and stores the results in MongoDB.

## Project status

In development. This is an educational API prototype. It is not intended
for production fraud detection or financial decisions.

## Authentication

Create the first administrator once, after setting up MongoDB in your local
untracked `.env`. In Bash, enter the credentials without displaying the password:

```bash
read -r -p "Admin email: " admin_email
read -r -s -p "Admin password: " admin_password
printf '\n'
ADMIN_EMAIL="$admin_email" ADMIN_PASSWORD="$admin_password" npm run create-admin
unset admin_email admin_password
```

Choose a unique passphrase of at least 15 characters. Start the API with
`npm run dev` and log in at `POST /api/auth/login` with an email and password
JSON body. Copy the returned token and supply it in subsequent requests as
`Authorization: Bearer <token>`. Tokens expire after one hour.
`POST /api/auth/logout` revokes the current token.

| Endpoint | Access |
| --- | --- |
| GET /health | Public |
| POST /api/auth/login | Public |
| GET /api/auth/me, POST /api/auth/logout | Authenticated |
| POST /api/auth/users | Admin |
| GET/POST/PUT/PATCH /api/transactions | Admin or analyst |
| DELETE /api/transactions/:id | Admin |

Administrators create additional accounts via `POST /api/auth/users` using
an email, password, and optional role (`analyst` by default or `admin`).
The API stores salted scrypt password hashes and SHA-256 session token hashes.
It also restricts login attempts and API requests per IP, limits JSON body
size, and sends basic security headers.

The transaction data is shared by the authenticated fraud review team.
The rate limiter stores counters in memory for a single process. Before
public deployment, configure HTTPS and a trusted proxy appropriate to the
deployment environment, use a shared rate-limit store for multiple instances,
and review account recovery and audit logging requirements.

## Automated tests

Run `npm test` for all tests, `npm run test:unit` for service tests, or
`npm run test:api` for API tests. API tests use mocked MongoDB operations
and do not require Atlas credentials.

## Planned features

- API documentation
- Docker Compose and GitHub Actions CI
