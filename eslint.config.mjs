// ESLint cho mã nguồn AIPSO (không áp cho file mẫu trong stack-packs, gói sinh ra hay dữ liệu chạy).
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/coverage/**', '.golden/**', 'runs/**', 'artifacts/**', 'stack-packs/**/files/**', 'docs/**', '.superpowers/**', '.taste-skill/**', 'apps/extension/skills/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
  {
    files: ['apps/extension/src/webview/**/*.ts'],
    languageOptions: { globals: { ...globals.browser } },
  },
);
