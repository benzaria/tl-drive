
import { parseArgs, type ParseArgsOptionsConfig } from 'util'
import { argv, env } from 'process'
import { log } from 'console'


const credsError = () => {throw new Error('TL: `id` and/or `token` are not defined in EnvVar')}

type TLCreds = {
	readonly id: number
	readonly token: string
}

const TLCreds: TLCreds = {
	get id() { return +(env.TL_ID || credsError()) },
	get token() { return env.TL_TOKEN || credsError() },
}

const parseOptions = {
	silent:  { type: 'boolean', default: false, short: 's' },
	verbose: { type: 'boolean', default: false, short: 'v' },
} as const satisfies ParseArgsOptionsConfig

const { values, positionals: args__ } = parseArgs({
	allowPositionals: true,
	options: parseOptions,
	args: argv.slice(2),
	strict: false,
})

const args = { ...values }

DEV: log({ args, args__ })

export {
	args,
	args__,
	TLCreds,
}

// @ts-expect-error ...
DEV: global.PROD = env.PROD?.toLowerCase() === 'true'; global.DEV = !PROD; global.TEST = env.TEST?.toLowerCase() === 'true'
