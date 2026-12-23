import {
  coreServices,
  createBackendModule,
  UserInfoService,
} from '@backstage/backend-plugin-api';
import {
  catalogConditions,
  createCatalogConditionalDecision,
} from '@backstage/plugin-catalog-backend/alpha';
import {
  AuthorizeResult,
  isResourcePermission,
  PolicyDecision,
} from '@backstage/plugin-permission-common';
import {
  PermissionPolicy,
  PolicyQuery,
  PolicyQueryUser,
} from '@backstage/plugin-permission-node';
import { policyExtensionPoint } from '@backstage/plugin-permission-node/alpha';
import {
  createScaffolderTaskConditionalDecision,
  scaffolderTaskConditions,
} from '@backstage/plugin-scaffolder-backend/alpha';

const ADMIN_GROUP = 'group:default/platform-team';

// Every project's team is called <project>-team. Other teams, such as guests, may only read.
const PROJECT_TEAM = /^group:default\/.+-team$/;

// What project teams may do besides reading. Everything else is for owners or admins.
const TEAMS = new Set([
  'catalog.location.create', // registering the component a template created
  'scaffolder.action.execute',
  'scaffolder.task.create',
]);

// Showing a scorecard runs its checks. They only read the catalog, so this counts as reading.
const RUN_CHECKS = 'tech-insights.check.run';

export class OwnershipPolicy implements PermissionPolicy {
  constructor(
    private readonly userInfo: Pick<UserInfoService, 'getUserInfo'>,
  ) {}

  async handle(
    { permission }: PolicyQuery,
    user?: PolicyQueryUser,
  ): Promise<PolicyDecision> {
    if (!user) return { result: AuthorizeResult.DENY };

    const { userEntityRef, ownershipEntityRefs } =
      await this.userInfo.getUserInfo(user.credentials);
    if (ownershipEntityRefs.includes(ADMIN_GROUP)) {
      return { result: AuthorizeResult.ALLOW };
    }

    // The portal's own configuration and tasks. Most of these permissions count as reading.
    if (permission.name.startsWith('devtools.')) {
      return { result: AuthorizeResult.DENY };
    }

    // Task logs and inputs belong to whoever ran the template
    if (isResourcePermission(permission, 'scaffolder-task')) {
      return createScaffolderTaskConditionalDecision(
        permission,
        scaffolderTaskConditions.isTaskOwner({ createdBy: [userEntityRef] }),
      );
    }

    if (
      permission.attributes.action === 'read' ||
      permission.name === RUN_CHECKS ||
      (TEAMS.has(permission.name) &&
        ownershipEntityRefs.some(ref => PROJECT_TEAM.test(ref)))
    ) {
      return { result: AuthorizeResult.ALLOW };
    }

    if (isResourcePermission(permission, 'catalog-entity')) {
      return createCatalogConditionalDecision(
        permission,
        catalogConditions.isEntityOwner({ claims: ownershipEntityRefs }),
      );
    }

    return { result: AuthorizeResult.DENY };
  }
}

export default createBackendModule({
  pluginId: 'permission',
  moduleId: 'ownership-policy',
  register(reg) {
    reg.registerInit({
      deps: {
        policy: policyExtensionPoint,
        userInfo: coreServices.userInfo,
      },
      async init({ policy, userInfo }) {
        policy.setPolicy(new OwnershipPolicy(userInfo));
      },
    });
  },
});
