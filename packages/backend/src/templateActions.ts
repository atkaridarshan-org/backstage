import { readFile, writeFile } from 'node:fs/promises';
import {
  coreServices,
  createBackendModule,
  resolveSafeChildPath,
} from '@backstage/backend-plugin-api';
import { InputError, ResponseError } from '@backstage/errors';
import {
  DefaultGithubCredentialsProvider,
  ScmIntegrations,
} from '@backstage/integration';
import {
  createTemplateAction,
  parseRepoUrl,
  scaffolderActionsExtensionPoint,
} from '@backstage/plugin-scaffolder-node';
import { isMap, isScalar, parseDocument, Scalar } from 'yaml';

/** Calls the GitHub API for one repo, with the portal's own access. */
const githubRepoRequest = async (
  integrations: ScmIntegrations,
  repoUrl: string,
  path = '',
) => {
  const { host, owner, repo } = parseRepoUrl(repoUrl, integrations);
  if (!owner) throw new InputError('repoUrl has no owner');
  const { headers } = await DefaultGithubCredentialsProvider.fromIntegrations(
    integrations,
  ).getCredentials({ url: `https://${host}/${owner}/${repo}` });
  const api = integrations.github.byHost(host)?.config.apiBaseUrl;
  return {
    owner,
    repo,
    response: await fetch(`${api}/repos/${owner}/${repo}${path}`, { headers }),
  };
};

export const createGithubSubjectAction = (integrations: ScmIntegrations) =>
  createTemplateAction({
    id: 'github:repo:subject',
    description:
      'Looks up how GitHub Actions identifies a repo to AWS, with IDs that a later repo of the same name does not get',
    supportsDryRun: true,
    schema: {
      input: { repoUrl: z => z.string() },
      output: { subject: z => z.string() },
    },
    async handler(ctx) {
      if (ctx.isDryRun) {
        const { owner, repo } = parseRepoUrl(ctx.input.repoUrl, integrations);
        ctx.output('subject', `repo:${owner}@0/${repo}@0`);
        return;
      }
      const { owner, repo, response } = await githubRepoRequest(
        integrations,
        ctx.input.repoUrl,
      );
      if (!response.ok) throw await ResponseError.fromResponse(response);
      const { id, owner: account } = await response.json();
      ctx.output('subject', `repo:${owner}@${account.id}/${repo}@${id}`);
    },
  });

export const createGithubReleaseCheckAction = (integrations: ScmIntegrations) =>
  createTemplateAction({
    id: 'github:release:check',
    description:
      'Stops the template unless a version has a GitHub release, which CI creates once its image is published',
    supportsDryRun: true,
    schema: {
      input: { repoUrl: z => z.string(), version: z => z.string() },
    },
    async handler(ctx) {
      const { repoUrl, version } = ctx.input;
      const { repo, response } = await githubRepoRequest(
        integrations,
        repoUrl,
        `/releases/tags/v${encodeURIComponent(version)}`,
      );
      if (response.status === 404) {
        throw new InputError(
          `${repo} has no release ${version}. Push the tag v${version}, wait until its CI run is green, then try again.`,
        );
      }
      if (!response.ok) throw await ResponseError.fromResponse(response);
    },
  });

export const createYamlUpdateAction = () => {
  const description = 'Values by dotted path, such as image.tag';
  return createTemplateAction({
    id: 'yaml:update',
    description: 'Changes values in a YAML file and keeps its comments',
    supportsDryRun: true,
    schema: {
      input: {
        path: z => z.string(),
        values: z =>
          z.record(z.any()).describe(`${description}. Each must exist.`),
        valuesIfPresent: z =>
          z
            .record(z.any())
            .optional()
            .describe(`${description}. Skipped where the file lacks them.`),
      },
    },
    async handler(ctx) {
      const { path, values, valuesIfPresent = {} } = ctx.input;
      const file = resolveSafeChildPath(ctx.workspacePath, path);
      const document = parseDocument(await readFile(file, 'utf8'));
      if (document.errors.length) throw new InputError(`${path} is not valid`);
      for (const [key, value] of Object.entries({
        ...valuesIfPresent,
        ...values,
      })) {
        const keys = key.split('.');
        if (document.hasIn(keys)) document.setIn(keys, value);
        else if (key in values) throw new InputError(`${path} has no ${key}`);
      }
      await writeFile(file, document.toString({ lineWidth: 0 }));
    },
  });
};

