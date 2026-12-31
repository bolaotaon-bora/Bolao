import { useCallback, useEffect, useState } from 'react';
import type { AppRoute } from '../types';

const VALID_ROUTES: AppRoute[] = ['inicio', 'historico', 'perfil', 'admin'];

function parseHash(): AppRoute {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if (VALID_ROUTES.includes(raw as AppRoute)) {
    return raw as AppRoute;
  }
  return 'inicio';
}

export function useHashRoute(): [AppRoute, (route: AppRoute) => void] {
  const [route, setRoute] = useState<AppRoute>(() => parseHash());

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    window.location.hash = `#/${next}`;
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return [route, navigate];
}
