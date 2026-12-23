# 0002: Which plugins, and docs rendered in the portal

- Status: accepted
- Date: 2026-12-22
- Deciders: platform-team

## Context

The portal should show CI runs, deployment status, pods and docs. Several of these have more than one plugin.

## Decision

| Feature                      | Package                                                  | Why                                                                                                                                                                                          |
| ---------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kubernetes                   | `@backstage/plugin-kubernetes`                           | Part of Backstage itself                                                                                                                                                                     |
| TechDocs                     | `@backstage/plugin-techdocs`                             | Part of Backstage itself                                                                                                                                                                     |
| GitHub Actions               | `@backstage-community/plugin-github-actions`             | Maintained in the community repo, supports the new frontend system                                                                                                                           |
| Argo CD                      | `@backstage-community/plugin-argocd`                     | Maintained in the community repo, supports the new frontend system, reads through its own backend with a permission check, and shows several applications per component, one per environment |
| Home page                    | `@backstage/plugin-home`                                 | Part of Backstage itself. Its layout and links are in `app-config.yaml`                                                                                                                      |
| Open pull requests of a team | `@backstage-community/plugin-github-pull-requests-board` | Deployments wait in pull requests. It reads GitHub as the person who is signed in, so nobody sees a repo they have no access to                                                              |
| Announcements                | `@backstage-community/plugin-announcements`              | News from `platform-team`, such as planned maintenance, where people already are                                                                                                             |
| Scorecards                   | `@backstage-community/plugin-tech-insights`              | Shows what a service still lacks. Checks are configuration, and we use only the facts that come with the plugin                                                                              |
| DevTools                     | `@backstage/plugin-devtools`                             | Part of Backstage itself. Shows `platform-team` the running versions, configuration and scheduled tasks                                                                                      |

The other Argo CD option, `@roadiehq/backstage-plugin-argo-cd`, is maintained too. We prefer one source for community plugins.

**Kubernetes access** uses the pod's own service account. There is one cluster, so no stored cluster credentials are needed.

**Docs are rendered by the portal** and kept in the container. Backstage does that when someone opens them, and search only finds docs that are already rendered, so a small job in `docsBuilder.ts` renders all of them after a start and every 30 minutes. Backstage recommends rendering in each repo's CI and storing the result in a bucket. That needs a bucket, an IAM role for every repo and another shared workflow, which is not worth it for a few small sites.

**Some template steps are our own**, in `templateActions.ts`. Templates open pull requests on `infra-live` and `platform-gitops`, which need a repo's numeric GitHub ID, a check that a version is released, and small changes to existing files. Backstage has no steps for these. A few short ones with tests are less to maintain than another plugin.

## Consequences

- Search finds docs up to about 15 minutes after a restart, and a second replica would render its own copy.
- The image contains Python and MkDocs. Docs come from repos in the org, and MkDocs runs without the plugins and hooks TechDocs does not allow.
- Move to rendering in CI with an S3 bucket when docs get slow or the portal runs more than one replica.
