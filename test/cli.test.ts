/* eslint-disable @typescript-eslint/no-unused-vars */

import { DriveStore } from '../src/drive-store.ts'
import { DriveBot } from '../src/drive-bot.ts'
import { DriveFS } from '../src/drive-fs.ts'

import { createInterface } from 'readline/promises'
import { echo } from '../src/utils/ansi.ts'
import { stdin, stdout } from 'process'
import { inspect } from 'util'

const bot   = new DriveBot()
const store = await new DriveStore.init(bot)
const fs    = new DriveFS(store)


async function cli() {
	const rl = createInterface({ input: stdin, output: stdout })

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
}


if (import.meta.main)
	await cli()
