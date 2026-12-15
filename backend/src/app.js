import express from 'express';
import { cors } from './middleware/cors.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createApiRouter } from './routes/index.js';
import { createHealthService } from './services/health.service.js';
import { createHealthController } from './controllers/health.controller.js';
import { createCatalogService } from './services/catalog.service.js';
import { createCatalogController } from './controllers/catalog.controller.js';
import { createProductMatchingService } from './services/productMatching.service.js';
import { createRecipeService } from './services/recipe.service.js';
import { createRecipeController } from './controllers/recipe.controller.js';
import { createGeoSearchService } from './services/geoSearch.service.js';
import { createStoreService } from './services/store.service.js';
import { createStoreController } from './controllers/store.controller.js';
import { createMatchService } from './services/match.service.js';
import { createLocationService } from './services/location.service.js';
import { createLocationController } from './controllers/location.controller.js';
import { loadZipTable } from './utils/zipTable.js';

/**
 * Builds the Express application without starting it, so tests can run it on
 * an ephemeral port.
 *
 * This is the composition root: repositories are passed in, handed to
 * services, and services are handed to controllers. Nothing below this
 * function knows which persistence implementation it is talking to.
 *
 * @param {{ config: object, repositories: object }} deps
 */
export function createApp({ config, repositories }) {
  const healthService = createHealthService({ config, repositories });
  const healthController = createHealthController({ healthService });

  const catalogService = createCatalogService({ repositories });
  const catalogController = createCatalogController({ catalogService });

  const productMatchingService = createProductMatchingService({ repositories });
  const recipeService = createRecipeService({ repositories, productMatchingService });

  const geoSearchService = createGeoSearchService({ repositories });
  const storeService = createStoreService({ repositories, geoSearchService, freshness: config.freshness });
  const storeController = createStoreController({ storeService });

  const matchService = createMatchService({
    repositories,
    recipeService,
    productMatchingService,
    geoSearchService,
    freshness: config.freshness,
  });
  const recipeController = createRecipeController({ recipeService, matchService });

  // Reference data read from a file, not from the repositories: it is the
  // same whichever database is behind them.
  const locationService = createLocationService({ zipTable: loadZipTable() });
  const locationController = createLocationController({ locationService });

  const app = express();
  app.disable('x-powered-by');

  if (config.nodeEnv !== 'test') app.use(requestLogger);
  app.use(cors(config.corsOrigins));
  app.use(express.json({ limit: '100kb' }));

  app.use(
    '/api',
    createApiRouter({ healthController, catalogController, recipeController, storeController, locationController }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
