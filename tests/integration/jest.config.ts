/**
 * Jest config for integration tests.
 * Requires running PostgreSQL with migrations applied.
 *
 * Usage:
 *   docker compose up -d
 *   pnpm db:migrate
 *   npx jest --config tests/integration/jest.config.ts
 */
export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['**/*.test.ts'],
  setupFilesAfterSetup: [],
  testTimeout: 30000,
  moduleNameMapper: {
    '^@rehabflow/shared$': '<rootDir>/../../packages/shared/src',
    '^@rehabflow/shared/(.*)$': '<rootDir>/../../packages/shared/src/$1',
  },
  transform: {
    '^.+\\.tsx?$': ['ts-jest', {
      tsconfig: {
        target: 'ES2022',
        module: 'commonjs',
        moduleResolution: 'node',
        esModuleInterop: true,
        strict: true,
        skipLibCheck: true,
        resolveJsonModule: true,
      },
    }],
  },
};
