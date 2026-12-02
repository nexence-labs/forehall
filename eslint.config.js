import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import typescript from 'typescript-eslint';

/** @type {import('eslint').Linter.Config[]} */
export default [
    js.configs.recommended,
    reactHooks.configs.flat.recommended,
    ...typescript.configs.recommended,
    {
        ...react.configs.flat.recommended,
        ...react.configs.flat['jsx-runtime'], // Required for React 17+
        languageOptions: {
            globals: {
                ...globals.browser,
            },
        },
        rules: {
            'react/react-in-jsx-scope': 'off',
            'react/prop-types': 'off',
            'react/no-unescaped-entities': 'off',
        },
        settings: {
            react: {
                version: '19.0',
            },
        },
    },
    {
        // Build scripts and config files run on Node, not in the browser.
        files: ['scripts/**', '*.config.{js,ts}'],
        languageOptions: {
            globals: {
                ...globals.node,
            },
        },
    },
    {
        ignores: [
            '**/node_modules',
            '**/dist',
            '**/vendor',
            'coverage',
            'tmp',
            // The starter's generated files (Wayfinder, Vite, SSR) and the
            // shadcn components it copies in.
            'starter/bootstrap/ssr',
            'starter/public',
            'starter/storage',
            'starter/resources/js/actions',
            'starter/resources/js/routes',
            'starter/resources/js/wayfinder',
            'starter/resources/js/components/ui',
        ],
    },
    prettier, // Turn off all rules that might conflict with Prettier
];
