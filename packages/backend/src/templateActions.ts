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
import { parseDocument } from 'yaml';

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
      const { host, owner, repo } = parseRepoUrl(
        ctx.input.repoUrl,
        integrations,
      );
      if (!owner) throw new InputError('repoUrl has no owner');
      if (ctx.isDryRun) {
        ctx.output('subject', `repo:${owner}@0/${repo}@0`);
        return;
      }
      const { headers } =
        await DefaultGithubCredentialsProvider.fromIntegrations(
          integrations,
        ).getCredentials({ url: `https://${host}/${owner}/${repo}` });
      const api = integrations.github.byHost(host)?.config.apiBaseUrl;
      const response = await fetch(`${api}/repos/${owner}/${repo}`, {
        headers,
      });
      if (!response.ok) throw await ResponseError.fromResponse(response);
      const { id, owner: account } = await response.json();
      ctx.output('subject', `repo:${owner}@${account.id}/${repo}@${id}`);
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
        actions.addActions(
          createGithubSubjectAction(ScmIntegrations.fromConfig(config)),
          createYamlUpdateAction(),
        );
      },
    });
  },
});
