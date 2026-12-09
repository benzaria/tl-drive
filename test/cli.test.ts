/* eslint-disable @typescript-eslint/no-unused-vars */

import { DriveStore } from '../src/drive-store.ts'
import { DriveBot } from '../src/drive-bot.ts'
import { DriveFS } from '../src/drive-fs.ts'

import { createInterface } from 'readline/promises'
import { TLCreds } from '../src/utils/config.ts'

import { exit, stdin, stdout } from 'process'
import { blank } from '../src/utils/tools.ts'
import { echo } from '../src/utils/ansi.ts'
import { inspect } from 'util'

import type { Returns } from '../src/types'

const bot   = new DriveBot(TLCreds)
const store = new DriveStore(bot)
const fs    = new DriveFS(await store.whenReady)

let rl: Returns<typeof createInterface> | undefined

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
	process.on(sig, () => (rl?.close(), exit(0)))
}

async function cli() {
	rl = createInterface({ input: stdin, output: stdout })

	echo.inf('DriveFS Ready!')
	let cmd

	while (true) {
		cmd = (await rl.question('\n>> ')).trim()

		if (/^(?:\.?(?:exit|quit)|:?q)$/i.test(cmd)) break
		if (!cmd) continue

		try {
			const fn = (cmd: string) => eval(cmd)
			const result = await fn(cmd)

			typeof result === 'object'
				? echo(inspect(result, { depth: 7, colors: true }))
				: echo(result)

		} catch (err) {
			echo.err(err)
		}
	}

	rl.close()
	exit(0)
}


if (import.meta.main)
	await cli()
