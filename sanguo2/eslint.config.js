import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: ['dist/**', 'node_modules/**'],
  },
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use core/rng.ts instead of Math.random() in src/core.',
        },
        {
          object: 'Date',
          property: 'now',
          message: 'Date.now() is banned in src/core for determinism.',
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'DOM globals are banned in src/core.' },
        { name: 'document', message: 'DOM globals are banned in src/core.' },
      ],
    },
  },
);
