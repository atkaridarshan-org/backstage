# Developer portal

The portal lists every service with its owner, docs, CI runs, Argo CD status and pods, and creates new services from templates. Owned by `platform-team`.

## Find a service

**Catalog** lists everything the org runs, with its owner. Filter it on the left, or use **Search**.

![The catalog: every component with its system, owner, type and tags, and filters on the left](images/catalog.jpg)

## See how it is doing

A service page shows its latest CI runs. **Links** opens its metrics, its logs, its delivery pipeline and the form that changes its environment variables.

![Page of bookstore-backend: recent CI runs, owner and description, and links to metrics, logs and the delivery pipeline](images/service.jpg)

**Deployment** has three pages. Deployment Lifecycle and Deployment Summary show the Argo CD status in each environment, and Kubernetes shows the pods. For a service released as a canary, Kubernetes also shows how far the release has come.

![Deployment Lifecycle of bookstore-backend: in sync and healthy in dev, prod and staging](images/deployment.jpg)

## Read its docs

**TechDocs** on the service page shows the `docs/` folder of its repo. **Docs** in the sidebar lists the docs of every repo.

![TechDocs page of bookstore-backend, with its pages on the left and a table of contents on the right](images/docs.jpg)

## Add or change a service

- To create a new one, use **Create** in the sidebar. The same page has the templates that set up a project, change environment variables, add an environment and retire a service. Those only open pull requests, so nothing changes until they are merged.
- To register an existing one, add a `catalog-info.yaml` to its repo.

![The Create page with five templates: New project, New Node.js service, Change environment variables, Add an environment and Retire a service](images/create.jpg)

## More

Setup, configuration and permissions are described in the [README](https://github.com/atkaridarshan-org/backstage#readme). The decisions behind them are in this site's navigation.
