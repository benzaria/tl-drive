
import stylistic, { type UnprefixedRuleOptions } from '@stylistic/eslint-plugin'
import tsconfig from './tsconfig.json' with { type: 'json' }
import * as jsoncParser from 'jsonc-eslint-parser'
import type { ESLintRules } from 'eslint/rules'
import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'
import jsonc from 'eslint-plugin-jsonc'
import type { Linter } from 'eslint'
import globals from 'globals'
import js from '@eslint/js'


type RuleType = Linter.RuleEntry<unknown[]>

type StylisticRules = {
	[Rule in keyof UnprefixedRuleOptions as `@stylistic/${Rule}`]?:
	string extends Rule
		? RuleType
		: Linter.RuleEntry<UnprefixedRuleOptions[Rule]>
}

type TSEslintRules = {
	[Rule in keyof ESLintRules as `@typescript-eslint/${Rule}`]?:
	string extends Rule
		? RuleType
		: ESLintRules[Rule]
}

type JsoncRules = {
	[Rule in keyof ESLintRules as `jsonc/${Rule}`]?:
	string extends Rule
		? RuleType
		: ESLintRules[Rule]
}

export const eslintConfig = [

	// Global ignores
	{
		name: 'global-ignores',
		ignores: [
			...tsconfig.exclude,
			'test/!_*',
		],
	},

	// JavaScript / TypeScript
	{
		name: 'js-ts',
		files: ['**/*.{js,ts,mjs,mts,cjs,cts}'],

		extends: [
			js.configs.recommended,
			tseslint.configs.recommended,
			tseslint.configs.stylistic,
		],

		languageOptions: {
			ecmaVersion: 'latest',
			sourceType: 'module',
			globals: {
				...globals.node,
				// ...globals.browser,
			},
		},

		plugins: { '@stylistic': stylistic },
		rules: {

			...{
				'no-useless-escape': 'off',
				'no-unused-labels': 'off',
				'no-unused-vars': 'off',
				'prefer-const': 'off',
				'no-console': 'warn',
			} satisfies Partial<ESLintRules>,

			...{
				'@typescript-eslint/consistent-indexed-object-style': 'off',
				'@typescript-eslint/explicit-module-boundary-types': 'off',
				'@typescript-eslint/consistent-type-definitions': 'off',
				'@typescript-eslint/no-unused-expressions': 'off',
				'@typescript-eslint/no-empty-object-type': 'off',
				'@typescript-eslint/no-explicit-any': 'off',
				'@typescript-eslint/ban-ts-comment': 'warn',
				'@typescript-eslint/no-namespace': 'off',

				'@typescript-eslint/no-unused-vars': ['warn',
					{
						argsIgnorePattern: '^_',
						varsIgnorePattern: '^_',
						ignoreRestSiblings: true,
					},
				],

			} satisfies TSEslintRules,

			...{
				'@stylistic/no-mixed-spaces-and-tabs': ['error', 'smart-tabs'],
				'@stylistic/computed-property-spacing': ['error', 'never'],
				'@stylistic/comma-dangle': ['error', 'always-multiline'],
				'@stylistic/template-curly-spacing': ['error', 'never'],
				'@stylistic/array-bracket-spacing': ['error', 'never'],
				'@stylistic/eol-last': ['error', 'always'],
				'@stylistic/semi': ['error', 'never'],

				'@stylistic/no-trailing-spaces': ['error',
					{
						skipBlankLines: false,
						ignoreComments: false,
					},
				],

				'@stylistic/no-multiple-empty-lines': ['error',
					{
						max: 2,
						maxEOF: 0,
						maxBOF: 1,
					},
				],

				'@stylistic/indent': ['error', 'tab',
					{
						SwitchCase: 1,
						VariableDeclarator: 1,
						ObjectExpression: 1,
						ArrayExpression: 1,
						outerIIFEBody: 1,
						flatTernaryExpressions: true,
						ignoredNodes: [],
					},
				],

				'@stylistic/quotes': ['warn', 'single',
					{
						avoidEscape: true,
						allowTemplateLiterals: 'always',
					},
				],

				'@stylistic/object-curly-spacing': ['error', 'always',
					{
						arraysInObjects: false,
						objectsInObjects: false,
					},
				],

			} satisfies StylisticRules,
		},
	},

	// JSON / JSONC
	{
		name: 'json',
		files: ['**/*.{json,jsonc}'],

		extends: [
			js.configs.recommended,
			jsonc.configs['recommended-with-json'],
		],

		languageOptions: { parser: jsoncParser },

		plugins: { '@stylistic': stylistic },
		rules: {
			// JSON has no semicolons, quotes around property names
			// are controlled by the JSON parser itself.

			...{
				'jsonc/array-bracket-spacing': ['error', 'never'],
				'jsonc/quote-props': ['warn', 'consistent'],
				'jsonc/comma-dangle': ['error', 'never'],
				'jsonc/quotes': ['error', 'double'],
				'jsonc/no-dupe-keys': ['error'],
				'jsonc/no-comments': ['off'],

				'jsonc/object-curly-spacing': ['error', 'always',
					{
						arraysInObjects: false,
						objectsInObjects: false,
					},
				],

				'jsonc/indent': ['error', 2,
					{
						SwitchCase: 1,
						ObjectExpression: 1,
						ArrayExpression: 1,
						ignoredNodes: [],
					},
				],

			} satisfies JsoncRules,

			...{
				'@stylistic/no-mixed-spaces-and-tabs': ['error', 'smart-tabs'],
				'@stylistic/eol-last': ['error', 'never'],

				'@stylistic/no-trailing-spaces': ['error',
					{
						skipBlankLines: false,
						ignoreComments: false,
					},
				],

				'@stylistic/no-multiple-empty-lines': ['error',
					{
						max: 1,
						maxEOF: 0,
						maxBOF: 1,
					},
				],

			} satisfies StylisticRules,
		},
	},
] as const satisfies Parameters<typeof defineConfig>

export default defineConfig(eslintConfig)
