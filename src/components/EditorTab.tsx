import { ArrowDownAZ, Copy, Download, FileUp, FlaskConical, Minimize2, AlignLeft, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useParsed } from '../hooks/useParsed.ts'
import { copyText, download } from '../lib/browser.ts'
import { useI18n } from '../lib/i18n.ts'
import { MAX_INPUT_CHARS, parse } from '../lib/parser.ts'
import { print, sortKeys } from '../lib/print.ts'
import { SAMPLE_DOC } from '../lib/samples.ts'
import type { Saved, SavedIndent } from '../lib/storage.ts'
import { LazyJsonEditor } from './LazyJsonEditor.tsx'
import type { EditorApi } from './JsonEditor.tsx'
import { buttonClass, errorClass, primaryClass } from './Modal.tsx'
import { ParseStatus } from './ParseStatus.tsx'

export function EditorTab({ docs, update }: { docs: Saved; update: (patch: Partial<Saved>) => void }) {
  const { m } = useI18n()
  const parsed = useParsed(docs.doc)
  const api = useRef<EditorApi | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null)

  // Actions read the current text, not the deferred copy, so a click right after typing is never stale.
  function transform(kind: 'format' | 'minify' | 'sort') {
    const now = parse(docs.doc)
    if (!now.ok) return setMessage({ text: m.editor.fixFirst, bad: true })
    const tree = kind === 'sort' ? sortKeys(now.node) : now.node
    update({ doc: print(tree, kind === 'minify' ? 0 : docs.indent) })
    setMessage({ text: m.editor.done[kind], bad: false })
  }

  async function copy() {
    setMessage(((await copyText(docs.doc)) ? { text: m.editor.copied, bad: false } : { text: m.editor.copyFailed, bad: true }))
  }

  async function openFile(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_INPUT_CHARS) return setMessage({ text: m.editor.fileTooLarge, bad: true })
    try {
      update({ doc: await file.text() })
      setMessage(null)
    } catch {
      setMessage({ text: m.editor.fileFailed, bad: true })
    }
  }

  const empty = docs.doc.trim() === ''
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label={m.tabs.editor}>
        <button type="button" className={primaryClass} onClick={() => transform('format')} disabled={empty}><AlignLeft size={16} aria-hidden="true" />{m.editor.format}</button>
        <label className="inline-flex items-center gap-2 text-sm font-semibold">
          <span className="sr-only">{m.editor.indent}</span>
          <select className="min-h-10 rounded-lg border border-line bg-raised px-2 text-sm" value={String(docs.indent)} onChange={(e) => update({ indent: (e.target.value === 'tab' ? 'tab' : Number(e.target.value)) as SavedIndent })}>
            {(['2', '4', 'tab'] as const).map((key) => <option key={key} value={key}>{m.editor.indents[key]}</option>)}
          </select>
        </label>
        <button type="button" className={buttonClass} onClick={() => transform('minify')} disabled={empty}><Minimize2 size={16} aria-hidden="true" />{m.editor.minify}</button>
        <button type="button" className={buttonClass} onClick={() => transform('sort')} disabled={empty} title={m.editor.sortNote}><ArrowDownAZ size={16} aria-hidden="true" />{m.editor.sortKeys}</button>
        <button type="button" className={buttonClass} onClick={() => void copy()} disabled={empty}><Copy size={16} aria-hidden="true" />{m.editor.copy}</button>
        <button type="button" className={buttonClass} onClick={() => download('jsonlab.json', docs.doc)} disabled={empty}><Download size={16} aria-hidden="true" />{m.editor.download}</button>
        <button type="button" className={buttonClass} onClick={() => fileInput.current?.click()}><FileUp size={16} aria-hidden="true" />{m.editor.openFile}</button>
        <input ref={fileInput} type="file" accept=".json,application/json,text/plain" className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="file-input" onChange={(e) => { void openFile(e.target.files?.[0]); e.target.value = '' }} />
        <button type="button" className={buttonClass} onClick={() => update({ doc: SAMPLE_DOC })}><FlaskConical size={16} aria-hidden="true" />{m.editor.example}</button>
        <button type="button" className={buttonClass} onClick={() => { update({ doc: '' }); setMessage(null) }} disabled={empty}><Trash2 size={16} aria-hidden="true" />{m.editor.clear}</button>
        <output className={`text-sm ${message?.bad ? errorClass : 'text-muted'}`} aria-live="polite">{message?.text}</output>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <LazyJsonEditor name="main.json" value={docs.doc} onChange={(doc) => update({ doc })} label={m.editor.label} className="h-[52vh] min-h-[320px] w-full" onReady={(a) => (api.current = a)} />
      </div>
      <ParseStatus result={parsed} chars={docs.doc.length} onGoTo={(line, column) => api.current?.reveal(line, column)} quietEmpty />
    </div>
  )
}
