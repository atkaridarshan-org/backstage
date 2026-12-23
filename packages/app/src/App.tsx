import { createApp } from '@backstage/frontend-defaults';
import catalogPlugin from '@backstage/plugin-catalog/alpha';
import githubActionsPlugin from '@backstage-community/plugin-github-actions/alpha';
import { devToolsModule } from './modules/devtools';
import { navModule } from './modules/nav';
import { newsModule } from './modules/news';
import { signInModule } from './modules/signIn';

// Plugins with a default export are found through `app.packages` in app-config.yaml.
export default createApp({
  features: [
    catalogPlugin,
    githubActionsPlugin,
    devToolsModule,
    navModule,
    newsModule,
    signInModule,
  ],
});
