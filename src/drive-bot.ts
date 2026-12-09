
import { hydrateFiles } from '@grammyjs/files'
import { Bot } from 'grammy'

import { _class, ifNotBot } from './utils/tools.ts'
import { TLCreds } from './utils/config.ts'

import type {
	AnyRecord,
	Api,
	ApiNoRawFn,
	DriveBotInt,
	Context,
	MergeFileApi,
} from './types'


const configureDriveBot = (bot: TLBot) => {
	const { id, token, api: { config: { use }}} = bot

	use(hydrateFiles(token))
	use((prev, method, payload, signal) =>
		(payload as AnyRecord)?.chat_id !== undefined
			? prev(method, payload, signal)
			: prev(method, { ...payload, chat_id: id }, signal),
	)

	return bot as DriveBot
}

type TLBot = Bot<Context, Api> & TLCreds

const TLBot = _class(
	function TLBot(creds: TLCreds = TLCreds) {
		return Object.defineProperties(
			new Bot<Context, Api>(creds.token) as TLBot,
			{
				id: { get: () => +creds.id },
				token: { get: () => creds.token },
			},
		)
	},
)

type DriveBot = TLBot & MergeFileApi<DriveBotInt & ApiNoRawFn>

const DriveBot: {
	new (bot?: TLBot | undefined): DriveBot
	new (creds?: TLCreds | undefined): DriveBot
} = _class(
	function DriveBot(credsORbot?: TLBot | TLCreds) {
		return new Proxy(
			configureDriveBot(ifNotBot(credsORbot, TLBot)),
			{
				get(bot, key) {
					if (Reflect.has(bot, key)) {
						const val = Reflect.get(bot, key, bot)
						return typeof val === 'function'
							? val.bind(bot)
							: val
					}

					const val = Reflect.get(bot.api, key)
					return typeof val === 'function'
						? Reflect.get(bot.api.raw, key)
						: val
				},
			},
		)
	},
)

export {
	configureDriveBot,
	DriveBot,
	TLBot,
}
