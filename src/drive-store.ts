
import { mkdir, writeFile } from 'fs/promises'
import { createWriteStream, unlink } from 'fs'
import { Bot, InputFile } from 'grammy'
import * as https from 'https'
import { join } from 'path'

import {
	assign,
	defineProperties,
	del,
	importJson,
	isFolder,
	set,
	v,
	values,
} from './utils/tools.ts'

import { TLCreds } from './utils/config.ts'
import { DriveBot } from './drive-bot.ts'
import { echo } from './utils/ansi.ts'

import type {
	AbortablePromise,
	ApiRawArgs,
	AsyncFn,
	DriveTree,
	DocUpload,
	FileNode,
	Msg,
	TrashEntry,
	TrashNode,
} from './types'


const blank = new InputFile(Buffer.alloc(0))

class DriveStore {
	constructor(bot?: DriveBot)
	constructor(creds?: TLCreds)
	constructor(credsORbot?: DriveBot | TLCreds) {
		credsORbot = credsORbot instanceof Bot
			? credsORbot
			: new DriveBot(credsORbot)

		this.bot = credsORbot
	}

	private readonly bot: DriveBot
	readonly tree: DriveTree = null as any

	private ready = false
	get isReady() { return this.ready }

	static init: {
		new (bot?: DriveBot): Promise<DriveStore>
		new (creds?: TLCreds): Promise<DriveStore>
	} =
		function (credsOrbot?: DriveBot | TLCreds) {
			if (!new.target)
				throw new TypeError('Class constructor DriveStore cannot be invoked without \'new\'')

			return new DriveStore(credsOrbot as any).init()
		} as any

	public async init() {
		if (this.ready) return this

		const resolve = () => (this.ready = true, this)
		const tree = await this.loadTree()

		assign(this.tree, {
			root: {
				name: '/',
				kind: 'folder',
				children: {},
				...tree?.root,
			},
			trash: {
				name: '#',
				kind: 'folder',
				children: {},
				...tree?.trash,
			},
			freed: [...tree?.freed ?? []],
		})

		echo.isp(this.tree)
		return resolve()
	}

	private pinnedFile: FileNode | null = null
	async loadTree(): Promise<DriveTree | null> {
		if (TEST) return await importJson('test/tree.json')

		const { pinned_message: pinned } = await this.bot.getChat()

		if (!pinned || !pinned.document) return null
		this.pinnedFile = { meta: { msg_id: pinned.message_id }} as FileNode

		const file = await this.bot.getFile(pinned.document)
		const res = await fetch(file.getUrl())

		return await res.json() as any
	}

	async saveTree() {
		const tree = {
			name: 'tree.json',
			file: Buffer.from(
				JSON.stringify(
					this.tree, null,
					PROD ? 0 : 2,
				),
			),
		}

		if (TEST) return await writeFile(`test/${tree.name}`, tree.file)
			.then(v(true), v(false))

		if (this.pinnedFile !== null)
			return await this.update(this.pinnedFile, tree)
				.then(v(true), v(false))

		const msg = await this.upload(tree)
		if (!msg) return false

		this.pinnedFile = { meta: { msg_id: msg.message_id }} as FileNode
		return await this.bot.pinChatMessage(msg)
	}

	private withController<P extends any[], R>(
		factory: AsyncFn<[...P, signal?: AbortSignal], R>,
		controller?: AbortController,
	) {
		return (...args: P): AbortablePromise<R> => {
			const { signal, abort } = controller ?? new AbortController()

			return defineProperties(
				factory(...args, signal),
				{
					abort: {
						enumerable: false,
						writable: false,
						value: abort,
					},
				},
			)
		}
	}

	private normalizeDoc(document: DocUpload) {
		document
			= document instanceof InputFile ? document
			: typeof document === 'string' ? new InputFile(document)
			: 'file' in document ? new InputFile(document.file, document.name)
			: new InputFile(document)

		return document
	}

	update(
		{ meta: { msg_id }}: FileNode,
		document: DocUpload,
		options?: ApiRawArgs<'editMessageMedia', 'message_id' | 'inline_message_id' | 'media'>,
	) {
		DEV: echo('update', msg_id)

		document = this.normalizeDoc(document)

		const fn = this.withController(this.bot.editMessageMedia)
		return fn({
			...options,
			message_id: msg_id,
			media: { type: 'document', media: document },
		}) as AbortablePromise<Msg>
	}

	upload(
		document: DocUpload,
		options?: ApiRawArgs<'sendDocument', 'document'>,
	) {
		DEV: echo('upload', document)

		while (this.tree.freed.length) {
			const msg_id = this.tree.freed.shift()
			if (msg_id) return this.update({ meta: { msg_id }} as FileNode, document)
		}

		document = this.normalizeDoc(document)

		const fn = this.withController(this.bot.sendDocument)
		return fn({ ...options, document })
	}

	private async createTempFile(name: string) {
		const downloads = join(process.cwd(), 'downloads')
		await mkdir(downloads, { recursive: true })
		return join(downloads, name)
	}

	private downloadFile(url: string, dest: string, signal?: AbortSignal) {
		const file = createWriteStream(dest)

		return new Promise<void>((resolve, reject) => {
			const clean = (err: Error) => {
				file.destroy()
				unlink(dest, () => reject(err))
			}

			https.get(url, { signal }, res => {
				res.pipe(file)
				file.on('finish', () => (file.close(), resolve()))
				file.on('error', clean)
			}).on('error', clean)
		})
	}

	download(
		{ name, meta: { file_id }}: FileNode,
		download_path?: string,
	) {
		DEV: echo('downlaod', file_id)

		return this.withController(
			async (signal?: AbortSignal) => {
				const file = await this.bot.getFile({ file_id })
				const url = file.getUrl()

				download_path ??= await this.createTempFile(
					name ?? file.file_unique_id,
				)

				await this.downloadFile(url, download_path, signal)
				return download_path
			},
		)()
	}

	trash(
		trashNode: TrashEntry | TrashNode,
	) {
		DEV: echo('trash', trashNode)
		set(this.tree.trash, trashNode)
	}

	restore(
		trashNode: TrashEntry | TrashNode,
	) {
		DEV: echo('restore', trashNode)

	}

	/** //! Do not blanc files just add them to freed */
	private async deleteFile(trashEntry: TrashEntry) {
		DEV: echo('deleteFile', trashEntry)

		const node = trashEntry.node as FileNode
		del(this.tree.trash, trashEntry)

		if (TEST) return !!this.tree.freed.push(node.meta.msg_id)

		const msg = await this.update(node, blank)
			.catch(v({ message_id: node.meta.msg_id }))

		return !!this.tree.freed.push(msg.message_id)
	}

	/** @todo convert to `AbortablePromise` */
	delete(
		trashNode: TrashEntry | TrashNode,
	): Promise<boolean> {
		DEV: echo('delete', trashNode)
		trashNode = Array.isArray(trashNode) ? trashNode : [trashNode]

		const promises = trashNode.flatMap(
			trashEntry => {
				const node = trashEntry.node

				if (!isFolder(node))
					return this.deleteFile(trashEntry)

				return values(node.children).map(
					node => {
						if (!isFolder(node))
							return this.deleteFile(trashEntry)

						return this.delete({ node } as TrashEntry)
					},
				)
			},
		)

		return Promise.all(promises)
			.then(v(true), v(false))
	}

}

const PDriveStore = DriveStore.init

export {
	PDriveStore,
	DriveStore,
	InputFile,
}
