import { ConfigReader } from '@backstage/config';
import { ServiceLinksProcessor } from './serviceLinks';

const processor = new ServiceLinksProcessor(
  new ConfigReader({
    serviceLinks: [
      { title: 'Metrics', url: 'https://g.example.com/{system}-dev/{name}' },
    ],
  }),
);
const component = (system: string, annotations = {}) => ({
  apiVersion: 'backstage.io/v1alpha1',
  kind: 'Component',
  metadata: {
    name: 'shop-orders',
    annotations: {
      'backstage.io/kubernetes-id': 'shop-orders',
      ...annotations,
    },
    links: [{ url: 'https://example.com' }],
  },
  spec: { system },
});

describe('ServiceLinksProcessor', () => {
  it('adds links and keeps the existing ones', async () => {
    const { metadata } = await processor.preProcessEntity(component('shop'));
    expect(metadata.links?.map(link => link.url)).toEqual([
      'https://example.com',
      'https://g.example.com/shop-dev/shop-orders',
    ]);
  });

  it('leaves the platform and anything outside the cluster alone', async () => {
    const platform = component('platform');
    expect(await processor.preProcessEntity(platform)).toBe(platform);
    const library = component('shop', {
      'backstage.io/kubernetes-id': undefined,
    });
    expect(await processor.preProcessEntity(library)).toBe(library);
  });
});
