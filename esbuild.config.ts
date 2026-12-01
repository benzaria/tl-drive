
import tsconfig from './tsconfig.json' with { type: 'json' }
import { build, type BuildOptions } from 'esbuild'
import { ck, echo } from './src/utils/ansi.ts'
import { args__ } from './src/utils/config.ts'
import { env } from 'process'
import fg from 'fast-glob'

import type { Returns } from './src/types'

const TEST = env.TEST?.toLowerCase() === 'true'
const PROD = env.PROD?.toLowerCase() === 'true'
const DEV = !PROD
const prodButTest = PROD && !TEST

const settings = { DEV, PROD, TEST }
const entries = await fg(['src/**/*.ts', '!src/**/*.d.ts'])

echo({
	settings,
	entries,
})

const esbuildConfig = {
	entryPoints: entries,
	outdir: tsconfig.compilerOptions.outDir,
	write: true,
	bundle: false,
	metafile: true,
	sourcemap: false,
	splitting: false,
	treeShaking: PROD,
	tsconfig: './tsconfig.json',
	resolveExtensions: ['.ts', '.js'],
	minify: false,
	minifySyntax: prodButTest,
	minifyWhitespace: false,
	minifyIdentifiers: false,
	format: 'esm',
	target: 'esnext',
	platform: 'node',
	logLevel: 'info',
	dropLabels: [
		PROD ? 'DEV' : '',
		PROD ? 'TEST' : '',
		TEST ? 'PROD' : '',
	],
	define: {
		DEV: `${DEV}`,
		PROD: `${PROD}`,
		TEST: `${TEST}`,
	},
	loader: { '.json': args__.includes('--json') ? 'json' : 'copy' },
	plugins: [],
} as const satisfies BuildOptions

async function esbuild(config: BuildOptions = esbuildConfig) {
	let res: Awaited<Returns<typeof build>> | null

	try {
		res = await build(config)
		echo.inf(ck.greenBright('Building completed!'))
	} catch (err) {
		res = null
		echo.err(ck.redBright('Building failed:'), err)
	}

	return res
}

if (import.meta.main)
	await esbuild()

export {
	esbuild,
	esbuildConfig,
	settings,
}
