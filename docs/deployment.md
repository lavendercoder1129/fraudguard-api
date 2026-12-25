# FraudGuard deployment guide

## 1. Prerequisites

- Docker Engine (or Docker Desktop) and Docker Compose.
- A configured `.env` containing the working MongoDB Atlas URI and optional PORT.
- A GitHub repository for the CI/CD workflow.
- For a remotely accessible deployment, a Docker host that you control.

Your existing administrator and transactions live in MongoDB Atlas. They are
not copied into the image and do not need recreating on container restarts.

## 2. Build and deploy locally

Stop any development server using the same port first.

```bash
docker compose up --build -d --wait --wait-timeout 180
docker compose ps
curl -i http://localhost:3000/health
curl -i http://localhost:3000/ready
```

Use <http://localhost:3000/api-docs/> to log in and access transactions.
The image runs Node as an unprivileged user, initializes its runtime
environment from Compose, and uses the readiness endpoint for its healthcheck.
The container listens inside Docker on port 3000. The host port is set by
PORT and binds to 127.0.0.1. Use an alternate host port if needed:

```bash
PORT=3001 docker compose up -d --build --wait --wait-timeout 180
```

If readiness fails, inspect logs:

```bash
docker compose logs --tail=100 api
```

Check the Atlas connection URI and network access rules for the host.
Stop the application with `docker compose down`. This does not delete Atlas
data.

To create an administrator on a new database only, use the existing
`npm run create-admin` command or its equivalent inside the container:

```bash
read -r -p "Admin email: " ADMIN_EMAIL
read -r -s -p "Admin password: " ADMIN_PASSWORD
printf '\n'
ADMIN_EMAIL="$ADMIN_EMAIL" ADMIN_PASSWORD="$ADMIN_PASSWORD" docker compose run --rm -e ADMIN_EMAIL -e ADMIN_PASSWORD api node src/scripts/createAdmin.js
unset ADMIN_EMAIL ADMIN_PASSWORD
```

## 3. Publish the Git repository

Create an empty repository named fraudguard-api in your GitHub account.
Choose public or private visibility according to your preference. Do not
initialize it with another README, license, or .gitignore.

From your local repository, after merging the feature branch:

```bash
git remote add origin https://github.com/YOUR_USERNAME/fraudguard-api.git
git push -u origin main
```

If an origin remote is already configured, inspect it with `git remote -v`
and use the existing correct repository URL.

The .gitignore excludes .env. Verify that credentials are not tracked before
pushing. GitHub Actions needs no Atlas URI because the automated tests and
container smoke checks avoid live database operations.

## 4. Continuous integration and delivery

The workflow in `.github/workflows/ci-cd.yml` runs on pushes to main, pull
requests targeting main, and manual dispatches.

- **test:** installs locked dependencies, runs the test suite, and audits
  runtime dependencies for high or critical vulnerabilities.
- **container:** builds the production Docker image and checks health,
  readiness without a database, Swagger UI, and protected access.
- **publish:** runs only on main after the above jobs pass. It builds and
  checks the release image, then publishes it to GitHub Container Registry
  using the workflow's built-in GITHUB_TOKEN.

Open the repository's **Actions** tab to review all three jobs. The
published tags are:

```text
ghcr.io/your_username/fraudguard-api:latest
ghcr.io/your_username/fraudguard-api:<full_git_commit_sha>
```

GitHub package names are lowercase. The SHA tag is useful for deploying
a particular build or rolling back to a previous build. The package's
visibility may differ from the repository's visibility. For a private
package, authenticate on the deployment host using credentials authorized
to read packages.

## 5. Deploy the published image on a Docker host

Copy the repository's compose.yaml to a directory on your Docker host and
create a private .env there with the Atlas URI. The host must be permitted
by Atlas network access rules. For a private registry image, log in to
ghcr.io first with a credential that has read access to the package.

```bash
docker login ghcr.io
export FRAUDGUARD_IMAGE=ghcr.io/your_username/fraudguard-api:latest
docker compose pull api
docker compose up -d --no-build --wait --wait-timeout 180
docker compose ps
curl -i http://localhost:3000/ready
```

For an exact release, substitute the full commit SHA for latest. To roll back,
select a previous SHA, pull the image again, and repeat the up command.

The Compose configuration exposes the API only on the host loopback interface.
For a remote demo, use an SSH tunnel or configure a reverse proxy with HTTPS.
Configure a trusted reverse proxy and appropriate rate limits before exposing
the API to the public internet. The current deployment guide does not provision
a cloud server or automatically deploy to one. Publishing the image is the
continuous delivery step, and deploying it to your chosen host is the final
release step.
