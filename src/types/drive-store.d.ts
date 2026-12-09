
import type { InputFile, Message } from 'grammy/types'
import type { AnyFunction, Params, Prettify } from '.'

type Msg = Message.DocumentMessage

type Path = string & {}
type URLLike = { url: any, ok: never }

type FileData = Exclude<
	Params<typeof InputFile>[0],
	AnyFunction | string | URL | URLLike
>

type FilePath = Path | URL // | Link
type FileTypes = InputFile | FilePath | FileData
type FileObj = {
	file: FileTypes
	name?: string
}

/** @todo Add Link support */
type DocUpload =
	| FileTypes
	| FileObj

type DocDownload = Prettify<
	Msg['document']
>


export {
	DocDownload,
	DocUpload,
	FilePath,
	FileData,
	FileObj,
	Msg,
}
