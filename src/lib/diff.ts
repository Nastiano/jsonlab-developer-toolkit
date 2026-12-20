import type { JsonNode, Path } from './parser.ts'
import { preview } from './print.ts'

export type ChangeKind = 'added' | 'removed' | 'changed'

export interface Change {
  path: Path
  kind: ChangeKind
  before?: string
  after?: string
  /** True when the two values have different JSON types. */
  typeChanged?: boolean
}

function sameNumber(a: string, b: string): boolean {
  if (/^-?\d+$/.test(a) && /^-?\d+$/.test(b)) return BigInt(a) === BigInt(b)
  return Number(a) === Number(b)
}

/** Last occurrence wins, like JSON.parse; the first position of each key is kept for ordering. */
function members(node: Extract<JsonNode, { kind: 'object' }>): Map<string, JsonNode> {
  const map = new Map<string, JsonNode>()
  for (const e of node.entries) map.set(e.key, e.value)
  return map
}

/**
 * Structural differences by path. Key order and formatting never matter, and neither does
 * the way a number is written (1, 1.0 and 1e0 are equal). Arrays are compared by position.
 */
export function diff(a: JsonNode, b: JsonNode): Change[] {
  const changes: Change[] = []
  const walk = (x: JsonNode, y: JsonNode, path: Path) => {
    if (x.kind !== y.kind) {
      changes.push({ path, kind: 'changed', before: preview(x), after: preview(y), typeChanged: true })
      return
    }
    if (x.kind === 'object' && y.kind === 'object') {
      const mx = members(x)
      const my = members(y)
      for (const [key, vx] of mx) {
        const vy = my.get(key)
        if (vy === undefined) changes.push({ path: [...path, key], kind: 'removed', before: preview(vx) })
        else walk(vx, vy, [...path, key])
      }
      for (const [key, vy] of my) if (!mx.has(key)) changes.push({ path: [...path, key], kind: 'added', after: preview(vy) })
      return
    }
    if (x.kind === 'array' && y.kind === 'array') {
      const common = Math.min(x.items.length, y.items.length)
      for (let i = 0; i < common; i++) walk(x.items[i], y.items[i], [...path, i])
      for (let i = common; i < x.items.length; i++) changes.push({ path: [...path, i], kind: 'removed', before: preview(x.items[i]) })
      for (let i = common; i < y.items.length; i++) changes.push({ path: [...path, i], kind: 'added', after: preview(y.items[i]) })
      return
    }
    const equal =
      x.kind === 'number' && y.kind === 'number' ? sameNumber(x.raw, y.raw) : x.kind === 'string' && y.kind === 'string' ? x.value === y.value : x.kind === 'boolean' && y.kind === 'boolean' ? x.value === y.value : true
    if (!equal) changes.push({ path, kind: 'changed', before: preview(x), after: preview(y) })
  }
  walk(a, b, [])
  return changes
}

export function summarize(changes: Change[]): Record<ChangeKind, number> {
  const counts: Record<ChangeKind, number> = { added: 0, removed: 0, changed: 0 }
  for (const c of changes) counts[c.kind] += 1
  return counts
}
