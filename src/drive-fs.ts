
import { DriveStore } from './drive-store.ts'

import {
	del,
	get,
	has,
	isFolder,
	keys,
	newFile,
	newFolder,
	set,
} from './utils/tools.ts'

import type {
	DriveNode,
	Errors,
	FolderNode,
	Path,
} from './types'


const error = (error: Errors, path: Path) =>
	new Error(`${error.toUpperCase()}: ${
		typeof path === 'string' ? path : '/' + path.join('/')
	}`)

class DriveFS {
	private readonly store: DriveStore
	private cwds: string[] = []

	get root() { return this.store.tree.root }
	get trash() { return this.store.tree.trash }
	get cwd() { return this.folderAt(this.cwds) }

	constructor(store: DriveStore) {
		this.store = store
	}

	private split(path: Path) {
		if (Array.isArray(path)) return path

		const parts = path.startsWith('/') ? []
			: [...this.cwds]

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

				const fn = create === 'file' ? newFile : newFolder
				set(cwd, ...fn(part) as [any, any])
			}

			cwd = get(cwd, part)!
		}

		return cwd
	}

	private nodeAt(path: Path, create: false | DriveNode['kind'] = false) {
		const node = this.resolve(path, { create })
		if (!node) throw error('ENOENT', path)
		return node
	}

	private fileAt(path: Path, create = false) {
		const node = this.nodeAt(path, create && 'file')
		if (isFolder(node)) throw error('EISDIR', path)
		return node
	}

	private folderAt(path: Path, create = false) {
		const node = this.nodeAt(path, create && 'folder')
		if (!isFolder(node)) throw error('ENOTDIR', path)
		return node
	}

	private kids(node: FolderNode) {
		return keys(node.children)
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

	ls(path = '.') {
		return this.kids(this.folderAt(path))
	}

	exists(path: string) {
		return this.resolve(path) !== null
	}

	/* ---------------------------------- mutate ---------------------------------- */

	mkdir(path: string) { return this.folderAt(path, true) }
	mkfile(path: string) { return this.fileAt(path, true) }
	commit() { return this.store.saveTree() }

	private destTarget(name: string, path: string):
	[name: string, node: FolderNode, path: string[]] {
		const parts = this.split(path)
		// if (!parts.length) throw error('EBUSY', 'cannot operate on `root`')

		let node = this.resolve(parts)
		if (node && isFolder(node))
			return [name, node, [...parts, name]]

		name = parts.at(-1)!
		node = this.folderAt(parts.slice(0, -1))
		return [name, node, parts]
	}

	cp(src: string, dest: string, { recursive = false, force = false } = {}) {
		const srcParts = this.split(src)
		if (!srcParts.length) throw error('EBUSY', 'cannot copy `root`')

		const srcNode = this.nodeAt(srcParts)
		if (isFolder(srcNode) && !recursive)
			throw error('EISDIR', `${src} is a folder (use recursive)`)

		const [name, destNode, destParts] = this.destTarget(srcNode.name, dest)
		const destPath = this.join(destParts)

		if (this.join(srcParts) === destPath) return destPath

		//! check where no `isFolder` will fail
		if (isFolder(srcNode) && this.isInside(srcParts, destParts))
			throw error('EINVAL', 'cannot copy a folder into itself')

		if (has(destNode, name) && !force)
			throw error('EEXIST', `${dest} already exists (use force)`)

		set(destNode, this.clone(srcNode, name))
		return destPath
	}

	mv(src: string, dest: string, { force = false } = {}) {
		const srcParts = this.split(src)
		if (!srcParts.length) throw error('EBUSY', 'cannot move `root`')

		const srcNode = this.nodeAt(srcParts)
		const [name, destNode, destParts] = this.destTarget(srcNode.name, dest)
		const destPath = this.join(destParts)

		if (this.join(srcParts) === destPath) return destPath

		//! check where no `isFolder` will fail
		if (isFolder(srcNode) && this.isInside(srcParts, destParts))
			throw error('EINVAL', 'cannot move a folder into itself')

		if (has(destNode, name) && !force)
			throw error('EEXIST', `${dest} already exists (use force)`)

		const parent = this.folderAt(srcParts.slice(0, -1))
		del(parent, srcNode)
		set(destNode, this.clone(srcNode, name))

		// moved the folder we are standing in
		if (this.isInside(srcParts, this.cwds))
			this.cwds = [...destParts, ...this.cwds.slice(srcParts.length)]

		return destPath
	}

	rm(path: string, { recursive = false, force = false } = {}) {
		const parts = this.split(path)
		if (!parts.length) throw error('EBUSY', 'cannot remove `root`')

		const node = this.resolve(parts)
		if (!node) {
			if (force) return false
			throw error('ENOENT', parts)
		}

		if (isFolder(node) && !recursive)
			throw error('EISDIR', `${path} is a folder (use recursive)`)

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

	rmdir(path: string) {
		const parts = this.split(path)
		const node = this.folderAt(parts)

		if (this.kids(node).length)
			throw error('ENOTEMPTY', `${path} is not empty`)

		return this.rm(path, { recursive: true })
	}

}

export {
	DriveFS,
}
