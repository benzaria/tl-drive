
import ck, {
	type UnderlineColorName,
	type ModifierName,
	type ColorName,
} from 'chalk'

import { type InspectOptions, inspect } from 'util'
import { log } from 'console'

import { keys, v } from './tools.ts'
import { args } from './config.ts'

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
	& Dictionary<'isp' | 'dir', SyncFn<[
		obj: object | Dictionary<object>,
		opts?: InspectOptions,
	]>>
>

const echo: Echo = log as any

echo.inf = (...data) => echo(tag('info', 'blue'), ...data)
echo.err = (...data) => echo(tag('error', 'red'), ...data)
echo.wrn = (...data) => echo(tag('warn', 'yellow'), ...data)

echo.isp = (obj, opts?) => {
	if (DEV || args.verbose)
		echo.dir(obj, { depth: 5, colors: true , ...opts })
}

echo.dir = (obj, opts?) => {
	const
		data = [],
		items = keys(obj),
		fitem = items[0],
		felem = (obj as any)[fitem]

	if (items.length === 1 && typeof felem === 'object')
		data.push(fitem, inspect(felem, opts))
	else
		data.push(inspect(obj, opts))

	echo(tag('inspect', 'magenta'), ...data)
}

export {
	echo,
	ck,
}

export type {
	Stringifiable,
	ChalkKeys,
	Echo,
}
