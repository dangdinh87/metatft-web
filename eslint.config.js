// Lint: correctness rules only (style is the formatter's job). Typecheck runs separately via tsc.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'profile', 'plans', '.wrangler', 'public', 'data', '.cache', 'admin/dist', 'admin/.data'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node, ...globals.serviceworker },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // tsc already enforces unused locals/params (noUnusedLocals); avoid double reports
      '@typescript-eslint/no-unused-vars': 'off',
      // JSON datasets and third-party payloads are typed at the boundary with casts
      '@typescript-eslint/no-explicit-any': 'warn',
      'no-empty': ['error', { allowEmptyCatch: true }],
      // Input sanitizers strip C0 control characters on purpose (/[\x00-\x1f]/)
      'no-control-regex': 'off',
    },
  },
  {
    files: ['scripts/**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node } },
    rules: { 'no-empty': ['error', { allowEmptyCatch: true }], 'no-unused-vars': 'warn' },
  }
);
