import type { JsonNode, Path } from './parser.ts'

export interface Match {
  path: Path
  in: 'key' | 'value'
}

export const pathKey = (path: Path): string => JSON.stringify(path)

/** Case-insensitive search over keys and scalar values, capped so a huge document cannot freeze the page. */
export function search(root: JsonNode, query: string, limit = 300): { matches: Match[]; truncated: boolean } {
  const q = query.trim().toLowerCase()
  const matches: Match[] = []
  if (q === '') return { matches, truncated: false }
  let truncated = false
  const add = (m: Match) => {
    if (matches.length >= limit) truncated = true
    else matches.push(m)
  }
  const walk = (node: JsonNode, path: Path) => {
    if (truncated) return
    switch (node.kind) {
      case 'object':
        for (const e of node.entries) {
          const next = [...path, e.key]
          if (e.key.toLowerCase().includes(q)) add({ path: next, in: 'key' })
          walk(e.value, next)
        }
        break
      case 'array':
        node.items.forEach((item, i) => walk(item, [...path, i]))
        break
      case 'string':
        if (node.value.toLowerCase().includes(q)) add({ path, in: 'value' })
        break
      case 'number':
        if (node.raw.toLowerCase().includes(q)) add({ path, in: 'value' })
        break
      case 'boolean':
        if (String(node.value).includes(q)) add({ path, in: 'value' })
        break
      case 'null':
        if ('null'.includes(q)) add({ path, in: 'value' })
        break
    }
  }
  walk(root, [])
  return { matches, truncated }
}

/** Every ancestor path of the matches, so the tree can open down to them. */
export function ancestors(matches: Match[]): Set<string> {
  const set = new Set<string>()
  for (const m of matches) for (let i = 0; i < m.path.length; i++) set.add(pathKey(m.path.slice(0, i)))
  return set
}
