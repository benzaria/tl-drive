
import unusedImports from 'eslint-plugin-unused-imports'
import type { ESLintRules } from 'eslint/rules'
import { defineConfig } from 'eslint/config'

type UnusedImports = {
	[K in `unused-imports/no-unused-${'vars' | 'imports'}`]?: ESLintRules['no-unused-vars']
}

export default defineConfig({
	files: ['dist/**/*.{js,cjs,mjs}'],
	plugins: { 'unused-imports': unusedImports },
	rules: {
		...{
			'unused-imports/no-unused-imports': 'warn',
			'unused-imports/no-unused-vars': 'warn',
		} satisfies UnusedImports,
	},
})
