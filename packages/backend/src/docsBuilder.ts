import {
  type AuthService,
  coreServices,
  createBackendModule,
  type DiscoveryService,
  type LoggerService,
} from '@backstage/backend-plugin-api';
import { CATALOG_FILTER_EXISTS } from '@backstage/catalog-client';
import { parseEntityRef, stringifyEntityRef } from '@backstage/catalog-model';
import {
  type CatalogService,
  catalogServiceRef,
} from '@backstage/plugin-catalog-node';

type Services = {
  auth: AuthService;
  catalog: Pick<CatalogService, 'getEntities'>;
  discovery: DiscoveryService;
  logger: LoggerService;
};

/** Builds the docs of every entity. TechDocs only does that when someone opens them, and search only finds built docs. */
export async function buildAllDocs(
  { auth, catalog, discovery, logger }: Services,
  signal: AbortSignal,
) {
  const credentials = await auth.getOwnServiceCredentials();
  const { items } = await catalog.getEntities(
    {
      filter: {
        'metadata.annotations.backstage.io/techdocs-ref': CATALOG_FILTER_EXISTS,
      },
      fields: ['kind', 'metadata.name', 'metadata.namespace'],
    },
    { credentials },
  );
  const baseUrl = await discovery.getBaseUrl('techdocs');

  // One at a time, because every build starts MkDocs in the portal's own container
  for (const entity of items) {
    if (signal.aborted) return;
    const ref = stringifyEntityRef(entity);
    try {
      const { namespace, kind, name } = parseEntityRef(ref);
      const { token } = await auth.getPluginRequestToken({
        onBehalfOf: credentials,
        targetPluginId: 'techdocs',
      });
      const response = await fetch(
        `${baseUrl}/sync/${[namespace, kind, name].map(encodeURIComponent).join('/')}`,
        { headers: { Authorization: `Bearer ${token}` }, signal },
      );
      const events = await response.text();
      // A failed build still answers 200, with the error as an event in the stream
      if (!response.ok || events.includes('event: error')) {
        throw new Error(`${response.status} ${events.slice(-300).trim()}`);
      }
    } catch (error) {
      logger.warn(`Could not build the docs of ${ref}: ${error}`);
    }
  }
}

export default createBackendModule({
  pluginId: 'search',
  moduleId: 'docs-builder',
  register(reg) {
    reg.registerInit({
      deps: {
        auth: coreServices.auth,
        catalog: catalogServiceRef,
        discovery: coreServices.discovery,
        logger: coreServices.logger,
        scheduler: coreServices.scheduler,
      },
      async init({ scheduler, ...services }) {
        await scheduler.scheduleTask({
          id: 'build-all-docs',
          scope: 'local', // built docs are kept in the container, so every new one needs a run
          initialDelay: { minutes: 1 },
          frequency: { minutes: 30 },
          timeout: { minutes: 20 },
          fn: signal => buildAllDocs(services, signal),
        });
      },
    });
  },
});
