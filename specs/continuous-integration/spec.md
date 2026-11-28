# Feature: Continuous Integration

## Blueprint

### Context
Every change to `master` must be proven buildable and tested before it lands. Continuous Integration runs the backend, frontend, authenticated E2E, Terraform, PBI file, and ASCII checks on GitHub Actions for every pull request targeting `master` and every push to `master`, and exposes a single required status check that branch protection relies on. The scope is CI only; deployment is out of scope until an Azure environment exists (`infrastructure/terraform/main.tf` defines no resources yet).

The existing integration tests and E2E harness were written local-first against SQL Server LocalDB, which only runs on Windows, while the E2E mock OIDC issuer is a Linux container. CI therefore runs on Linux runners against a SQL Server service container, with the SQL Server connection made configurable and LocalDB kept as the local default.

### Architecture
- **Workflow:** `.github/workflows/ci.yml`, a single workflow.
  - **Triggers:** `pull_request` targeting `master`, `push` to `master`, `workflow_dispatch`.
  - **Concurrency:** one group per ref; a newer run cancels an in-progress run for the same pull request. Runs on `master` are never cancelled.
  - **Jobs** (all on `ubuntu-latest`):
    | Job | Runs when | Steps |
    |-----|-----------|-------|
    | `changes` | always | `dorny/paths-filter` computes which areas changed |
    | `backend` | `backend/**` changed | restore, build, `dotnet format --verify-no-changes`, unit tests (`CocAssistant.Api.Tests`, `CocAssistant.Identity.Tests`, `CocAssistant.CampaignPlay.Tests`) with trx results in the job summary |
    | `backend-integration` | `backend/**` changed | `CocAssistant.Api.IntegrationTests` against a `mcr.microsoft.com/mssql/server:2022-latest` service container |
    | `frontend` | `frontend/**` changed | `npm ci`, `generate-routes` (the gitignored TanStack route tree), `lint`, `build` (includes `tsc -b`), `test`, `build-storybook` |
    | `e2e` | `backend/**`, `frontend/**`, or `e2e/**` changed | 4-shard Playwright chromium matrix (`E2E (shard N/4)`, `fail-fast: false`), each shard with its own SQL Server service container, 2 workers, blob report plus server logs uploaded per shard |
    | `merge-reports` | `backend/**`, `frontend/**`, or `e2e/**` changed | merges the shard blob reports into one HTML report artifact and the `E2E tests` check run |
    | `terraform` | `infrastructure/**` changed | `terraform fmt -check`, `terraform init -backend=false`, `terraform validate` |
    | `actionlint` | workflow, action, or tool change | `npm ci`, `typecheck`, `test`, and `check` (actionlint over `.github/workflows/`, shellcheck and pyflakes off) in `tools/actionlint/` |
    | `deploy-build` | pull request touching `backend/**` or `frontend/**` | runs the shared `.github/actions/build-*` build steps with non-secret placeholders; no Azure login, no push, no secrets |
    | `backlog` | always | `npm ci`, `typecheck`, `test`, and `check` (`--check` on every PBI file, see `docs/backlog.md`) in `tools/backlog/` |
    | `ascii` | always | `npm ci`, `typecheck`, `test`, and `check` (non-ASCII characters in tracked files, minus the exclusions and baseline in `tools/ascii-check/src/asciiPolicy.ts`) in `tools/ascii-check/` |
    | `worktrees-tool` | `tools/worktrees/**` changed | `npm test` (`node:test`, no dependencies, so no install) in `tools/worktrees/` |
    | `ci-success` | always | aggregates the results of all jobs above; the only required status check |
  - A change to `.github/workflows/**`, `.github/actions/**`, `global.json`, `.nvmrc`, or `.config/dotnet-tools.json` runs every job. A `push` to `master` runs every job.
  - Caches: NuGet packages, npm for `frontend/package-lock.json`, `e2e/package-lock.json`, `tools/backlog/package-lock.json`, `tools/ascii-check/package-lock.json`, and `tools/actionlint/package-lock.json`, Playwright browsers keyed on the Playwright version.
- **Workflow lint:** `node tools/actionlint/src/cli.ts` from the repo root lints `.github/workflows/` with the pinned actionlint (version and sha256 in `tools/actionlint/src/actionlintPin.ts`); the binary is never downloaded ad hoc. The `actionlint` CI job runs the same command, and the pre-commit hook runs it when a workflow or action file is staged.
- **SQL Server connection configuration:**
  - Environment variable `COC_SQLSERVER_CONNECTION` holds the server portion of a connection string (server, credentials, `TrustServerCertificate`) without a database.
  - Each consumer appends its own database name: `CocAssistantIdentityTests` (`backend/tests/CocAssistant.Api.IntegrationTests/IdentityApiFactory.cs`), `CocAssistantCampaignPlayMigrationTests` (`backend/tests/CocAssistant.Api.IntegrationTests/CampaignPlayMigrationTests.cs`), and `CocAssistantE2E` (`e2e/playwright.config.ts`, `e2e/globalSetup.ts`).
  - When the variable is unset, each consumer uses `Server=(localdb)\mssqllocaldb;Trusted_Connection=True;MultipleActiveResultSets=true` with its database name, matching current local behavior.
  - The .NET connection-string helper lives in `backend/tests/CocAssistant.Api.IntegrationTests` and is built on `SqlConnectionStringBuilder`. A TypeScript helper in `e2e/` serves `playwright.config.ts` and `globalSetup.ts`.
