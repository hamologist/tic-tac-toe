import { bindings, defineConfig, exports, triggers } from 'cf/config';
import * as entrypoint from './server/index.ts' with { type: 'cf-worker' };

export default defineConfig(({ isPreview }) => ({
  worker: {
    name: 'tic-tac-toe',
    compatibilityDate: '2026-12-17',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint,
    domains: ['tictactoe.hamologist.com'],
    // Lets pull requests have a preview on workers.dev.
    previewUrls: true,
    // The app. Everything else goes to the Worker.
    assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api/*', '/ws/*'] },
    observability: { enabled: true, logs: { enabled: true } },
    exports: {
      TicTacToeGame: exports.durableObject({ storage: 'sqlite' }),
    },
    // Previews can't have a schedule.
    triggers: isPreview ? [] : [triggers.scheduled({ schedule: '0 * * * *' })],
    env: {
      // Previews share a database of their own, so they can't touch real players.
      DB: bindings.d1({ id: isPreview ? '288142bf-2ad6-45e5-9938-e3d397de3e12' : '6ba1485f-493b-458b-9a32-f2ed8b163659' }),
      // Requests per visitor, in each Cloudflare location.
      RATE_LIMIT: bindings.rateLimit({ namespace: '1002', simple: { limit: 50, period: 10 } }),
    },
  },
}));
