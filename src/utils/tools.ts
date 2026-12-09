
import { join, relative } from 'path'
import { access } from 'fs/promises'
import { Bot, InputFile } from 'grammy'
import { promisify } from 'util'
import { unzip } from 'fflate'
import { cwd } from 'process'

import type {
	AnyFunction,
	AnyRecord,
	Callable,
	Constructor,
	Constructors,
	DriveNode,
	Falsy,
	FileMeta,
	FileNode,
	FolderChildren,
	FolderNode,
	If,
	IsUndefined,
	Msg,
	Not,
	Prettify,
	Rest,
	Returns,
	SyncFn,
	TrashEntry,
	TrashFolderNode,
	TrashNode,
} from '../types'


type RelativeTo = {
	(...paths: string[]): string
	bind: SyncFn<[_this: ImportMeta]>
	cwd: string
}

const relativeTo: RelativeTo = (...paths: string[]) =>
	join(relativeTo.cwd, ...paths).replaceAll('\\', '/')

relativeTo.cwd = ''
relativeTo.bind = function (_this: ImportMeta) {
	relativeTo.cwd = relative(_this.dirname, cwd())
}

relativeTo.bind(import.meta)

const exists = (path: string) =>
	access(path).then(v(true), v(false))

const importJson = async <const T extends string>(path: T) => (
	await import(relativeTo(path) + `?t=${Date.now()}`, { with: { type: 'json' }})
).default

const punzip = promisify(unzip)

const ifNotBot = <P, R>(instanceORargs: P | R, _class: Constructor<[P], R>) =>
	instanceORargs instanceof Bot ? instanceORargs as R : new _class(instanceORargs as P)

function throwIfNotNew(target: unknown, _class: Callable): asserts target {
	if (!target) throw new TypeError(
		`Class constructor${_class.name ? ` ${_class.name}` : 's'} cannot be invoked without 'new'`,
	)
}

function _class<P extends any[], R, T = unknown>(factory: SyncFn<P, R, T>) {
	function constructor(this: T, ...args: P) {
		throwIfNotNew(new.target, constructor)
		return factory.apply(this, args)
	}

	return defineProperties(constructor, {
		name: { value: factory.name },
	}) as Constructors<P, R>
}

export {
	throwIfNotNew,
	importJson,
	relativeTo,
	ifNotBot,
	_class,
	punzip,
	exists,
}

/**
	void function

	```ts
	v(() => value) //=> value
	v(value) //=> (() => value)
	v() //=> (() => void)
	```

	@returns the return value of the passed function as argument
	@returns a function with the passed argument as its return value
	@returns a function with void as its return value if noting is passed
*/
export function v<const T = undefined>(val_fn?: T) {
	return (
		typeof val_fn === 'function'
			? val_fn()
			: () => val_fn
	) as (
		IsUndefined<T> extends false
			? [T] extends [AnyFunction]
				? Returns<T>
				: SyncFn<[], T>
			: SyncFn<[], void>
	)
}

//? <Object>
type PropertyDescriptorObj =
	PropertyDescriptor & {
		hidden?: boolean
	}

type PropertyDescriptorMap = Record<
	PropertyKey,
	PropertyDescriptorObj
>

type PropertyDescriptorGet<T extends PropertyDescriptorObj> =(
	| 'get' extends keyof T ? Returns<T['get']>
	: T['value']
)

type PropertyDescriptorSet<T extends PropertyDescriptorObj, U> = (
	| T['hidden'] extends true ? never
	: 'set' extends keyof T ? U
	: Not<U>
)

type DefineProperties<O,
	P extends PropertyDescriptorMap,
> = Prettify<O &
	(
		{[K in keyof P as If<PropertyDescriptorSet<P[K], true>, K>]: PropertyDescriptorGet<P[K]> } &
		{readonly [K in keyof P as If<PropertyDescriptorSet<P[K], false>, K>]: PropertyDescriptorGet<P[K]> }
	) extends infer T & {} ? T : never
>

