import { Component, lazy, Suspense, type ReactNode } from 'react'
import { useI18n } from '../lib/i18n.ts'
import { buttonClass } from './Modal.tsx'
import type { JsonEditorProps } from './JsonEditor.tsx'

const Editor = lazy(() => import('./JsonEditor.tsx'))

function Fallback({ className }: { className?: string }) {
  const { m } = useI18n()
  return (
    <output className={`grid place-items-center text-sm text-muted ${className ?? ''}`}>{m.editorLoading}</output>
  )
}

class Boundary extends Component<{ children: ReactNode; className?: string; failed: string; retry: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className={`grid place-content-center justify-items-center gap-3 p-4 text-center text-sm ${this.props.className ?? ''}`}>
        <p>{this.props.failed}</p>
        <button type="button" className={buttonClass} onClick={() => this.setState({ failed: false })}>{this.props.retry}</button>
      </div>
    )
  }
}

export function LazyJsonEditor(props: JsonEditorProps) {
  const { m } = useI18n()
  return (
    <Boundary className={props.className} failed={m.editorFailed} retry={m.retry}>
      <Suspense fallback={<Fallback className={props.className} />}>
        <Editor {...props} />
      </Suspense>
    </Boundary>
  )
}
