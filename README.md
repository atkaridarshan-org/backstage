# backstage

The developer portal of `atkaridarshan-org`: one place to find every service, who owns it, its docs, its CI runs, its Argo CD status and its pods, and to create a new service the supported way. It is a [Backstage](https://backstage.io) app that we build and run ourselves.

Owned by `platform-team` and shared by every project in the org.

## How it works

```mermaid
flowchart LR
  user[Developer] -->|GitHub sign-in| portal[Portal]
  portal --> pg[(PostgreSQL)]
  portal -->|users, teams, catalog-info.yaml, docs| gh[GitHub org]
  portal -->|sync and health status| argocd[Argo CD]
  portal -->|pods, deployments| k8s[Kubernetes API]
  portal -->|new repo and pull request| gh
```

One container serves both the web UI and the API on port 7007. PostgreSQL holds the catalog, sessions and template runs. Everything in the catalog comes from GitHub, so an empty database refills itself.

![The catalog: every component with its system, owner, type and tags, and filters on the left](docs/images/catalog.jpg)

New to Backstage? These are the terms that matter here:

| Term                | Meaning                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entity              | One thing in the catalog, described in YAML: a Component (service or site), API, Resource (such as a database), System (a group of these), Group or User |
| `catalog-info.yaml` | The file in each repo that describes its entities                                                                                                        |
| Plugin              | A feature, with a frontend package (`packages/app`) and usually a backend package (`packages/backend`)                                                   |
| Template            | A form that creates something, such as a new service. Ours are in `software-templates`                                                                   |
| TechDocs            | Turns the Markdown in a repo's `docs/` into the Docs tab                                                                                                 |

## What is here

| Path                                      | Holds                                                                                                                                                           |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app-config.yaml`                         | Settings shared by every environment, and the layout and links of the home page                                                                                 |
| `app-config.development.yaml`             | Added by `yarn start`. Not in the image                                                                                                                         |
| `app-config.production.yaml`              | Added in the image. Reads environment variables                                                                                                                 |
| `packages/app`                            | The web UI: sign-in page, sidebar, and the list of frontend plugins in `package.json`                                                                           |
| `packages/backend/src/index.ts`           | The list of backend plugins                                                                                                                                     |
| `packages/backend/src/permissions.ts`     | Who may do what                                                                                                                                                 |
| `packages/backend/src/templateActions.ts` | Steps for templates that Backstage does not include: `github:repo:subject`, `github:release:check`, `yaml:update`, `yaml:env`, `file:insert` and `file:replace` |
| `packages/backend/src/serviceLinks.ts`    | Links to metrics, logs, the delivery pipeline and the form for environment variables on each service page, from `serviceLinks` in the config                    |
| `Dockerfile`                              | The production image                                                                                                                                            |

## What gets into the catalog

- **Users and teams** come from the GitHub org every 30 minutes. A team's slug is its group name, for example `bookstore-team`.
- **Everything else** comes from `catalog-info.yaml` in the root of each repo's default branch, also every 30 minutes. A repo without that file is skipped. The platform's own repos are grouped under the `platform` System, which is defined in the org's `.github` repo.
- **Templates** come only from `software-templates`. They run with the portal's GitHub access, so other repos cannot define them.

To add a service, commit a `catalog-info.yaml` like the one in [bookstore-backend](https://github.com/atkaridarshan-org/bookstore-backend/blob/main/catalog-info.yaml). These annotations connect a component to the rest of the platform:

| Annotation                   | Value                                            | Shows                                                                 |
| ---------------------------- | ------------------------------------------------ | --------------------------------------------------------------------- |
| `github.com/project-slug`    | `atkaridarshan-org/<repo>`                       | CI runs                                                               |
| `backstage.io/techdocs-ref`  | `dir:.`                                          | Docs; needs `mkdocs.yml` and `docs/index.md`                          |
| `backstage.io/kubernetes-id` | the Helm release name                            | Pods; the `service` chart sets the matching label                     |
| `argocd/app-selector`        | `backstage.io/kubernetes-id=<Helm release name>` | Argo CD status in every environment; the Application needs that label |

With all of them set, a service page has its CI runs, docs, deployment status and links in one place:

![Page of bookstore-backend: recent CI runs, owner and description, and links to metrics, logs and the delivery pipeline](docs/images/service.jpg)

## Who may do what

GitHub sign-in is the only way in, and it works only for people the catalog loaded from the org. Someone who joins the org can sign in after the next refresh.

|                                                             | Everyone in the org | Any `<project>-team` | `platform-team` |
| ----------------------------------------------------------- | ------------------- | -------------------- | --------------- |
| Browse the catalog, docs, CI, Argo CD and Kubernetes status | yes                 | yes                  | yes             |
| Run a template and register a component                     | no                  | yes                  | yes             |
| Read or cancel a template run                               | their own           | their own            | all             |
| Refresh or unregister an entity                             | what they own       | what they own        | yes             |
| Write announcements, open DevTools, read pod logs           | no                  | no                   | yes             |
| Anything else                                               | no                  | no                   | yes             |

A team counts as a project's team by its name, which must end in `-team`. Members of any other team, for example `guests`, can only look around.

See [ADR 0003](docs/adr/0003-access.md) for the reasons, including why pod logs are limited.

## Scorecards

The **Tech Insights** tab of a component, and the page of the same name, show which checks it passes: an owner, a description, docs and tags. The checks are under `techInsights` in `app-config.yaml`. The facts behind them are collected from the catalog every 30 minutes, so a fix shows up after that.

## Announcements

`platform-team` writes news, such as planned maintenance, under **Announcements**. The home page shows the current ones to everyone.

## Run it locally

You need Node.js 24.15 or later in the 24 line (or 26.13 or later), Docker (to render docs), and the [GitHub CLI](https://cli.github.com).

```bash
corepack enable
yarn install
gh auth refresh --scopes read:org,read:user,user:email
GITHUB_TOKEN=$(gh auth token) yarn start
```

Open <http://localhost:3000> and choose **Guest**, which signs you in as an admin. The guest account exists only in development. A temporary PostgreSQL starts with the app. There is no Kubernetes or Argo CD connection locally, so those tabs show an error.

Checks, the same as CI runs:

```bash
yarn tsc && yarn lint && yarn prettier:check && CI=true yarn test
```

## Configuration

The image reads these variables. All are required.

| Variable                                          | Secret | Meaning                                                                                                  |
| ------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------- |
| `BASE_URL`                                        |        | Public address, for example `https://backstage.<domain>`, without a trailing slash                       |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER` |        | Database connection. The user needs `CREATEDB`, because each plugin creates its own database             |
| `POSTGRES_PASSWORD`                               | yes    |                                                                                                          |
| `GITHUB_APP_ID`, `GITHUB_APP_CLIENT_ID`           |        | The Backstage GitHub App, used both to read the org and to sign people in                                |
| `GITHUB_APP_CLIENT_SECRET`                        | yes    |                                                                                                          |
| `GITHUB_APP_PRIVATE_KEY`                          | yes    | The whole PEM file, with its line breaks                                                                 |
| `ARGOCD_URL`                                      |        | Public address of Argo CD; also used for links                                                           |
| `ARGOCD_AUTH_TOKEN`                               | yes    | Token of a read-only Argo CD account                                                                     |
| `IMAGE_REGISTRY`                                  |        | Prefix of service images, `<registry>/<platform>`; templates write it into new values files              |
| `PLATFORM_DOMAIN`                                 |        | Domain of the apps; used for the hostnames in templates and the links on the home page and service pages |

### When prod has its own cluster

The portal then runs in the prod cluster and also reads non-prod, so a service page shows every environment. Set `BACKSTAGE_ENV` to `production,separate-prod`, which adds [app-config.separate-prod.yaml](app-config.separate-prod.yaml), set `PLATFORM_DOMAIN` to the domain of the non-prod cluster, and add:

| Variable                    | Secret | Meaning                                                                                  |
| --------------------------- | ------ | ---------------------------------------------------------------------------------------- |
| `PROD_DOMAIN`               |        | Domain of the apps in the prod cluster                                                   |
| `NONPROD_ARGOCD_AUTH_TOKEN` | yes    | Token of a read-only account in non-prod's Argo CD, at `argocd.<PLATFORM_DOMAIN>`        |
| `NONPROD_CLUSTER_URL`       |        | Address of non-prod's Kubernetes API. It must accept connections from the prod cluster   |
| `NONPROD_CLUSTER_CA`        |        | Its certificate authority, in base64                                                     |
| `NONPROD_CLUSTER_TOKEN`     | yes    | Token of a service account there, with the rights listed under [Kubernetes](#kubernetes) |

The Argo CD tab asks both clusters and shows an error if either does not answer.

### GitHub App

- Installed on **all repositories** of the org. With selected repositories, discovery finds only those.
- Repository permissions: Administration, Contents, Pull requests and Workflows: write. Actions, Commit statuses and Metadata: read. Without Commit statuses, the docs of private repos fail to build. Organization permission: Members: read.
- Callback URL: `<BASE_URL>/api/auth/github/handler/frame`.
- How to create it step by step, store its credentials and replace its key: `docs/github-apps.md` in `platform-gitops`.

### Kubernetes

The portal talks to the cluster it runs in with its pod's service account, so the pod must mount a service account token. The account needs `get`, `list` and `watch` across the cluster on:

| API group           | Resources                                                                     |
| ------------------- | ----------------------------------------------------------------------------- |
| core                | `pods`, `pods/log`, `services`, `configmaps`, `limitranges`, `resourcequotas` |
| `apps`              | `deployments`, `replicasets`, `statefulsets`, `daemonsets`                    |
| `argoproj.io`       | `rollouts`, for services released as a canary                                 |
| `autoscaling`       | `horizontalpodautoscalers`                                                    |
| `batch`             | `jobs`, `cronjobs`                                                            |
| `networking.k8s.io` | `ingresses`                                                                   |
| `metrics.k8s.io`    | `pods` (`get` and `list`)                                                     |

It must not have access to Secrets.

### Health

`GET /.backstage/health/v1/liveness` and `GET /.backstage/health/v1/readiness` on port 7007. Every health response has an `app-version` header with the running release.

## The image

```bash
docker build --build-arg APP_VERSION=1.2.3 -t backstage:local .
```

- The app is bundled on the builder's own architecture and only the production dependencies are installed per target, so an arm64 image does not compile under emulation.
- It runs as uid 1000 without extra privileges. It writes to `/tmp` and to its own app folder, so the root filesystem cannot be read-only.
- It contains Python and MkDocs, because the portal renders docs itself. Rendered pages are kept in the container and rebuilt after a restart. A job builds all of them a minute after the start and checks for changes every 30 minutes, so that search finds them. See [ADR 0002](docs/adr/0002-plugins-and-docs.md).

CI checks each pull request: types, lint, formatting, tests, production configuration, and an image build by [ci-workflows](https://github.com/atkaridarshan-org/ci-workflows) that fails on a [critical vulnerability with a fix](https://github.com/atkaridarshan-org/ci-workflows#when-a-vulnerability-blocks-a-build).

A merge to `main` publishes the signed image `backstage:main-<short sha>` to Amazon ECR, and a `vX.Y.Z` tag publishes `backstage:X.Y.Z`:

```bash
git tag v1.2.3 && git push origin v1.2.3
```

## Deploy it

Merging to `main` does not deploy. Tag a release as shown above, and Kargo then opens a pull request in `platform-gitops` that puts it in prod. Merging that pull request deploys. While one is open, newer releases wait; close it to skip that release. To go back, revert the merged pull request.

New versions can change the database schema, so [run a backup](https://github.com/atkaridarshan-org/platform-gitops/blob/main/docs/restore-database.md) before merging an upgrade of Backstage itself.

## Upgrade Backstage

Backstage releases monthly, and its packages belong together, so Dependabot leaves them alone:

```bash
yarn backstage-cli versions:bump
```

Then read the changelogs it links, run the checks, open the app locally and click through a component page. The unit tests do not cover the pages.

## Decisions

See [docs/adr](docs/adr).
