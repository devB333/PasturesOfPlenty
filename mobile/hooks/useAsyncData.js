import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Loads data when the screen mounts and whenever `key` changes, and again
 * when `reload` is called.
 *
 * @template T
 * @param {() => Promise<T>} load Fetches the data. May be a new function on every render.
 * @param {string} key Identifies what is being loaded; a new key starts a new load.
 * @returns {{
 *   status: 'loading' | 'ready' | 'error',
 *   data: T | null,       // kept while reloading, so the screen does not blank
 *   error: Error | null,
 *   reloading: boolean,   // a reload is running and `data` is the previous result
 *   reload: () => void,
 *   setData: (data: T) => void,  // for results the screen already has (e.g. after saving)
 * }}
 */
export function useAsyncData(load, key) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null, reloading: false });

  // Always call the newest `load` without making it a dependency.
  const loadRef = useRef(load);
  loadRef.current = load;

  // Each request gets a number; only the most recent may update state. This
  // discards answers that arrive late, after a newer request or after unmount.
  const latest = useRef(0);

  const run = useCallback(async ({ keepData }) => {
    const request = ++latest.current;
    setState((previous) =>
      keepData && previous.data !== null
        ? { ...previous, error: null, reloading: true }
        : { status: 'loading', data: null, error: null, reloading: false },
    );

    try {
      const data = await loadRef.current();
      if (request === latest.current) setState({ status: 'ready', data, error: null, reloading: false });
    } catch (error) {
      if (request === latest.current) setState({ status: 'error', data: null, error, reloading: false });
    }
  }, []);

  useEffect(() => {
    run({ keepData: false });
    return () => {
      latest.current += 1; // anything still in flight is now out of date
    };
  }, [key, run]);

  const reload = useCallback(() => run({ keepData: true }), [run]);
  const setData = useCallback((data) => {
    latest.current += 1;
    setState({ status: 'ready', data, error: null, reloading: false });
  }, []);

  return { ...state, reload, setData };
}
