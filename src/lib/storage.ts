import type { Indent } from './print.ts'

export const STORAGE_KEY = 'jsonlab.data.v1'
const MAX_SAVED_CHARS = 1_500_000

export type SavedIndent = Exclude<Indent, 0>
export type Tab = 'editor' | 'validate' | 'compare' | 'tree'

export interface Saved {
  doc: string
  schema: string
  left: string
  right: string
  indent: SavedIndent
}

export const emptySaved = (): Saved => ({ doc: '', schema: '', left: '', right: '', indent: 2 })

export function load(storage: Storage): Saved {
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return emptySaved()
    const v: unknown = JSON.parse(raw)
    if (typeof v !== 'object' || v === null) return emptySaved()
    const o = v as Record<string, unknown>
    const text = (x: unknown) => (typeof x === 'string' ? x : '')
    return { doc: text(o.doc), schema: text(o.schema), left: text(o.left), right: text(o.right), indent: o.indent === 4 || o.indent === 'tab' ? o.indent : 2 }
  } catch {
    return emptySaved()
  }
}

/** False when the browser refused or the text is too big to keep. */
export function save(storage: Storage, data: Saved): boolean {
  if (data.doc.length + data.schema.length + data.left.length + data.right.length > MAX_SAVED_CHARS) return false
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
