// Regenerates Expo Router's typed-route declarations (.expo/types/router.d.ts) without starting
// the dev server, so `npm run typecheck` always checks links against the routes that exist.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(projectRoot, 'package.json'));
const cliRequire = createRequire(require.resolve('@expo/cli/package.json', { paths: [path.dirname(require.resolve('expo/package.json'))] }));
// Must be set before the module loads: it reads the app root at import time.
process.env.EXPO_ROUTER_APP_ROOT = path.join(projectRoot, 'src', 'app');
const typedRoutes = cliRequire(cliRequire.resolve('@expo/router-server/build/typed-routes'));
const typesDirectory = path.join(projectRoot, '.expo', 'types');
mkdirSync(typesDirectory, { recursive: true });
typedRoutes.regenerateDeclarations(typesDirectory);
console.log('Typed routes written to .expo/types/router.d.ts');