- **E2E in CI:**
  - The dev certificate is generated per run with `dotnet dev-certs https --export-path e2e/.certs/dev-cert.pfx --password <committed password> --format Pfx`, and `COC_E2E_CERT_PASSWORD` is set from the same value. The password is the one committed in `e2e/docker/mock-oauth2-config.json`. The same certificate is added to the runner's OpenSSL trust store, because the API fetches the mock issuer's OIDC metadata over HTTPS; the browser relies on Playwright's `ignoreHTTPSErrors`.
  - The mock OIDC issuer is started by Playwright's `webServer` via `docker compose -f e2e/docker/docker-compose.e2e.yml up`.
  - Under `CI`, Playwright uses the `list` reporter in the console and each shard writes a blob report to `e2e/blob-report/`; there is no separate API build step because each shard's `api` server command builds `backend/src/CocAssistant.Api` once with `dotnet build --disable-build-servers` and then runs the built DLL.
  - `merge-reports` downloads the shard blob reports, runs `npx playwright merge-reports --reporter html,junit`, publishes the `E2E tests` check run from `e2e/results.xml` via `dorny/test-reporter`, and uploads the merged HTML report.
  - Every shard uploads its blob report and `e2e/logs/*.log` on success and on failure; the merged HTML report is uploaded on every run. All artifacts are retained 7 days.
- **Toolchain versions:** `global.json` (.NET SDK 10.0.x, `rollForward: latestFeature`) and `.nvmrc` (Node 24) at the repo root are the single source of truth. The workflow reads them through `global-json-file` and `node-version-file`.
- **Workflow supply chain:** `.github/dependabot.yml` updates the `github-actions` ecosystem.
- **Branch protection on `master`:** a pull request is required before merging, `ci-success` is a required status check, and zero approvals are required.
- **Dependencies:**
  - Depends on: GitHub Actions hosted Ubuntu runners, the SQL Server container image, `ghcr.io/navikt/mock-oauth2-server` (pinned in `e2e/docker/docker-compose.e2e.yml`), the pinned `dotnet-ef` local tool (`.config/dotnet-tools.json`).
  - Depended on by: branch protection on `master`; the E2E coverage requirement for user-visible changes in `CLAUDE.md`.
- **Decision record:** `docs/adr/0004-ci-on-github-actions-with-sql-server-service-container.md`. Local harness usage is documented in `docs/e2e/authenticated-harness.md`.

### Constraints
- The workflow's default token permission is `contents: read`. Jobs request any broader permission explicitly at the job level.
- Third-party actions are referenced by full commit SHA.
- The workflow uses no repository secrets. The SQL Server SA password is a literal scoped to the ephemeral service container, and the E2E certificate password is the documented, committed mock-only value.
- The integration test suite and E2E suite run against SQL Server through the same code paths locally (LocalDB) and in CI (service container); only `COC_SQLSERVER_CONNECTION` differs.
- `e2e/e2e-out.txt`, `e2e/logs/`, `e2e/blob-report/`, and `frontend/test-results/` are untracked and covered by `.gitignore`.

## Contract

### Definition of Done
- [ ] `.github/workflows/ci.yml` exists and its run on the introducing pull request completes with `ci-success` passing.
- [ ] A push to `master` runs every job and does not cancel an earlier in-progress `master` run.
- [ ] `CocAssistant.Api.IntegrationTests` passes in CI against the SQL Server service container and passes locally against LocalDB with `COC_SQLSERVER_CONNECTION` unset.
- [ ] The full Playwright suite passes in the `e2e` job.
- [ ] xUnit tests cover the .NET connection-string helper for both the unset (LocalDB fallback) and set (configured server plus consumer database name) cases.
- [ ] `global.json`, `.nvmrc`, and `.github/dependabot.yml` exist and the workflow reads the toolchain versions from the first two.
- [ ] `e2e/e2e-out.txt` and `frontend/test-results/.last-run.json` are removed from git and ignored.
- [ ] ADR 0004 exists, and `docs/e2e/authenticated-harness.md` documents `COC_SQLSERVER_CONNECTION` and CI certificate generation and no longer lists a CI workflow as out of scope.
- [ ] Branch protection on `master` requires a pull request and the `ci-success` check.

