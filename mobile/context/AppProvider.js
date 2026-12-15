import { createContext, useContext, useMemo, useState } from 'react';
import { useBackendHealth } from '../hooks/useBackendHealth';

// State shared by every screen:
//   - the backend health check (is it reachable, is it serving mock data)
//   - the search settings last used, so a second search starts from them
//
// Both live only in memory; closing the app forgets them.

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const backend = useBackendHealth();
  const [lastSearch, setLastSearch] = useState(null);

  const value = useMemo(() => ({ backend, lastSearch, setLastSearch }), [backend, lastSearch]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useBackend and useLastSearch must be used inside <AppProvider>.');
  return value;
}

/** The backend health check: { status, health, error, refresh }. See hooks/useBackendHealth.js. */
export function useBackend() {
  return useApp().backend;
}

/** [lastSearch, setLastSearch]: the settings of the most recent store search, or null. */
export function useLastSearch() {
  const { lastSearch, setLastSearch } = useApp();
  return [lastSearch, setLastSearch];
}
