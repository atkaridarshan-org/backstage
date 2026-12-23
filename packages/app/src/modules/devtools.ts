import { createFrontendModule } from '@backstage/frontend-plugin-api';
import devToolsPlugin from '@backstage/plugin-devtools/alpha';

/** Only people who may open DevTools see it in the sidebar. */
export const devToolsModule = createFrontendModule({
  pluginId: 'devtools',
  extensions: [
    devToolsPlugin.getExtension('page:devtools').override({
      if: { permissions: { $contains: 'devtools.info#read' } },
    }),
  ],
});
