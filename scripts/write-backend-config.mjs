import { writeFileSync } from 'node:fs';

writeFileSync(new URL('../public/family-lists-config.json', import.meta.url), JSON.stringify({
  url: process.env.AMPLIFY_BACKEND_URL ?? '',
  key: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '',
}));