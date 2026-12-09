
import { DriveStore } from './drive-store.ts'

import {
	blank,
	del,
	get,
	has,
	isFolder,
	keys,
	newFile,
	newFolder,
	set,
	values,
} from './utils/tools.ts'

import type {
	DocUpload,
	DriveNode,
	FSErrors,
	FileObj,
	FolderNode,
	Params,
	Path,
	SyncFn,
} from './types'

function error(error: FSErrors, path: Path): never {
	throw new Error(`${error.toUpperCase()}: ${
		typeof path === 'string' ? path : '/' + path.join('/')
	}`)
}

class DriveFS {
	private readonly store
	private readonly commit
	private cwds: string[] = []

	get root() { return this.store.tree.root }
	get trash() { return this.store.tree.trash }
	get cwd() { return this.folderAt(this.cwds) }

	/* getTree(folder?: FolderNode, depth = 2): DriveNode[] {
		folder ??= this.root

		if (!depth) return [folder]

		const val = values(folder.children).map(
			child => {
				if (isFolder(child))
					return this.getTree(child, depth--)

				return [child]
			},
		).flat()

		return val //=>
	} */

	constructor(store: DriveStore) {
		if (!store.isReady) store.tree //! trigger initialization error
		this.store = store
		this.commit = store.commit
	}

	/* ---------------------------------- helper ---------------------------------- */

	private split(path: Path) {
		if (Array.isArray(path)) return path

		const parts = path.startsWith('/') ? [] : [...this.cwds]

		for (const seg of path.split('/')) {
			if (!seg || seg === '.') continue
			if (seg === '..') parts.pop()
			else parts.push(seg)
		}

		return parts
	}

	private join(path: string[]) {
		return '/' + path.join('/')
	}

	private resolve(path: Path, {
		cwd = this.root,
		create = false,
	}: { cwd?: DriveNode, create?: false | DriveNode['kind'] } = {}) {
		for (const part of this.split(path)) {
			if (!isFolder(cwd)) return null
			if (!has(cwd, part)) {
				if (!create) return null

				const fn: SyncFn<Params<typeof newFile | typeof newFolder>, DriveNode> =
					(create === 'file' ? newFile : newFolder) as any

				set(cwd, fn(part))
			}

			cwd = get(cwd, part)!
		}

		return cwd
	}

	private nodeAt(path: Path, create: false | DriveNode['kind'] = false) {
		const node = this.resolve(path, { create })
		if (!node) error('ENOENT', path)
		return node
	}

	private fileAt(path: Path, create = false) {
		const node = this.nodeAt(path, create && 'file')
		if (isFolder(node)) error('EISDIR', path)
		return node
	}

	private folderAt(path: Path, create = false) {
		const node = this.nodeAt(path, create && 'folder')
		if (!isFolder(node)) error('ENOTDIR', path)
		return node
	}

	private kids(node: FolderNode) {
		return values(node.children)
	}

	private isInside(parent: string[], child: string[]) {
		return parent.length <= child.length
				&& parent.every((p, i) => p === child[i])
	}

	private clone(node: DriveNode, name?: string): DriveNode {
		const copy = structuredClone(node)
		if (name) copy.name = name
		return copy
	}

	/* ----------------------------------- read ----------------------------------- */

	pwd() { return this.join(this.cwds) }

	cd(path = '/') {
		const parts = this.split(path)
		this.folderAt(parts)
		this.cwds = parts

		return this.pwd()
	}

	stat(path: string) { return this.nodeAt(path) }

	list = this.ls
	ls(path = '.') {
		return keys(this.folderAt(path).children)
	}

	exists(path: string) {
		return this.resolve(path) !== null
	}

	/* ---------------------------------- mutate ---------------------------------- */

	makeDir = this.mkdir; makeFile = this.mkfile
	mkdir(path: string) { return this.folderAt(path, true) }
	mkfile(path: string) { return this.fileAt(path, true) }

