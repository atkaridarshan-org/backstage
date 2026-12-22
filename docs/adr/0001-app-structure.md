# 0001: A small app on the new frontend and backend systems

- Status: accepted
- Date: 2026-12-22
- Deciders: platform-team

## Context

`@backstage/create-app` generates a demo: example entities, a template, a home page, notifications, an MCP server and more. Backstage has also replaced its original plugin wiring with new frontend and backend systems, and new apps use them by default.

## Decision

- Use the new frontend and backend systems. A plugin is a dependency plus one line, instead of hand-written pages.
- Keep only the catalog, API docs, templates, TechDocs, search, Kubernetes, Argo CD, GitHub Actions and permissions. The signals plugin stays because user settings needs it.
- One image for UI and API. The UI gets its settings from the backend when it starts, so the same image runs under any address.
- Three config files: shared, development and production. The production file holds environment variable names and no values.

## Consequences

- Fewer packages to upgrade each month and to scan.
- Plugins that only support the old frontend system cannot be added without a compatibility layer.
- A removed plugin can be needed by another one at run time without any type error or failing test. After changing plugins, open the app and check it.
