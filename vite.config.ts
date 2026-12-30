import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite-plus'

export default defineConfig({
  // The same "@/" shortcut for src that tsconfig.json declares, for the tests
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // Formats the way the code is already written: no semicolons, single quotes, no trailing commas
  fmt: {
    semi: false,
    singleQuote: true,
    trailingComma: 'none',
    printWidth: 140,
    ignorePatterns: ['drizzle/meta/**', 'README.md', '.lerd.yaml', 'dist/**', 'dist-e2e/**', '.astro/**']
  },
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    // The address the tests treat as the site's own
    env: { SITE_URL: 'http://guides.test' },
    coverage: {
      provider: 'v8',
      // The code that holds the site's logic. Pages, components and the seed script are checked by looking at the site.
      include: ['src/lib/**', 'src/db/**', 'src/pages/api/**'],
      exclude: ['src/lib/types.ts', 'src/db/seed.ts'],
      reporter: ['text', 'lcov'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 }
    }
  },
  lint: {
    jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],
    rules: { 'vite-plus/prefer-vite-plus-imports': 'error' },
    options: { typeAware: true, typeCheck: true }
  }
})
