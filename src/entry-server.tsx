import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { HelmetProvider, type HelmetServerState } from 'react-helmet-async';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';

export function render(url: string) {
  const helmetContext: { helmet?: HelmetServerState } = {};
  const queryClient = new QueryClient();
  const basename = import.meta.env.BASE_URL;
  const location = `${basename.replace(/\/$/, '')}${url}`;

  const html = renderToString(
    <HelmetProvider context={helmetContext}>
      <QueryClientProvider client={queryClient}>
        <StaticRouter basename={basename} location={location}>
          <App />
        </StaticRouter>
      </QueryClientProvider>
    </HelmetProvider>
  );

  const { helmet } = helmetContext;
  const head = helmet
    ? `${helmet.title?.toString() ?? ''}${helmet.meta?.toString() ?? ''}${helmet.link?.toString() ?? ''}${helmet.script?.toString() ?? ''}`
    : '';

  return { html, head };
}
