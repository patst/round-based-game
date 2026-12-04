// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  // ADR-0003: the rules core is pure. It must not import the engine, the DOM layers or other app layers.
  {
    files: ['src/core/**/*.ts'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['three', 'three/*'],
              message: 'core/ must not depend on the renderer (ADR-0003).',
            },
            {
              group: ['**/render/**', '**/ui/**', '**/app/**', '**/ai/**'],
              message: 'core/ must not import higher layers (docs/architecture/overview.md).',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'core/ is pure: no DOM (ADR-0003).' },
        { name: 'document', message: 'core/ is pure: no DOM (ADR-0003).' },
        { name: 'localStorage', message: 'core/ is pure: persistence lives in app/.' },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use the seeded RNG in GameState (ADR-0003).',
        },
        { object: 'Date', property: 'now', message: 'core/ must be deterministic (ADR-0003).' },
      ],
    },
  },
  {
    files: ['src/ai/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['three', 'three/*'], message: 'ai/ must not depend on the renderer.' },
            {
              group: ['**/render/**', '**/ui/**', '**/app/**'],
              message: 'ai/ may only import core/.',
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use the seeded RNG in GameState (ADR-0003).',
        },
      ],
    },
  },
);