export const createYamlEnvAction = () =>
  createTemplateAction({
    id: 'yaml:env',
    description:
      'Sets and removes environment variables under env in a YAML file and keeps its comments',
    supportsDryRun: true,
    schema: {
      input: {
        path: z => z.string(),
        set: z =>
          z
            .array(
              z.object({
                name: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/),
                value: z.string(),
              }),
            )
            .default([]),
        remove: z => z.array(z.string()).default([]),
      },
    },
    async handler(ctx) {
      const { path, set = [], remove = [] } = ctx.input;
      const names = [...set.map(({ name }) => name), ...remove];
      const repeated = names.find((name, i) => names.indexOf(name) !== i);
      if (repeated) throw new InputError(`${repeated} is listed twice`);

      const file = resolveSafeChildPath(ctx.workspacePath, path);
      const document = parseDocument(await readFile(file, 'utf8'));
      if (document.errors.length) throw new InputError(`${path} is not valid`);
      const env = document.toJS()?.env ?? {};
      // An empty `env:` cannot take entries
      if (!isMap(document.get('env'))) document.delete('env');
      for (const name of remove) {
        if (!Object.hasOwn(env, name)) {
          throw new InputError(`${path} has no env.${name}`);
        }
        document.deleteIn(['env', name]);
      }
      const changed = set.filter(({ name, value }) => env[name] !== value);
      if (!changed.length && !remove.length) {
        throw new InputError('These variables already have these values');
      }
      for (const { name, value } of changed) {
        const old = document.getIn(['env', name], true);
        const scalar = isScalar(old) ? old : new Scalar(value);
        scalar.value = value;
        // Always quoted, because Helm reads a plain on, no or 1_000 as something else
        scalar.type = Scalar.QUOTE_DOUBLE;
        document.setIn(['env', name], scalar);
      }
      await writeFile(file, document.toString({ lineWidth: 0 }));
    },
  });

export const createFileInsertAction = () =>
  createTemplateAction({
    id: 'file:insert',
    description:
      'Inserts text into a file, directly behind other text that must be there exactly once',
    supportsDryRun: true,
    schema: {
      input: {
        path: z => z.string(),
        after: z => z.string().min(1),
        text: z => z.string().min(1),
      },
    },
    async handler(ctx) {
      const { path, after, text } = ctx.input;
      const file = resolveSafeChildPath(ctx.workspacePath, path);
      const parts = (await readFile(file, 'utf8')).split(after);
      if (parts.length !== 2) {
        throw new InputError(
          `${path} must contain this text exactly once, but has it ${
            parts.length - 1
          } times: ${after}`,
        );
      }
      if (parts[1].includes(text) || parts[0].includes(text)) {
        throw new InputError(`${path} already contains: ${text}`);
      }
      await writeFile(file, parts[0] + after + text + parts[1]);
    },
  });

export const createFileReplaceAction = () =>
  createTemplateAction({
    id: 'file:replace',
    description:
      'Replaces every occurrence of a text in a file. Leaves the file alone if there is none.',
    supportsDryRun: true,
    schema: {
      input: {
        path: z => z.string(),
        from: z => z.string().min(1),
        to: z => z.string(),
      },
    },
    async handler(ctx) {
      const { path, from, to } = ctx.input;
      const file = resolveSafeChildPath(ctx.workspacePath, path);
      const text = await readFile(file, 'utf8');
      await writeFile(file, text.split(from).join(to));
    },
  });

export default createBackendModule({
  pluginId: 'scaffolder',
  moduleId: 'template-actions',
  register(reg) {
    reg.registerInit({
      deps: {
        config: coreServices.rootConfig,
        actions: scaffolderActionsExtensionPoint,
      },
      async init({ config, actions }) {
        const integrations = ScmIntegrations.fromConfig(config);
        actions.addActions(
          createGithubSubjectAction(integrations),
          createGithubReleaseCheckAction(integrations),
          createYamlUpdateAction(),
          createYamlEnvAction(),
          createFileInsertAction(),
          createFileReplaceAction(),
        );
      },
    });
  },
});
