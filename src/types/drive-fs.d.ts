
import type {
	Dictionary,
	Msg,
} from '.'

type FileID = Msg['document']['file_id'] & {}
type MsgID = Msg['message_id'] & {}

type FileMeta = {
	file_id: FileID
	msg_id: MsgID
	type?: string
	size?: number
}

type FileNode = {
	kind: 'file'
	name: string
	meta: FileMeta
}

type FolderChildren<T = DriveNode> = Dictionary<T>

type FolderNode = {
	kind: 'folder'
	name: string
	children: FolderChildren
}

type TrashEntry<T extends DriveNode = DriveNode> = {
	name: string
	path: string
	stamp: number
	node: T
}

type TrashNode = TrashEntry[]

type TrashFolderNode = {
	kind: 'folder'
	name: '#'
	children: FolderChildren<TrashNode>
}

type RootFolderNode = {
	kind: 'folder'
	name: '/'
	children: FolderChildren
}

type DriveNode = FileNode | FolderNode

type DriveTree = {
	root: RootFolderNode
	trash: TrashFolderNode
	freed: MsgID[]
}

type Path = string | string[]

type IO_Options = {
	recursive?: boolean
	force?: boolean
}

type FSErrors =
	| 'EBUSY'
	| 'ENOENT'
	| 'EINVAL'
	| 'EEXIST'
	| 'EISDIR'
	| 'ENOTDIR'
	| 'ENOTEMPTY'


export type {
	TrashFolderNode,
	RootFolderNode,
	FolderChildren,
	FolderNode,
	IO_Options,
	TrashEntry,
	TrashNode,
	DriveNode,
	DriveTree,
	FileMeta,
	FileNode,
	FileID,
	FSErrors,
	Path,
}
