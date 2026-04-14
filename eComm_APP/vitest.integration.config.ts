import dotenv from 'dotenv';
import { mergeConfig } from 'vitest/config';
import base from './vitest.config';

dotenv.config({ path: '.env.test' });
dotenv.config();

export default mergeConfig(base, {
  test: {
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/integration/**/*.test.ts'],
  },
});
