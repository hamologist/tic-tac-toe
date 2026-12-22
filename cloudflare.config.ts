import { bindings, defineConfig, exports, triggers } from 'cf/config';
import * as entrypoint from './server/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'tic-tac-toe',
    compatibilityDate: '2026-12-17',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint,
    // The app. Everything else goes to the Worker.
    assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api/*', '/ws/*'] },
    observability: { enabled: true, logs: { enabled: true } },
    exports: {
      TicTacToeGame: exports.durableObject({ storage: 'sqlite' }),
    },
    triggers: [triggers.scheduled({ schedule: '0 * * * *' })],
    env: {
      // A placeholder that works locally. The real database is created before the first deploy.
      DB: bindings.d1({ id: '00000000-0000-4000-8000-000000000000' }),
      // Requests per visitor, in each Cloudflare location.
      RATE_LIMIT: bindings.rateLimit({ namespace: '1002', simple: { limit: 50, period: 10 } }),
    },
  },
});
