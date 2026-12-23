# 0003: Sign-in and permissions

- Status: accepted
- Date: 2026-12-22
- Deciders: platform-team

## Context

The portal is reachable from the internet and holds a GitHub App that can create repositories. GitHub teams are the source of truth for ownership (platform ADR 0002).

## Decision

**Sign-in.** GitHub only. The portal compares the numeric GitHub user ID with the users loaded from the org, and refuses anyone without a match. IDs are used instead of usernames because a released username can be registered by someone else.

**Permissions.** A policy in `permissions.ts`, checked by the backend:

- `platform-team` may do everything.
- Everyone in the org may read.
- Members of a project's team, recognized by a name ending in `-team`, may also run templates and register components. A template creates repos with the portal's own GitHub access, so someone who is only visiting must not be able to start one.
- Only owners may refresh or unregister an entity.
- A template run is visible to the person who started it, since its inputs and logs may be sensitive.
- Anything the policy does not name is refused, including actions of plugins added later.

**DevTools is for `platform-team`.** It shows the portal's configuration, and its permissions count as reading, so the policy names it before the rule that lets everyone read. Running the checks of a scorecard is the opposite case: it counts as a change but only reads, so everyone may do it.

**Pod logs are for `platform-team`.** The Kubernetes plugin reads logs through a general proxy to the Kubernetes API. Its permission cannot be limited to the entities someone owns, so granting it would give every member of every project whatever the portal's service account can read.

**One GitHub App** does both sign-in and repository access, so there is one set of credentials to rotate.

## Consequences

- A new org member waits up to 30 minutes, until the next refresh, before signing in.
- Removing someone from the org removes their access at the next refresh. A token they already hold stays valid for up to an hour.
- Project teams read logs with `kubectl` or a logging tool, not in the portal.
- If the catalog database is empty, nobody can sign in until the first refresh, about ten seconds after start.
