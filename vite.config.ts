import { defineConfig } from 'vite-plus'

export default defineConfig({
  // Formats the way the code is already written: no semicolons, single quotes, no trailing commas
  fmt: {
    semi: false,
    singleQuote: true,
    trailingComma: 'none',
    printWidth: 140,
    ignorePatterns: ['drizzle/meta/**', 'README.md', '.lerd.yaml', 'dist/**', '.astro/**']
  },
  lint: {
    jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],
    rules: { 'vite-plus/prefer-vite-plus-imports': 'error' },
    options: { typeAware: true, typeCheck: true }
  }
})
