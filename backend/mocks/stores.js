// ============================================================================
// MOCK DATA - fictional stores for development and testing only.
// Names and addresses are invented; coordinates are scattered around
// MOCK_CENTER so distance calculations have something realistic to work with.
// ============================================================================

/** A convenient "user location" for development: all stores are placed relative to it. */
export const MOCK_CENTER = Object.freeze({ latitude: 39.9612, longitude: -82.9988 });

/** The real ZIP code MOCK_CENTER falls in, so a ZIP search can reach the mock stores. */
export const MOCK_CENTER_ZIP = '43215';

export const mockStores = [
  {
    id: 'store-001',
    name: 'Mock Mart Downtown',
    retailer: 'Mock Mart',
    address: '100 Example Ave, Mockville',
    latitude: 39.965,
    longitude: -83.001, // ~0.5 km from MOCK_CENTER
  },
  {
    id: 'store-002',
    name: 'Sample Foods North',
    retailer: 'Sample Foods',
    address: '2200 Placeholder Rd, Mockville',
    latitude: 40.015,
    longitude: -83.012, // ~6 km
  },
  {
    id: 'store-003',
    name: 'Demo Grocer East',
    retailer: 'Demo Grocer',
    address: '45 Fixture Blvd, Mockville',
    latitude: 39.955,
    longitude: -82.93, // ~6 km
  },
  {
    id: 'store-004',
    name: 'Placeholder Pantry South',
    retailer: 'Placeholder Pantry',
    address: '780 Sample St, Mockville',
    latitude: 39.89,
    longitude: -82.995, // ~8 km
  },
  {
    id: 'store-005',
    name: 'Mock Mart Far Suburb',
    retailer: 'Mock Mart',
    address: '9000 Distant Pkwy, Farfield',
    latitude: 40.25,
    longitude: -83.15, // ~34 km - outside a typical search radius
  },
];
