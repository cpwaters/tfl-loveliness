import { StringDecoder } from 'node:string_decoder'

// One CSV line to fields. Fast path for the common unquoted line; handles "quoted, fields"
// and "" escapes. GTFS and NaPTAN never put line breaks inside fields.
export const parseCsvLine = (line) => {
  if (!line.includes('"')) return line.split(',')
  const fields = []
  let field = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch !== '"') field += ch
      else if (line[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = false
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      fields.push(field)
      field = ''
    } else field += ch
  }
  fields.push(field)
  return fields
}

// Calls onRow(fields, columns) for every data row of a CSV stream. `columns` maps header
// names to field indexes, e.g. fields[columns.stop_id].
export const eachRow = async (stream, onRow) => {
  const decoder = new StringDecoder('utf8')
  let columns = null
  let rest = ''

  const handle = (line) => {
    if (line.endsWith('\r')) line = line.slice(0, -1)
    if (!line) return
    if (!columns) {
      columns = Object.fromEntries(parseCsvLine(line.replace(/^\uFEFF/, '')).map((name, i) => [name.trim(), i]))
      return
    }
    onRow(parseCsvLine(line), columns)
  }

  for await (const chunk of stream) {
    const text = rest + decoder.write(chunk)
    let start = 0
    let end
    while ((end = text.indexOf('\n', start)) !== -1) {
      handle(text.slice(start, end))
      start = end + 1
    }
    rest = text.slice(start)
  }
  handle(rest + decoder.end())
  return columns
}

// "25:10:00" -> seconds after the start of the service day (GTFS times can pass 24:00).
export const parseGtfsTime = (time) => {
  const [h, m, s] = time.split(':')
  return h * 3600 + m * 60 + (s ? +s : 0)
}
