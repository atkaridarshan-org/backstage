import { buildAllDocs } from './docsBuilder';

const entity = (name: string) => ({
  apiVersion: 'backstage.io/v1alpha1',
  kind: 'Component',
  metadata: { name },
});
const logger = { warn: jest.fn() };
const services = {
  auth: {
    getOwnServiceCredentials: async () => ({}),
    getPluginRequestToken: async () => ({ token: 'test' }),
  },
  catalog: {
    getEntities: async () => ({ items: ['a', 'b', 'c'].map(entity) }),
  },
  discovery: { getBaseUrl: async () => 'http://techdocs' },
  logger,
} as any;

describe('buildAllDocs', () => {
  const fetchMock = jest.spyOn(global, 'fetch');
  beforeEach(() => jest.clearAllMocks());
  afterAll(() => fetchMock.mockRestore());

  it('builds every entity and carries on after a failure', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response('event: error\ndata: "no mkdocs.yml"'),
      )
      .mockRejectedValueOnce(new Error('connection refused'))
      .mockResolvedValueOnce(new Response('event: finish\ndata: {}'));
    await buildAllDocs(services, new AbortController().signal);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'http://techdocs/sync/default/component/a',
      'http://techdocs/sync/default/component/b',
      'http://techdocs/sync/default/component/c',
    ]);
    expect(logger.warn.mock.calls.flat()).toEqual([
      expect.stringContaining('no mkdocs.yml'),
      expect.stringContaining('connection refused'),
    ]);
  });

  it('stops when the task is cancelled', async () => {
    await buildAllDocs(services, AbortSignal.abort());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
