import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getHealth } from '../services/api';

/**
 * Checks whether the backend is reachable, once on mount and again whenever
 * `refresh` is called.
 *
 * @returns {{
 *   status: 'checking' | 'connected' | 'error',
 *   health: object | null,   // the /api/health payload when connected
 *   error: Error | null,     // an ApiError when status is 'error'
 *   refresh: () => void,
 * }}
 */
export function useBackendHealth() {
  const [state, setState] = useState({ status: 'checking', health: null, error: null });

  // Each check gets a number; only the most recent one may update state. This
  // discards results that arrive after a newer check started or after unmount.
  const latestCheck = useRef(0);

  const refresh = useCallback(async () => {
    const check = ++latestCheck.current;
    setState({ status: 'checking', health: null, error: null });

    try {
      const health = await getHealth();
      if (check === latestCheck.current) setState({ status: 'connected', health, error: null });
    } catch (error) {
      if (check === latestCheck.current) setState({ status: 'error', health: null, error });
    }
  }, []);

  useEffect(() => {
    refresh();
    return () => {
      latestCheck.current = -1;
    };
  }, [refresh]);

  // The same object is returned until something changes, so it can be shared
  // through context without re-rendering every screen on every render.
  return useMemo(() => ({ ...state, refresh }), [state, refresh]);
}
