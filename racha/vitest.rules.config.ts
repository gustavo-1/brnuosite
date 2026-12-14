import { defineConfig } from 'vitest/config';

// Testes das regras do Firestore. Precisam do emulador: `npm run test:rules`.
export default defineConfig({
  test: {
    include: ['tests/**/*.rules.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
