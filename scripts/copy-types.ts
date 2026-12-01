
import tsconfig from '../tsconfig.json' with { type: 'json' }
import { dirname, join } from 'path'
import { cp } from 'fs/promises'
import fg from 'fast-glob'

const files = await fg('src/**/*.d.ts')
const parents = files.map(dirname)

const parent = parents[0]
const types = parent.split('/').pop()!

if (!parents.every(dir => dir === parent))
	throw new Error('dts files should be in the same directory')

await cp(parent, join(tsconfig.compilerOptions.outDir, types), { recursive: true })
