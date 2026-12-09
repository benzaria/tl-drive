
export type Prettify<T> = T extends AnyFunction ? T : {[K in keyof T]: T[K] }
export type ValueOf<T> = T extends readonly any[] ? T[number] : T[keyof T]

export type Returns<T> = (
	| T extends SyncFn<any[], infer R> ? R
	: T extends Constructor<any[], infer R> ? R
	: never
)

export type Params<T> = (
	| T extends SyncFn<infer P, any> ? P
	: T extends Constructor<infer P, any> ? P
	: never
)

export type AbortablePromise<T> = Promise<T> & {
	readonly abort: SyncFn<[reason?: any]>
}

export type Promisify<F extends AnyFunction> =
	F extends SyncFn<infer P, infer R, infer T>
		? AsyncFn<P, R, T>
		: never

export type Is<T, V> =
	IsAny<T> extends false
		? V extends T
			? [T] extends [V]
				? true
				: false
			: false
		: false

export type IsNever<T> = [T] extends [never] ? true : false
export type IsAny<T> = 0 extends (1 & T) ? true : false
export type IsUndefined<T> = Is<T, undefined>
export type IsUnknown<T> = Is<T, unknown>

export type Truthy<T> = Exclude<T, Falsy>
export type IsTruthy<T> = Not<IsNever<Truthy<T>>>
export type Falsy = 0 | 0n | '' | false | undefined | null

export type If<T, A, B = never> = IsTruthy<T> extends true ? A : B

export type And<A, B> = (
	| A extends false ? false
	: B extends false ? false
	: true
)

export type Or<A, B> = (
	| A extends true ? true
	: B extends true ? true
	: false
)

export type Not<T> = (
	| IsNever<T> extends true ? true
	: [T] extends [true] ? false
	: true
)

export type NotFunction<T> = T extends AnyFunction ? never : T

export type SyncFn<P extends any[] = [], R = void, T = unknown> =
	IsUnknown<T> extends true
		? (...args: P) => R
		: (this: T, ...args: P) => R

export type AsyncFn<P extends any[] = [], R = void, T = unknown> =
	SyncFn<P, Promise<R>, T>

type UnionToIntersection<U> =
	(U extends any ? (x: U) => void : never) extends (x: infer I) => void
		? I
		: never

export type Constructor<P extends any[] = [], R = any> = new (...args: P) => R

export type Constructors<P extends any[] = [], R = any> =
	UnionToIntersection< P extends any ? new (...args: P) => R : never>

export type IsOptionalKeyOf<T extends object, K extends keyof T> =
	K extends keyof T
		? T extends Record<K, T[K]>
			? false
			: true
		: false

export type OwnKeys<T extends {}> = (
	| T extends readonly unknown[] ? keyof T & `${number}`
	: T extends object ? keyof T & PropertyKey
	: never
)

export type Dictionary<
	T extends (
		IsNever<V> extends true
			? unknown
			: PropertyKey | (PropertyKey | undefined)[]
	) = never,
	V = never,
> = (
	| [T] extends [never] ? Record<string, unknown>
	: [V] extends [never] ? Record<string, T>
	: [T] extends [PropertyKey] ? Record<T, V>
	: [T] extends [(PropertyKey | undefined)[]] ? {
		[K in keyof T as (
			K extends `${number}` | number
				? NonNullable<T[K]>
				: never
		)]: IsOptionalKeyOf<T, K> extends true
			? V | undefined
			: V
	}
	: never
)

export type Tuple<T, N extends number, Acc extends T[] = []> = (
	| number extends N ? T[]
	: Acc['length'] extends N ? Acc
	: Tuple<T, N, [...Acc, T]>
)

export type Rest<T> = [T, ...T[]]

export type V<T> = T extends infer R & {} ? R : never

export type AnyFunction = SyncFn<any[], any>
export type AnyRecord = Record<keyof any, any>
export type AnyConstructor = Constructor<any[], any>
export type Callable = AnyFunction | AnyConstructor
