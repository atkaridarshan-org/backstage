import { AuthorizeResult } from '@backstage/plugin-permission-common';
import {
  catalogEntityDeletePermission,
  catalogEntityReadPermission,
  catalogLocationCreatePermission,
  catalogLocationDeletePermission,
} from '@backstage/plugin-catalog-common/alpha';
import { techInsightsPermissions } from '@backstage-community/plugin-tech-insights-common';
import { announcementEntityPermissions } from '@backstage-community/plugin-announcements-common';
import {
  devToolsAdministerPermission,
  devToolsConfigReadPermission,
  devToolsInfoReadPermission,
} from '@backstage/plugin-devtools-common';
import { kubernetesProxyPermission } from '@backstage/plugin-kubernetes-common';
import {
  actionExecutePermission,
  taskCreatePermission,
  taskReadPermission,
} from '@backstage/plugin-scaffolder-common/alpha';
import { OwnershipPolicy } from './permissions';

const decide = (permission: any, groups: string[] = ['bookstore-team']) => {
  const ownershipEntityRefs = [
    'user:default/dev',
    ...groups.map(group => `group:default/${group}`),
  ];
  return new OwnershipPolicy({
    getUserInfo: async () => ({
      userEntityRef: 'user:default/dev',
      ownershipEntityRefs,
    }),
  }).handle({ permission }, { credentials: {} } as any);
};

describe('OwnershipPolicy', () => {
  it('denies everything without a user', async () => {
    const policy = new OwnershipPolicy({ getUserInfo: jest.fn() });
    expect(
      await policy.handle({ permission: catalogEntityReadPermission }),
    ).toEqual({ result: AuthorizeResult.DENY });
  });

  it.each([
    catalogEntityDeletePermission,
    catalogLocationDeletePermission,
    kubernetesProxyPermission,
    taskReadPermission,
  ])('lets platform-team do anything: $name', async permission => {
    expect(await decide(permission, ['platform-team'])).toEqual({
      result: AuthorizeResult.ALLOW,
    });
  });

  it.each([['bookstore-team'], ['guests']])(
    'lets everyone in the org read: %s',
    async group => {
      expect(await decide(catalogEntityReadPermission, [group])).toEqual({
        result: AuthorizeResult.ALLOW,
      });
    },
  );

  it.each([
    actionExecutePermission,
    catalogLocationCreatePermission,
    taskCreatePermission,
  ])('lets only project teams run templates: $name', async permission => {
    expect(await decide(permission)).toEqual({
      result: AuthorizeResult.ALLOW,
    });
    for (const groups of [[], ['guests'], ['team'], ['bookstore-team-guests']])
      expect(await decide(permission, groups)).toEqual({
        result: AuthorizeResult.DENY,
      });
  });

  it('lets everyone in the org see scorecards', async () => {
    for (const permission of techInsightsPermissions)
      expect(await decide(permission, ['guests'])).toEqual({
        result: AuthorizeResult.ALLOW,
      });
  });

  it.each([
    catalogLocationDeletePermission,
    kubernetesProxyPermission,
    devToolsAdministerPermission,
    devToolsConfigReadPermission,
    devToolsInfoReadPermission,
    ...Object.values(announcementEntityPermissions),
  ])('denies non-admins: $name', async permission => {
    expect(await decide(permission)).toEqual({
      result: AuthorizeResult.DENY,
    });
  });

  it('lets only owners delete an entity', async () => {
    expect(await decide(catalogEntityDeletePermission)).toMatchObject({
      result: AuthorizeResult.CONDITIONAL,
      conditions: {
        rule: 'IS_ENTITY_OWNER',
        params: {
          claims: ['user:default/dev', 'group:default/bookstore-team'],
        },
      },
    });
  });

  it('shows a template run only to the user who started it', async () => {
    expect(await decide(taskReadPermission)).toMatchObject({
      result: AuthorizeResult.CONDITIONAL,
      conditions: {
        rule: 'IS_TASK_OWNER',
        params: { createdBy: ['user:default/dev'] },
      },
    });
  });
});
