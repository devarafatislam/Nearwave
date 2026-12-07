import { config } from 'dotenv';

// Load the test database and settings before any module reads the environment.
config({ path: '.env.test', override: true, quiet: true });
