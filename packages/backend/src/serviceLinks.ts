import {
  coreServices,
  createBackendModule,
} from '@backstage/backend-plugin-api';
import type { Entity } from '@backstage/catalog-model';
import type { Config } from '@backstage/config';
import {
  type CatalogProcessor,
  catalogProcessingExtensionPoint,
} from '@backstage/plugin-catalog-node';

/** Adds the links configured under `serviceLinks` to every project service that runs in the cluster. */
export class ServiceLinksProcessor implements CatalogProcessor {
  constructor(private readonly config: Config) {}

  getProcessorName() {
    return 'ServiceLinksProcessor';
  }

  async preProcessEntity(entity: Entity): Promise<Entity> {
    const { name, annotations, links = [] } = entity.metadata;
    const system = entity.spec?.system;
    if (
      entity.kind !== 'Component' ||
      !annotations?.['backstage.io/kubernetes-id'] ||
      typeof system !== 'string' ||
      system === 'platform' // has no dev environment and no Kargo project
    ) {
      return entity;
    }

    const added = (
      this.config.getOptionalConfigArray('serviceLinks') ?? []
    ).map(link => ({
      title: link.getString('title'),
      icon: link.getOptionalString('icon'),
      url: link
        .getString('url')
        .replaceAll('{name}', encodeURIComponent(name))
        .replaceAll('{system}', encodeURIComponent(system)),
    }));
    return {
      ...entity,
      metadata: { ...entity.metadata, links: [...links, ...added] },
    };
  }
}

export default createBackendModule({
  pluginId: 'catalog',
  moduleId: 'service-links',
  register(reg) {
    reg.registerInit({
      deps: {
        config: coreServices.rootConfig,
        catalog: catalogProcessingExtensionPoint,
      },
      async init({ config, catalog }) {
        catalog.addProcessor(new ServiceLinksProcessor(config));
      },
    });
  },
});
