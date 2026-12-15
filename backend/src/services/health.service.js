/**
 * Reports whether the API is up and which persistence implementation backs it.
 *
 * @param {{ config: { nodeEnv: string }, repositories: { kind: string } }} deps
 */
export function createHealthService({ config, repositories }) {
  const startedAt = Date.now();

  return {
    getHealth() {
      return {
        status: 'ok',
        service: 'grocery-app-backend',
        environment: config.nodeEnv,
        // 'mock' until the MySQL repositories replace the in-memory ones.
        dataSource: repositories.kind,
        // Present only with mock data: where the mock stores are, so the app
        // can search there instead of at the user's real location.
        demoLocation: repositories.demoLocation ?? null,
        uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        timestamp: new Date().toISOString(),
      };
    },
  };
}