const defineProperties = Object.defineProperties as <T, P extends PropertyDescriptorMap & ThisType<T>>(o: T, p: P) => DefineProperties<T, P>
const assign = Object.assign as <T extends {}, U extends Partial<T> & AnyRecord & ThisType<T>>(target: T, source: U | null | undefined | Falsy) => T & U

const fromEntries = Object.fromEntries as <K extends PropertyKey, V>(entries: [K, V][]) => Record<K, V>
const entries = Object.entries as <K extends PropertyKey, V>(o: Record<K, V> | ArrayLike<V>) => [K, V][]
const values = Object.values as <V>(o: Record<PropertyKey, V> | ArrayLike<V>) => V[]
const keys = Object.keys as <K extends PropertyKey>(o: Record<K, any>) => K[]

export {
	defineProperties,
	fromEntries,
	entries,
	assign,
	values,
	keys,
}

//? </Object>

//? <Node>
type PNode = FolderNode | TrashFolderNode
type CNode<P> = (
	P extends TrashFolderNode
		? TrashNode | TrashEntry
		: DriveNode
)

function has(parent: PNode, childName: string) {
	return Reflect.has(parent.children, childName)
}

function get<
	P extends PNode,
	R extends CNode<P>,
>(parent: P, childName: string): R | undefined {
	return Reflect.get(parent.children, childName) as any
}

function set<
	P extends PNode,
	C extends CNode<P>,
>(parent: P, ...children: Rest<C>) {
	for (const child of children) {

		//* TrashNode
		if (Array.isArray(child)) {
			if (!child.length) continue
			const name = child[0].name

			const records = (get(parent, name) ?? []) as TrashNode
			records.push(...child)

			Reflect.set(parent.children, name, records)
			continue
		}

		//* TrashEntry
		if ('node' in child) {
			const records = (get(parent, child.name) ?? []) as TrashNode
			records.push(child)

			Reflect.set(parent.children, child.name, records)
			continue
		}

		//* DriveNode
		if ('kind' in child) {
			Reflect.set(parent.children, child.name, child)
			continue
		}

		return false
	}

	return true
}

function del<
	P extends PNode,
	C extends CNode<P>,
>(parent: P, ...children: Rest<C>) {
	for (const child of children) {

		//* TrashNode
		if (Array.isArray(child)) {
			if (!child.length) continue
			const name = child[0].name

			if (!child.every($_ => $_.name === name)) {
				del(parent, ...child as Rest<C>)
				continue
			}

			Reflect.deleteProperty(parent.children, name)
			continue
		}

		//* TrashEntry
		if ('node' in child) {
			const records = get(parent, child.name) as TrashNode | undefined
			if (!records) continue

			const idx = records.findIndex(
				$_ => $_.path === child.path || $_.stamp === child.stamp,
			)

			if (idx !== -1)
				records.splice(idx, 1),
				records.length || Reflect.deleteProperty(parent.children, child.name)

			continue
		}

		//* DriveNode
		if ('kind' in child) {
			Reflect.deleteProperty(parent.children, child.name)
			continue
		}

		return false
	}

	return true
}

const isFolder = (node: DriveNode) => node.kind === 'folder'

function newFolder(name: string, children: FolderChildren = {}): FolderNode {
	return {
		kind: 'folder',
		name: name,
		children,
	}
}

function newFile(message: Msg): FileNode
function newFile(name: string, meta: FileMeta): FileNode
function newFile(nameORmsg: string | Msg, meta?: FileMeta): FileNode {

	if (typeof nameORmsg === 'string') {
		if (meta) return {
			name: nameORmsg,
			kind: 'file',
			meta,
		} as const

		throw new Error('file meta is undefined')
	}

	const {
		message_id: msg_id,
		document: {
			file_id,
			file_unique_id,
			file_name: name,
			file_size: size,
			mime_type: type,
		},
	} = nameORmsg

	return {
		kind: 'file',
		name: name ?? file_unique_id,
		meta: {
			file_id,
			msg_id,
			size,
			type,
		},
	}
}

const blank = new InputFile(Buffer.alloc(1))

export {
	newFolder,
	isFolder,
	newFile,
	blank,
	has,
	get,
	set,
	del,
}

//? </Node>
