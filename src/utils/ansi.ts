
import ck, {
	type UnderlineColorName,
	type ModifierName,
	type ColorName,
} from 'chalk'

import { type InspectOptions, inspect } from 'util'
import { log } from 'console'

import { args } from './config.ts'
import { v } from './tools.ts'

import type {
	Dictionary,
	Prettify,
	SyncFn,
} from '../types'


type Stringifiable = string | number | null | undefined
type ChalkKeys = ColorName | ModifierName | UnderlineColorName

const tag = <T extends string>(text: T, color: ChalkKeys) =>
	ck.bold(`[${ck[color](text.toUpperCase())}]`) + ' -' as `[${Uppercase<T>}] -`

type EchoFn = (...args: any[]) => void
type Echo = EchoFn & Prettify<
	& Dictionary<'inf' | 'err' | 'wrn', EchoFn>
	& Dictionary<'isp' | 'dir', SyncFn<[item: object, opts?: InspectOptions]>>
>

const echo: Echo = log as any

echo.inf = (...data) => echo(tag('info', 'blue'), ...data)
echo.err = (...data) => echo(tag('error', 'red'), ...data)
echo.wrn = (...data) => echo(tag('warn', 'yellow'), ...data)

echo.dir = (...data) => echo(tag('inspect', 'magenta'), inspect(...data))
echo.isp = (item, opts?) => (DEV || args.verbose ? echo.dir : v())(item, { depth: 5, colors: true , ...opts })

export {
	echo,
	ck,
}

export type {
	Stringifiable,
	ChalkKeys,
	Echo,
}
