
import type {
	FileApiFlavor,
	FileFlavor,
} from '@grammyjs/files'

import type {
	Context as _Context,
	Api as _Api,
} from 'grammy'

import type {
	AnyFunction,
	SyncFn,
} from '.'

// @ts-expect-error Type 'A' does not satisfy the constraint 'Api'
type MergeFileApi<A> = FileApiFlavor<A>
type Context = FileFlavor<_Context>
type Api = FileApiFlavor<_Api>
type ApiRaw = Api['raw']

type OptionalChatId<T> = Omit<T, 'chat_id'> & {
	readonly chat_id?: number | string
}

type ApiNoRawFn<T extends Api = Api> = {
	[K in keyof T as T[K] extends AnyFunction ? never : K]: T[K]
}

type ApiRawArgs<
	F extends keyof ApiRaw,
	K extends keyof A = never,
	A = ApiRaw[F] extends SyncFn<[infer A], any> ? A : never,
> = Omit<OptionalChatId<A>, K>

type DriveBotFn<A, R, T> =
	{} extends A
		? SyncFn<[args?: A, signal?: AbortSignal], R, T>
		: SyncFn<[args: A, signal?: AbortSignal], R, T>

type DriveBotInt<T extends Api = Api, V = T['raw']> = {
	[K in keyof V]: V[K] extends SyncFn<
		[infer A], infer R, infer T
	>
		? 'chat_id' extends keyof A
			? DriveBotFn<OptionalChatId<A>, R, T>
			: DriveBotFn<A, R, T>
		: V[K]
}


export type {
	Api,
	ApiRaw,
	Context,
	ApiNoRawFn,
	ApiRawArgs,
	DriveBotFn,
	DriveBotInt,
	MergeFileApi,
}
