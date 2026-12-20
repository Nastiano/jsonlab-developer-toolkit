import { useEffect, useRef } from 'react'
import type * as Monaco from 'monaco-editor'
import { useResolvedTheme } from '../hooks/useResolvedTheme.ts'
import { loadMonaco, setSchema, type MonacoApi } from '../lib/monaco.ts'

export interface Marker {
  line: number
  column: number
  severity: 'error' | 'warning'
  message: string
}

export interface EditorApi {
  reveal: (line: number, column: number) => void
}

export interface JsonEditorProps {
  /** Unique name of the editor's model, for example `main.json`. */
  name: string
  value: string
  onChange: (value: string) => void
  label: string
  readOnly?: boolean
  /** A JSON Schema object to check this text against, or null. */
  schema?: unknown | null
  onMarkers?: (markers: Marker[]) => void
  onReady?: (api: EditorApi) => void
  className?: string
}

const uriOf = (name: string) => `inmemory://jsonlab/${name}`

/** The Monaco editor. Loaded lazily (see LazyJsonEditor) because Monaco is large. */
export default function JsonEditor({ name, value, onChange, label, readOnly = false, schema = null, onMarkers, onReady, className }: JsonEditorProps) {
  const host = useRef<HTMLDivElement>(null)
  const monacoRef = useRef<MonacoApi | null>(null)
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null)
  const theme = useResolvedTheme()
  const latest = useRef({ value, onChange, onMarkers, onReady, theme, readOnly, label })
  useEffect(() => {
    latest.current = { value, onChange, onMarkers, onReady, theme, readOnly, label }
  })

  useEffect(() => {
    let disposed = false
    const cleanups: (() => void)[] = []
    void loadMonaco().then((monaco) => {
      if (disposed || !host.current) return
      monacoRef.current = monaco
      const uri = monaco.Uri.parse(uriOf(name))
      const model = monaco.editor.getModel(uri) ?? monaco.editor.createModel(latest.current.value, 'json', uri)
      if (model.getValue() !== latest.current.value) model.setValue(latest.current.value)
      const editor = monaco.editor.create(host.current, {
        model,
        readOnly: latest.current.readOnly,
        ariaLabel: latest.current.label,
        theme: latest.current.theme === 'dark' ? 'jsonlab-dark' : 'jsonlab-light',
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        automaticLayout: true,
        fontFamily: "'IBM Plex Mono', ui-monospace, Menlo, monospace",
        fontSize: 13,
        tabSize: 2,
        lineNumbersMinChars: 3,
        padding: { top: 8, bottom: 8 },
        renderLineHighlight: 'line',
        wordWrap: 'off',
        stickyScroll: { enabled: false },
        quickSuggestions: false,
        suggestOnTriggerCharacters: false,
        contextmenu: false,
      })
      editorRef.current = editor
      const change = model.onDidChangeContent(() => latest.current.onChange(model.getValue()))
      const markers = monaco.editor.onDidChangeMarkers((uris) => {
        if (!uris.some((u) => u.toString() === uri.toString())) return
        latest.current.onMarkers?.(
          monaco.editor
            .getModelMarkers({ resource: uri })
            .filter((m) => m.severity >= monaco.MarkerSeverity.Warning)
            .map((m) => ({ line: m.startLineNumber, column: m.startColumn, severity: m.severity === monaco.MarkerSeverity.Error ? 'error' : 'warning', message: m.message })),
        )
      })
      latest.current.onReady?.({
        reveal: (line, column) => {
          editor.setPosition({ lineNumber: line, column })
          editor.revealPositionInCenter({ lineNumber: line, column })
          editor.focus()
        },
      })
      cleanups.push(() => change.dispose(), () => markers.dispose(), () => editor.dispose(), () => model.dispose())
    })
    return () => {
      disposed = true
      cleanups.forEach((fn) => fn())
      editorRef.current = null
      monacoRef.current = null
    }
    // The editor is created once per name; later changes are applied by the effects below.
  }, [name])

  // Changes that come from outside (Format, Open file...) go in as one undoable edit.
  useEffect(() => {
    const editor = editorRef.current
    const model = editor?.getModel()
    if (!editor || !model || model.getValue() === value) return
    editor.pushUndoStop()
    editor.executeEdits('jsonlab', [{ range: model.getFullModelRange(), text: value }])
    editor.pushUndoStop()
  }, [value])

  useEffect(() => {
    monacoRef.current?.editor.setTheme(theme === 'dark' ? 'jsonlab-dark' : 'jsonlab-light')
  }, [theme])

  useEffect(() => {
    editorRef.current?.updateOptions({ readOnly, ariaLabel: label })
  }, [readOnly, label])

  useEffect(() => {
    // Waits for Monaco to be ready, so a schema set before the editor loads is not lost.
    void loadMonaco().then(() => setSchema(uriOf(name), schema))
  }, [schema, name])

  return <div ref={host} className={className} data-testid={`editor-${name}`} />
}
