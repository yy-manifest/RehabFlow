/**
 * Root Jest Configuration — RehabFlow
 *
 * Test layers:
 * - unit/         Pure logic tests (no DB, no network)
 * - integration/  Real PostgreSQL with RLS + full middleware
 * - workflows/    Clinical workflow logic tests
 * - rls/          Tenant isolation verification
 * - auth/         Authentication + authorization
 * - e2e/          End-to-end clinical flow tests
 */
export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: [
    '<rootDir>/tests/**/*.test.ts',
  ],
  testPathIgnorePatterns: [
    '/node_modules/',
    '/dist/',
  ],
  moduleNameMapper: {
    '^@rehabflow/shared$': '<rootDir>/packages/shared/src',
    '^@rehabflow/shared/(.*)$': '<rootDir>/packages/shared/src/$1',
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
  testTimeout: 30000,
  verbose: true,
  collectCoverageFrom: [
    'apps/api/src/**/*.ts',
    'packages/shared/src/**/*.ts',
    '!**/*.d.ts',
    '!**/node_modules/**',
  ],
};
