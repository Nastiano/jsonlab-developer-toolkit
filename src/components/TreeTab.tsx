import { ChevronDown, ChevronRight, Copy } from 'lucide-react'
import { createContext, useContext, useDeferredValue, useMemo, useState } from 'react'
import { useParsed } from '../hooks/useParsed.ts'
import { copyText } from '../lib/browser.ts'
import { useI18n } from '../lib/i18n.ts'
import type { JsonNode, Path } from '../lib/parser.ts'
import { countNodes, pathToString } from '../lib/print.ts'
import { ancestors, pathKey, search } from '../lib/search.ts'
import type { Saved } from '../lib/storage.ts'
import { buttonClass, fieldClass } from './Modal.tsx'
import { ParseStatus } from './ParseStatus.tsx'

const OPEN_ALL_LIMIT = 5000
const PAGE = 100

interface Ctx {
  expanded: Set<string>
  toggle: (key: string) => void
  matches: Set<string>
  copyPath: (path: Path) => void
}
const TreeContext = createContext<Ctx | null>(null)

const isContainer = (n: JsonNode) => n.kind === 'object' || n.kind === 'array'

function containerKeys(node: JsonNode, maxDepth: number): Set<string> {
  const keys = new Set<string>()
  const walk = (n: JsonNode, path: Path, depth: number) => {
    if (depth > maxDepth) return
    if (n.kind === 'object') {
      keys.add(pathKey(path))
      for (const e of n.entries) walk(e.value, [...path, e.key], depth + 1)
    } else if (n.kind === 'array') {
      keys.add(pathKey(path))
      n.items.forEach((item, i) => walk(item, [...path, i], depth + 1))
    }
  }
  walk(node, [], 0)
  return keys
}

function Scalar({ node }: { node: JsonNode }) {
  switch (node.kind) {
    case 'string': {
      const text = JSON.stringify(node.value)
      return <span className="mono break-all text-t-string" title={text.length > 120 ? text : undefined}>{text.length > 120 ? `${text.slice(0, 119)}…"` : text}</span>
    }
    case 'number':
      return <span className="mono text-t-number">{node.raw}</span>
    case 'boolean':
      return <span className="mono text-t-bool">{String(node.value)}</span>
    case 'null':
      return <span className="mono text-muted italic">null</span>
    default:
      return null
  }
}

