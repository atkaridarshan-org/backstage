import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigReader } from '@backstage/config';
import { ScmIntegrations } from '@backstage/integration';
import {
  createFileInsertAction,
  createGithubReleaseCheckAction,
  createGithubSubjectAction,
  createYamlUpdateAction,
} from './templateActions';

describe('yaml:update', () => {
  let workspacePath: string;
  beforeEach(async () => {
    workspacePath = await mkdtemp(join(tmpdir(), 'yaml-update-'));
    await writeFile(
      join(workspacePath, 'values.yaml'),
      '# a comment\nimage:\n  tag: main-1\nport: "80"\n',
    );
  });
  afterEach(() => rm(workspacePath, { recursive: true }));

  const run = (input: object) =>
    createYamlUpdateAction().handler({
      workspacePath,
      input: { path: 'values.yaml', values: {}, ...input },
    } as any);

  it('changes values and keeps the rest', async () => {
    await run({
      values: { 'image.tag': '1.0.0' },
      valuesIfPresent: { 'route.hostnames': ['a.example.com'] },
    });
    expect(await readFile(join(workspacePath, 'values.yaml'), 'utf8')).toBe(
      '# a comment\nimage:\n  tag: 1.0.0\nport: "80"\n',
    );
  });

  it('refuses a missing value and a path outside the workspace', async () => {
    await expect(run({ values: { 'image.tga': 'x' } })).rejects.toThrow(
      'has no image.tga',
    );
    await expect(run({ path: '../values.yaml' })).rejects.toThrow();
  });
});

describe('github:repo:subject', () => {
  const run = async () => {
    const output = jest.fn();
    await createGithubSubjectAction(
      ScmIntegrations.fromConfig(new ConfigReader({})),
    ).handler({
      input: { repoUrl: 'github.com?owner=org&repo=shop' },
      output,
    } as any);
    return output;
  };
  afterEach(() => jest.restoreAllMocks());

  it('combines names and IDs', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify({ id: 2, owner: { id: 1 } })),
      );
    expect(await run()).toHaveBeenCalledWith('subject', 'repo:org@1/shop@2');
  });

  it('fails when GitHub refuses', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 404 }));
    await expect(run()).rejects.toThrow('404');
  });
});

describe('github:release:check', () => {
  const run = (status: number) => {
    const request = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('{}', { status }));
    const result = createGithubReleaseCheckAction(
      ScmIntegrations.fromConfig(new ConfigReader({})),
    ).handler({
      input: { repoUrl: 'github.com?owner=org&repo=shop', version: '1.0.0' },
    } as any);
    return { request, result };
  };
  afterEach(() => jest.restoreAllMocks());

  it('passes when the release exists', async () => {
    const { request, result } = run(200);
    await result;
    expect(request.mock.calls[0][0]).toBe(
      'https://api.github.com/repos/org/shop/releases/tags/v1.0.0',
    );
  });

  it('explains a missing release, and does not hide other failures', async () => {
    await expect(run(404).result).rejects.toThrow('shop has no release 1.0.0');
    await expect(run(500).result).rejects.toThrow('500');
  });
});

describe('file:insert', () => {
  let workspacePath: string;
  beforeEach(async () => {
    workspacePath = await mkdtemp(join(tmpdir(), 'file-insert-'));
    await writeFile(join(workspacePath, 'list'), 'in: [a, b]\nend\n');
  });
  afterEach(() => rm(workspacePath, { recursive: true }));

  const run = (after: string, text: string) =>
    createFileInsertAction().handler({
      workspacePath,
      input: { path: 'list', after, text },
    } as any);

  it('inserts the text and keeps the rest', async () => {
    await run('in: [a,', ' $& c,');
    expect(await readFile(join(workspacePath, 'list'), 'utf8')).toBe(
      'in: [a, $& c, b]\nend\n',
    );
  });

  it('refuses an unclear place and text that is already there', async () => {
    await expect(run('missing', 'c')).rejects.toThrow('0 times');
    await expect(run('n', 'c')).rejects.toThrow('2 times');
    await expect(run('in: [', 'a, b')).rejects.toThrow('already contains');
  });
});
