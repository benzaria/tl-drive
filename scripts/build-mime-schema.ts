
import { exists, importJson } from '../src/utils/tools.ts'
import { writeFile } from 'fs/promises'

type Mime = {
	type: string
	subtype: string
	fullName: string
	extensions: string[]
	description: string
}

const url = 'https://staticdata.dev/v1/mime-types.min.json'
const res = await fetch(url)

if (!res.ok) throw new Error(`Fetch failed: ${res.status}`)

const mime = await res.json() as Mime[]
const _enum = mime.map($_ => $_.fullName)

const schema = 'json-schema/mime.schema.json'
let description = 'MIME type of the stored file'

if (await exists(schema))
	({ description } = await importJson(schema))

writeFile(schema,
	JSON.stringify({
		type: 'string',
		description,
		enum: _enum,
	}, null, 2),
)
