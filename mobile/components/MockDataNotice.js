import { Notice } from './Notice';

/**
 * Shown wherever stores or prices appear while the backend serves mock data,
 * so invented prices are never mistaken for real ones.
 * @param {{ dataSource: string | undefined }} props The backend's `dataSource` from /api/health.
 */
export function MockDataNotice({ dataSource }) {
  if (dataSource !== 'mock') return null;

  return (
    <Notice tone="info" title="Demo data" testID="mock-notice">
      Stores, products, and prices are made up for development. They are not real.
    </Notice>
  );
}
