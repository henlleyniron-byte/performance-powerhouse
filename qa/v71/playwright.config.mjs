import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import shared from '../playwright.config.mjs';

const port = 4175;
const baseURL = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: '.',
  workers: 1,
  retries: 0,
  projects: shared.projects,
  use: { ...shared.use, baseURL, serviceWorkers: 'block' },
  webServer: {
    command: 'python3 qa/v71/preview.py --port ' + port,
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    url: baseURL + '/study-library/',
    reuseExistingServer: false,
  },
});