### Regression Guardrails
- `ci-success` remains the single required status check, and it fails whenever any job it aggregates fails or is cancelled.
- A skipped job (no relevant changes) never causes `ci-success` to fail.
- The `backlog` job runs on every pull request and push, and a PBI file that fails `--check` fails `ci-success`.
- The `ascii` job runs on every pull request and push, and a non-ASCII character in a scanned file fails `ci-success`.
- Every `push` to `master` runs every job regardless of changed paths, except `deploy-build`: it runs on pull requests only, because `deploy-dev` runs the same steps on `master` a few minutes later.
- The `actionlint` job runs on every `push` to `master` and on pull requests that touch `.github/workflows/**`, `.github/actions/**`, or `tools/actionlint/**`; an invalid workflow file fails `ci-success`.
- The `deploy-build` job has `contents: read` only, with no `id-token`, `packages` or `environment`, and makes no Azure or GHCR push access and reads no secret.
- With `COC_SQLSERVER_CONNECTION` unset, integration tests and the E2E harness target LocalDB exactly as before.
- Each SQL Server consumer keeps its own database name; consumers never share a database through the connection helper.
- The workflow runs without repository secrets.

### Scenarios
```gherkin
Scenario: A pull request to master is checked
  Given a pull request targeting master
  When the pull request is opened or receives a new commit
  Then the CI workflow runs
  And the ci-success check is reported on the pull request

Scenario: A newer commit cancels an older pull request run
  Given a CI run is in progress for a pull request
  When a new commit is pushed to that pull request
  Then the in-progress run for that pull request is cancelled
  And a new run starts for the latest commit

Scenario: Runs on master are never cancelled
  Given a CI run is in progress for a push to master
  When another commit is pushed to master
  Then the earlier run continues to completion

Scenario: A push to master runs every job
  Given a commit pushed to master that changes only files under docs/
  When the CI workflow runs
  Then the backend, backend-integration, frontend, e2e, merge-reports, terraform, backlog, ascii, actionlint, and worktrees-tool jobs all run
  And the deploy-build job is skipped, the single exception to running every job on master

Scenario: A Terraform-only pull request skips application jobs
  Given a pull request that changes only files under infrastructure/
  When the CI workflow runs
  Then the terraform job runs
  And the backend, backend-integration, frontend, e2e, and merge-reports jobs are skipped
  And ci-success passes when the terraform job passes

Scenario: A documentation-only pull request passes without running jobs
  Given a pull request that changes only files under docs/
  When the CI workflow runs
  Then the backend, backend-integration, frontend, e2e, merge-reports, and terraform jobs are skipped
  And the backlog and ascii jobs run
  And ci-success passes when the backlog and ascii jobs pass

Scenario: A workflow change runs every job
  Given a pull request that changes .github/workflows/ci.yml
  When the CI workflow runs
  Then the backend, backend-integration, frontend, e2e, merge-reports, and terraform jobs all run

Scenario: A failing job fails the required check
  Given a pull request whose frontend lint fails
  When the CI workflow runs
  Then the frontend job fails
  And ci-success fails

Scenario: An invalid PBI file fails the required check
  Given a pull request whose PBI file under docs/<area>/issues/ fails a --check rule in docs/backlog.md
  When the CI workflow runs
  Then the backlog job fails
  And ci-success fails

Scenario: A non-ASCII character fails the required check
  Given a pull request that adds a non-ASCII character to a file the ASCII check scans
  When the CI workflow runs
  Then the ascii job fails
  And ci-success fails

Scenario: A frontend change runs E2E
  Given a pull request that changes only files under frontend/
  When the CI workflow runs
  Then the frontend, e2e, and merge-reports jobs run
  And the backend, backend-integration, and terraform jobs are skipped

Scenario: Unformatted backend code fails CI
  Given a pull request containing C# code that dotnet format would change
  When the backend job runs
  Then the backend job fails

Scenario: Integration tests use the configured SQL Server
  Given COC_SQLSERVER_CONNECTION is set to a SQL Server without a database
  When IdentityApiFactory builds its connection string
  Then the connection string targets the configured server
  And its database is CocAssistantIdentityTests

Scenario: Integration tests fall back to LocalDB
  Given COC_SQLSERVER_CONNECTION is unset
  When IdentityApiFactory builds its connection string
  Then the connection string targets (localdb)\mssqllocaldb
  And its database is CocAssistantIdentityTests

Scenario: E2E shard artifacts are preserved
  Given the e2e job runs as 4 shards
  When any shard completes, on success or on failure
  Then that shard uploads its blob report and e2e/logs/*.log as workflow artifacts
  And the artifacts are retained for 7 days

Scenario: E2E results are reported
  Given the e2e shards completed
  When the merge-reports job runs
  Then it publishes the "E2E tests" check run
  And it uploads the merged HTML report on every run

Scenario: A failing shard fails the required check
  Given a pull request whose E2E shard fails
  When the CI workflow runs
  Then the e2e job fails
  And ci-success fails

Scenario: An invalid workflow file fails the required check
  Given a pull request that adds a job-level `env` block reading `${{ env.DEPLOY_SHA }}`
  When the CI workflow runs
  Then the actionlint job fails
  And ci-success fails

Scenario: A broken deploy build step fails the required check
  Given a pull request that touches `backend/**` and removes the Restore backend step from the shared build steps
  When the CI workflow runs
  Then the deploy-build job fails
  And ci-success fails

Scenario: A docs-only pull request skips the deploy build check
  Given a pull request that changes only files under docs/
  When the CI workflow runs
  Then the deploy-build job is skipped
  And ci-success passes when the backlog and ascii jobs pass
```
