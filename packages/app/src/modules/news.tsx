import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { Link, Progress, ResponseErrorPanel } from '@backstage/core-components';
import { HomePageWidgetBlueprint } from '@backstage/plugin-home-react/alpha';
import { useAnnouncements } from '@backstage-community/plugin-announcements-react';

const News = () => {
  const { announcements, loading, error } = useAnnouncements({
    max: 3,
    active: true,
    current: true,
  });
  if (loading) return <Progress />;
  if (error) return <ResponseErrorPanel error={error} />;
  if (!announcements.count) return <>No news right now.</>;
  return (
    <ul>
      {announcements.results.map(({ id, title, excerpt }) => (
        <li key={id}>
          <Link to={`/announcements/view/${id}`}>{title}</Link>: {excerpt}
        </li>
      ))}
    </ul>
  );
};

/** Announcements on the home page. The plugin has no widget for it, and its banner fails on most pages. */
export const newsModule = createFrontendModule({
  pluginId: 'home',
  extensions: [
    HomePageWidgetBlueprint.make({
      name: 'news',
      params: {
        name: 'HomePageNews',
        title: 'News',
        components: async () => ({ Content: News }),
      },
    }),
  ],
});