function Row({ node, path, label }: { node: JsonNode; path: Path; label: string | number | null }) {
  const { m } = useI18n()
  const ctx = useContext(TreeContext)!
  const [shown, setShown] = useState(PAGE)
  const key = pathKey(path)
  const container = isContainer(node)
  const open = container && ctx.expanded.has(key)
  const name = label === null ? m.tree.root : String(label)
  const count = node.kind === 'object' ? node.entries.length : node.kind === 'array' ? node.items.length : 0
  const children: [string | number, JsonNode][] = node.kind === 'object' ? node.entries.map((e) => [e.key, e.value]) : node.kind === 'array' ? node.items.map((v, i) => [i, v]) : []

  return (
    <li>
      <div className={`group flex min-h-8 items-start gap-1 rounded-md px-1 py-0.5 ${ctx.matches.has(key) ? 'bg-raised outline outline-1 outline-accent' : ''}`} data-testid="row" data-path={pathToString(path)}>
        {container ? (
          <button type="button" className="grid size-7 shrink-0 place-items-center rounded hover:bg-raised" aria-expanded={open} aria-label={open ? m.tree.collapse(name) : m.tree.expand(name)} onClick={() => ctx.toggle(key)}>
            {open ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
          </button>
        ) : (
          <span className="size-7 shrink-0" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1 py-0.5 text-sm">
          <span className="mono font-medium break-all">{typeof label === 'number' ? label : label === null ? '' : JSON.stringify(label)}</span>
          {label !== null && <span className="text-muted">: </span>}
          {container ? <span className="text-sm text-muted">{node.kind === 'object' ? '{ } ' : '[ ] '}{node.kind === 'object' ? m.tree.object(count) : m.tree.array(count)}</span> : <Scalar node={node} />}
        </div>
        <button type="button" className="grid size-7 shrink-0 place-items-center rounded text-muted opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-raised focus:opacity-100 [@media(pointer:coarse)]:opacity-100" aria-label={m.tree.copyPath(pathToString(path))} onClick={() => ctx.copyPath(path)}>
          <Copy size={14} aria-hidden="true" />
        </button>
      </div>
      {open && children.length > 0 && (
        <ul className="ml-3 grid border-l border-line pl-2">
          {children.slice(0, shown).map(([k, v]) => (
            <Row key={k} node={v} path={[...path, k]} label={k} />
          ))}
          {children.length > shown && (
            <li>
              <button type="button" className={`${buttonClass} ml-8 min-h-8 text-xs`} onClick={() => setShown((n) => n + 200)}>{m.tree.showMore(Math.min(200, children.length - shown))}</button>
            </li>
          )}
        </ul>
      )}
    </li>
  )
}

export function TreeTab({ docs }: { docs: Saved }) {
  const { m } = useI18n()
  const parsed = useParsed(docs.doc)
  if (!parsed.ok) {
    return (
      <div className="grid gap-4">
        <p className="text-sm text-muted">{m.tree.empty}</p>
        <ParseStatus result={parsed} chars={docs.doc.length} quietEmpty />
      </div>
    )
  }
  return <Tree node={parsed.node} />
}

function Tree({ node }: { node: JsonNode }) {
  const { m } = useI18n()
  const total = useMemo(() => countNodes(node), [node])
  const big = total > OPEN_ALL_LIMIT
  const [expanded, setExpanded] = useState(() => containerKeys(node, big ? 0 : 1))
  const [query, setQuery] = useState('')
  const deferred = useDeferredValue(query)
  const [note, setNote] = useState('')

  const found = useMemo(() => search(node, deferred), [node, deferred])
  const matchKeys = useMemo(() => new Set(found.matches.map((x) => pathKey(x.path))), [found])
  const forced = useMemo(() => ancestors(found.matches), [found])
  const effective = useMemo(() => new Set([...expanded, ...forced]), [expanded, forced])

  const ctx: Ctx = {
    expanded: effective,
    matches: matchKeys,
    toggle: (key) => setExpanded((prev) => {
      const next = new Set(prev)
      if (effective.has(key)) next.delete(key)
      else next.add(key)
      return next
    }),
    copyPath: async (path) => setNote((await copyText(pathToString(path))) ? `${m.tree.copiedPath}: ${pathToString(path)}` : m.editor.copyFailed),
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="min-w-[14rem] flex-1">
          <span className="sr-only">{m.tree.search}</span>
          <input type="search" className={fieldClass} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={m.tree.search} autoComplete="off" spellCheck={false} />
        </label>
        <button type="button" className={buttonClass} onClick={() => setExpanded(containerKeys(node, big ? 2 : Infinity))}>{m.tree.expandAll}</button>
        <button type="button" className={buttonClass} onClick={() => setExpanded(containerKeys(node, 0))}>{m.tree.collapseAll}</button>
      </div>
      <p className="min-h-5 text-sm text-muted" aria-live="polite" data-testid="tree-note">
        {deferred.trim() !== '' ? (found.matches.length === 0 ? m.tree.noResults : found.truncated ? m.tree.resultsMore(found.matches.length) : m.tree.results(found.matches.length)) : note}
      </p>
      {big && <p className="text-sm text-muted">{m.tree.limited(total)}</p>}
      <div className="overflow-x-auto rounded-xl border border-line bg-surface p-3" data-testid="tree">
        <TreeContext.Provider value={ctx}>
          <ul className="grid" aria-label={m.tree.view}>
            <Row node={node} path={[]} label={null} />
          </ul>
        </TreeContext.Provider>
      </div>
    </div>
  )
}