	private destTarget(name: string, path: string):
	[name: string, node: FolderNode, path: string[]] {
		const parts = this.split(path)
		// if (!parts.length) error('EBUSY', 'cannot operate on `root`')

		let node = this.resolve(parts)
		if (node && isFolder(node))
			return [name, node, [...parts, name]]

		name = parts.at(-1)!
		node = this.folderAt(parts.slice(0, -1))
		return [name, node, parts]
	}

	copy = this.cp
	cp(src: string, dest: string, { recursive = false, force = false } = {}) {
		const srcParts = this.split(src)
		if (!srcParts.length) error('EBUSY', 'cannot copy `root`')

		const srcNode = this.nodeAt(srcParts)
		if (isFolder(srcNode) && !recursive)
			error('EISDIR', `${src} is a folder (use recursive)`)

		const [name, destNode, destParts] = this.destTarget(srcNode.name, dest)
		const destPath = this.join(destParts)

		if (this.join(srcParts) === destPath) return destPath

		//! check where no `isFolder` will fail
		if (isFolder(srcNode) && this.isInside(srcParts, destParts))
			error('EINVAL', 'cannot copy a folder into itself')

		if (has(destNode, name) && !force)
			error('EEXIST', `${dest} already exists (use force)`)

		set(destNode, this.clone(srcNode, name))
		return destPath
	}

	move = this.mv
	mv(src: string, dest: string, { force = false } = {}) {
		const srcParts = this.split(src)
		if (!srcParts.length) error('EBUSY', 'cannot move `root`')

		const srcNode = this.nodeAt(srcParts)
		const [name, destNode, destParts] = this.destTarget(srcNode.name, dest)
		const destPath = this.join(destParts)

		if (this.join(srcParts) === destPath) return destPath

		//! check where no `isFolder` will fail
		if (isFolder(srcNode) && this.isInside(srcParts, destParts))
			error('EINVAL', 'cannot move a folder into itself')

		if (has(destNode, name) && !force)
			error('EEXIST', `${dest} already exists (use force)`)

		const parent = this.folderAt(srcParts.slice(0, -1))
		del(parent, srcNode)
		set(destNode, this.clone(srcNode, name))

		// moved the folder we are standing in
		if (this.isInside(srcParts, this.cwds))
			this.cwds = [...destParts, ...this.cwds.slice(srcParts.length)]

		return destPath
	}

	remove = this.rm
	rm(path: string, { recursive = false, force = false } = {}) {
		const parts = this.split(path)
		if (!parts.length) error('EBUSY', 'cannot remove `root`')

		const node = this.resolve(parts)
		if (!node) {
			if (force) return false
			error('ENOENT', parts)
		}

		if (isFolder(node) && !recursive)
			error('EISDIR', `${path} is a folder (use recursive)`)

		const parentParts = parts.slice(0, -1)
		const parent = this.folderAt(parentParts)
		del(parent, node)

		// removed a folder we are standing in -> go to its parent
		if (this.isInside(parts, this.cwds))
			this.cwds = parentParts

		this.store[force ? 'delete' : 'trash']({
			node,
			name: node.name,
			stamp: Date.now(),
			path: this.join(parentParts),
		})

		return true
	}

	removeDir = this.rmdir
	rmdir(path: string) {
		const parts = this.split(path)
		const node = this.folderAt(parts)

		if (this.kids(node).length)
			error('ENOTEMPTY', `${path} is not empty`)

		return this.rm(path, { recursive: true })
	}

	/* -------------------------------------------------------------------- */

	async push(srcFile: string, destFolder: Path = '/') {
		const msg = await this.store.upload(srcFile)
		const folder = this.folderAt(destFolder, true)
		return set(folder, newFile(msg))
	}


	async touch(filePath: Path, fileData?: Exclude<DocUpload, FileObj>) {
		filePath = this.split(filePath)
		const msg = await this.store.upload({
			name: filePath.pop(),
			file: fileData ?? blank,
		})

		const folder = this.folderAt(filePath, true)
		return set(folder, newFile(msg))
	}

}

export {
	DriveFS,
}
