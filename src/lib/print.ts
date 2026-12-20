import type { Entry, JsonNode, Path } from './parser.ts'

export type Indent = 0 | 2 | 4 | 'tab'

/** Prints the tree. Numbers keep their original text; duplicate keys are kept; 0 means minified. */
export function print(node: JsonNode, indent: Indent): string {
  const unit = indent === 'tab' ? '\t' : ' '.repeat(indent)
  const pretty = indent !== 0
  const pad = (level: number) => unit.repeat(level)
  function out(n: JsonNode, level: number): string {
    switch (n.kind) {
      case 'string':
        return JSON.stringify(n.value)
      case 'number':
        return n.raw
      case 'boolean':
        return n.value ? 'true' : 'false'
      case 'null':
        return 'null'
      case 'array':
        if (n.items.length === 0) return '[]'
        return pretty
          ? `[\n${n.items.map((item) => pad(level + 1) + out(item, level + 1)).join(',\n')}\n${pad(level)}]`
          : `[${n.items.map((item) => out(item, level)).join(',')}]`
      case 'object':
        if (n.entries.length === 0) return '{}'
        return pretty
          ? `{\n${n.entries.map((e) => `${pad(level + 1)}${JSON.stringify(e.key)}: ${out(e.value, level + 1)}`).join(',\n')}\n${pad(level)}}`
          : `{${n.entries.map((e) => `${JSON.stringify(e.key)}:${out(e.value, level)}`).join(',')}}`
    }
  }
  return out(node, 0)
}

const byKey = (a: Entry, b: Entry) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)

/** Object keys in code-point order. Stable, so duplicate keys keep their relative order. */
export function sortKeys(node: JsonNode, deep = true): JsonNode {
  if (node.kind === 'array') return deep ? { ...node, items: node.items.map((i) => sortKeys(i, deep)) } : node
  if (node.kind !== 'object') return node
  const entries = [...node.entries].sort(byKey).map((e) => (deep ? { ...e, value: sortKeys(e.value, deep) } : e))
  return { ...node, entries }
}

const IDENT = /^[A-Za-z_$][\w$]*$/

/** `$.users[0]["first name"]` */
export function pathToString(path: Path): string {
  return path.reduce<string>((acc, part) => (typeof part === 'number' ? `${acc}[${part}]` : IDENT.test(part) ? `${acc}.${part}` : `${acc}[${JSON.stringify(part)}]`), '$')
}

export function countNodes(node: JsonNode): number {
  if (node.kind === 'array') return 1 + node.items.reduce((sum, i) => sum + countNodes(i), 0)
  if (node.kind === 'object') return 1 + node.entries.reduce((sum, e) => sum + countNodes(e.value), 0)
  return 1
}

/** A one-line, language-neutral description that never prints a whole subtree: {…} and […] for non-empty containers. */
export function preview(node: JsonNode, max = 60): string {
  let text: string
  switch (node.kind) {
    case 'object':
      text = node.entries.length === 0 ? '{}' : '{…}'
      break
    case 'array':
      text = node.items.length === 0 ? '[]' : '[…]'
      break
    case 'string':
      text = JSON.stringify(node.value)
      break
    default:
      text = print(node, 0)
  }
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}
