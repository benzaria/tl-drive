
import { hydrateFiles } from '@grammyjs/files'
import { Bot } from 'grammy'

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

	return bot
}

type TLBot = Bot<Context, Api> & { readonly id: number }
const TLBot: new (creds?: {
	readonly id: string;
	readonly token: string;
}) => TLBot =
	function (creds = TLCreds) {
		if (!new.target)
			throw new TypeError('Class constructor TLBot cannot be invoked without \'new\'')

		return Object.assign(
			new Bot<Context, Api>(creds.token),
			{ id: creds.id },
		)
	} as any

type DriveBot = TLBot & MergeFileApi<DriveBotInt & ApiNoRawFn>
const DriveBot: {
	new (bot?: TLBot): DriveBot
	new (creds?: TLCreds): DriveBot
} =
	function (creds_bot?: TLBot | TLCreds) {
		if (!new.target)
			throw new TypeError('Class constructor DriveBot cannot be invoked without \'new\'')

		creds_bot = creds_bot instanceof Bot
			? creds_bot
			: new TLBot(creds_bot)

		return new Proxy(
			configureDriveBot(creds_bot),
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
	} as any


export {
	DriveBot,
	TLBot,
}
