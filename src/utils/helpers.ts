import timers from 'node:timers'

import { defineProperties, v } from './tools.ts'

import type {
	AsyncFn,
	Returns,
	SyncFn,
} from '../types'


type TimerId = Returns<typeof setTimeout>
type TimerObj = { timer: TimerId, clear: SyncFn }

function makeTimer<P extends any[]>(
	method: 'Timeout' | 'Interval',
	callback: SyncFn<P, void, TimerObj>,
	delay?: number,
	args: P = [] as unknown as P,
): TimerObj {

	const clear = () => timers[`clear${method}`](timer)
	const timer = timers[`set${method}`](
		function (..._args: P) {
			callback.apply(
				{ timer, clear },
				_args,
			)
		},
		delay,
		...args,
	) as unknown as TimerId

	return { timer, clear }
}

function delay(timeout: number): Promise<TimerObj>
function delay(
	callback: SyncFn<any[], void, TimerObj>,
	timeout?: number, args?: any[],
): TimerObj
function delay<P extends any[]>(
	timeout_callback: number | SyncFn<P, void, TimerObj>,
	timeout?: number,
	args?: P,
) {
	return (
		typeof timeout_callback === 'function'
			? makeTimer('Timeout', timeout_callback, timeout, args)
			: new Promise(res => delay(res, timeout_callback, args))
	)
}

function lazy<P extends any[], R, T = unknown>(factory: AsyncFn<P, R, T>) {
	let L: Promise<R> | null = null, pending = false, _args: P = [] as any

	const lazed: AsyncFn<P, R, T> = function (this: T, ...args) {
		_args = args

		if (!L) {
			pending = true

			L = factory.apply(this, args)
				.finally(() => pending = false)
				.catch(err => { L = null; throw err })
		}

		return L
	}

	return defineProperties(lazed,
		{
			done: { get(this: T) { return L || lazed.apply(this) } },
			pending: { get() { return pending } },
			clear: { value() { L = null } },
			reload: { value:
				function (this: T, ...args: P) {
					(lazed as any).clear()
					return lazed.apply(this, args.length ? args : _args)
				} as AsyncFn<P, R, T>,
			},
		},
	)
}

function queue<P extends any[], R, T = unknown>(factory: AsyncFn<P, R, T>) {
	let Q: Promise<unknown> = Promise.resolve(), count = 0

	const queued: AsyncFn<P, R, T> = function (this: T, ...args) {
		count++

		const R = Q.then(() => factory.apply(this, args)) // factory returns Promise<R>
		Q = R
			.finally(() => { count > 0 && count-- }) // reducing the pending count
			.catch(v()) // keep queue alive if factory throws

		return R // promise resolves with factory's value
	}

	return defineProperties(queued,
		{
			idle: { value: () => Q.then(v()) },
			count: { get: () => count },
			pending: { get: () =>  !!count },
			clear: { value() { Q = Promise.resolve(), count = 0 } },
		},
	)
}

class Obj<K extends PropertyKey = any, V = any> {
	private record: Record<K, V>

	constructor(record?: Record<K, V>) {
		this.record = record ?? {} as any
	}

	keys() {
		return Object.keys(this.record)
	}

	get(key: K) {
		return this.record[key]
	}

	set(key: K, val: V) {
		return this.record[key] = val
	}

	has(key: K) {
		return key in this.record
	}

	delete(key: K) {
		return delete this.record[key]
	}
}

export {
	delay,
	queue,
	lazy,
	Obj,
}
