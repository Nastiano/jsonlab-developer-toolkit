import { ArrowLeftRight, FlaskConical, FileInput, CircleAlert, CircleCheck } from 'lucide-react'
import { useMemo } from 'react'
import { useParsed } from '../hooks/useParsed.ts'
import { diff, summarize, type ChangeKind } from '../lib/diff.ts'
import { errorText, useI18n } from '../lib/i18n.ts'
import { pathToString } from '../lib/print.ts'
import { SAMPLE_LEFT, SAMPLE_RIGHT } from '../lib/samples.ts'
import type { Saved } from '../lib/storage.ts'
import { LazyJsonEditor } from './LazyJsonEditor.tsx'
import { buttonClass } from './Modal.tsx'

const MAX_SHOWN = 500
const TONE: Record<ChangeKind, string> = { added: 'text-ok', removed: 'text-bad', changed: 'text-warn' }
const MARK: Record<ChangeKind, string> = { added: '+', removed: '−', changed: '~' }

export function CompareTab({ docs, update }: { docs: Saved; update: (patch: Partial<Saved>) => void }) {
  const { m } = useI18n()
  const left = useParsed(docs.left)
  const right = useParsed(docs.right)
  const changes = useMemo(() => (left.ok && right.ok ? diff(left.node, right.node) : null), [left, right])
  const counts = changes ? summarize(changes) : null
  const anyEmpty = (!left.ok && left.error.code === 'empty') || (!right.ok && right.error.code === 'empty')

  const sideError = (label: string, side: typeof left) =>
    !side.ok && side.error.code !== 'empty' ? (
      <p className="flex flex-wrap items-center gap-2 text-sm text-bad" role="alert">
        <CircleAlert size={16} aria-hidden="true" />
        <span className="font-semibold">{label}</span>
        <span>{m.at(side.error.line, side.error.column)}: {errorText(m, side.error)}</span>
      </p>
    ) : null

  return (
    <div className="grid gap-4">
      <p className="max-w-[70ch] text-sm text-muted">{m.compare.intro} {m.compare.arrayNote}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass} onClick={() => update({ left: docs.doc })} disabled={docs.doc.trim() === ''}><FileInput size={16} aria-hidden="true" />{m.compare.useCurrent}</button>
        <button type="button" className={buttonClass} onClick={() => update({ left: docs.right, right: docs.left })}><ArrowLeftRight size={16} aria-hidden="true" />{m.compare.swap}</button>
        <button type="button" className={buttonClass} onClick={() => update({ left: SAMPLE_LEFT, right: SAMPLE_RIGHT })}><FlaskConical size={16} aria-hidden="true" />{m.compare.example}</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label={m.compare.left} className="grid min-w-0 content-start gap-2">
          <h3 className="text-sm font-semibold">{m.compare.left}</h3>
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            <LazyJsonEditor name="left.json" value={docs.left} onChange={(v) => update({ left: v })} label={m.compare.left} className="h-[280px] w-full" />
          </div>
          {sideError(m.compare.leftInvalid, left)}
        </section>
        <section aria-label={m.compare.right} className="grid min-w-0 content-start gap-2">
          <h3 className="text-sm font-semibold">{m.compare.right}</h3>
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            <LazyJsonEditor name="right.json" value={docs.right} onChange={(v) => update({ right: v })} label={m.compare.right} className="h-[280px] w-full" />
          </div>
          {sideError(m.compare.rightInvalid, right)}
        </section>
      </div>

      <section aria-labelledby="diff-title" className="grid gap-3 rounded-xl border border-line bg-surface p-4" data-testid="diff">
        <h3 id="diff-title" className="text-sm font-semibold">{m.compare.title}</h3>
        {anyEmpty && <p className="text-sm text-muted">{m.compare.empty}</p>}
        {changes && changes.length === 0 && (
          <p className="flex items-center gap-2 text-sm font-semibold text-ok" data-testid="diff-same"><CircleCheck size={16} aria-hidden="true" />{m.compare.same}</p>
        )}
        {changes && counts && changes.length > 0 && (
          <>
            <p className="text-sm font-semibold" data-testid="diff-summary">{m.compare.summary(counts.added, counts.removed, counts.changed)}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm" data-testid="changes">
                <thead className="text-xs text-muted">
                  <tr><th className="py-1.5 pr-3 font-semibold">{m.compare.columns.change}</th><th className="py-1.5 pr-3 font-semibold">{m.compare.columns.path}</th><th className="py-1.5 pr-3 font-semibold">{m.compare.columns.before}</th><th className="py-1.5 font-semibold">{m.compare.columns.after}</th></tr>
                </thead>
                <tbody>
                  {changes.slice(0, MAX_SHOWN).map((c, i) => (
                    <tr key={i} className="border-t border-line align-top">
                      <td className={`py-2 pr-3 font-semibold whitespace-nowrap ${TONE[c.kind]}`}><span aria-hidden="true" className="mono mr-1.5">{MARK[c.kind]}</span>{m.compare.kind[c.kind]}</td>
                      <td className="mono py-2 pr-3 break-all">{pathToString(c.path)}{c.typeChanged ? <span className="ml-2 font-sans text-xs text-muted">({m.compare.typeChanged})</span> : null}</td>
                      <td className="mono py-2 pr-3 break-all text-muted">{c.before ?? ''}</td>
                      <td className="mono py-2 break-all">{c.after ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {changes.length > MAX_SHOWN && <p className="text-sm text-muted">{m.compare.truncated(MAX_SHOWN)}</p>}
          </>
        )}
      </section>
    </div>
  )
}
