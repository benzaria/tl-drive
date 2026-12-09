
import { mkdir, writeFile } from 'fs/promises'
import { createWriteStream, unlink } from 'fs'
import { InputFile } from 'grammy'
import * as https from 'https'
import { join } from 'path'

import {
	_class,
	assign,
	blank,
	defineProperties,
	del,
	ifNotBot,
	importJson,
	isFolder,
	set,
	v,
	values,
} from './utils/tools.ts'

import { TLCreds } from './utils/config.ts'
import { DriveBot } from './drive-bot.ts'
import { lazy, queue } from './utils/helpers.ts'
import { echo } from './utils/ansi.ts'

import type {
	AbortablePromise,
	AsyncFn,
	DriveTree,
	DocUpload,
	FileNode,
	Msg,
	TrashEntry,
	TrashNode,
} from './types'


class DriveStore {
	private readonly bot: DriveBot
	readonly tree: DriveTree = {} as any
	readonly commit = queue(this.saveTree.bind(this))

	#inited = false
	get init() { return this.isReady ? this.lazyInit.reload : this.lazyInit }
	get isReady() { return this.#inited && !this.lazyInit.pending }
	get whenReady() { return this.lazyInit.done }

	async [Symbol.dispose]() { await this.commit() }
	async [Symbol.asyncDispose]() { await this.commit() }

	static readonly init: {
		new (bot?: DriveBot): Promise<DriveStore>
		new (creds?: TLCreds): Promise<DriveStore>
	} = _class($_ => new DriveStore($_).whenReady)

	private readonly lazyInit = lazy(
		async () => {
			this.#inited = true
			if (this.isReady) return this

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

			DEV: echo.isp({ loadTree: this.tree })
			return this
		},
	)

	constructor(bot?: DriveBot, lazyInit?: boolean)
	constructor(creds?: TLCreds, lazyInit?: boolean)
	constructor(credsORbot?: DriveBot | TLCreds, lazyInit = true) {
		this.bot = ifNotBot(credsORbot, DriveBot)
		lazyInit && this.lazyInit() //? Async Init

		const preInitProps = new Set(
			[ //! Non class related access
				...['undefined', 'null', 'then'],
				...['whenReady', 'isReady', 'init'],
			] as (keyof DriveStore)[],
		)

		return new Proxy(this,
			{
				get: (_this, p: keyof DriveStore) => {
					if (_this.isReady || preInitProps.has(p)) return _this[p]

					const sp = typeof p !== 'symbol' ? `.${p}` : `[Symbol.${p.toString().match(/^Symbol\((?:Symbol\.)?(\w+)\)$/i)![1]}]`
					throw new Error(`${DriveStore.name} cannot be used before it's initialization`, {
						cause: `attempt to access ${DriveStore.name}${sp} before awaiting 'whenReady' nor 'init()'`,
					})
				},
			},
		)
	}

	#pinned: FileNode | null = null
	async loadTree(): Promise<DriveTree | null> {
		if (TEST) return await importJson('test/tree.json')

		const { pinned_message: pinned } = await this.bot.getChat()

		if (!pinned || !pinned.document) return null
		this.#pinned = { meta: { msg_id: pinned.message_id }} as FileNode

		const file = await this.bot.getFile(pinned.document)
		const res = await fetch(file.getUrl())

		return await res.json() as any
	}

	async saveTree() {
		DEV: echo.isp({ saveTree: this.tree })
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

		if (this.#pinned !== null)
			return await this.update(this.#pinned, tree)
				.then(v(true), v(false))

		const msg = await this.upload(tree)
		if (!msg) return false

		this.#pinned = { meta: { msg_id: msg.message_id }} as FileNode
		return await this.bot.pinChatMessage(msg)
	}

	//-------------------------------------------------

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

	private normalizeDoc(document: DocUpload, filename?: string): InputFile {
		document
			= document instanceof InputFile ? assign(document, filename && { filename })
			: typeof document === 'string' ? new InputFile(document, filename)
			: 'file' in document ? this.normalizeDoc(document.file , document.name)
			: new InputFile(document, filename)

		return document
	}

	update(
		{ meta: { msg_id }}: FileNode,
		document: DocUpload,
		controller?: AbortController,
	) {
		DEV: echo('update', msg_id)

		document = this.normalizeDoc(document)

		const fn = this.withController(this.bot.editMessageMedia, controller)
		return fn({
			message_id: msg_id,
			media: { type: 'document', media: document },
		}) as AbortablePromise<Msg>
	}

	upload(
		document: DocUpload,
		controller?: AbortController,
	) {
		DEV: echo('upload', document)

		while (this.tree.freed.length) {
			const msg_id = this.tree.freed[0]

			if (msg_id) return this.withController(
				() => this.update({ meta: { msg_id }} as FileNode, document, controller)
					.then($ => (this.tree.freed.shift(), $)),
				controller,
			)()
		}

		document = this.normalizeDoc(document)

		const fn = this.withController(this.bot.sendDocument, controller)
		return fn({ document })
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
		controller?: AbortController,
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
			controller,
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
