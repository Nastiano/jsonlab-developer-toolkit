import type * as Monaco from 'monaco-editor'

export type MonacoApi = typeof Monaco

interface JsonDefaults {
  setDiagnosticsOptions: (options: {
    validate: boolean
    allowComments: boolean
    trailingCommas: 'error' | 'warning' | 'ignore'
    enableSchemaRequest: boolean
    schemas: { uri: string; fileMatch: string[]; schema: unknown }[]
  }) => void
}

let loading: Promise<MonacoApi> | null = null
let jsonDefaults: JsonDefaults | null = null

/** Loads Monaco once, on demand, with its two workers bundled locally (no CDN). */
export function loadMonaco(): Promise<MonacoApi> {
  loading ??= (async () => {
    const [api, json, editorWorker, jsonWorker] = await Promise.all([
      import('monaco-editor/esm/vs/editor/edcore.main'),
      import('monaco-editor/esm/vs/language/json/monaco.contribution'),
      import('monaco-editor/esm/vs/editor/editor.worker?worker'),
      import('monaco-editor/esm/vs/language/json/json.worker?worker'),
    ])
    const monaco = api as unknown as MonacoApi
    jsonDefaults = (json as unknown as { jsonDefaults: JsonDefaults }).jsonDefaults
    ;(self as unknown as { MonacoEnvironment: unknown }).MonacoEnvironment = {
      getWorker: (_id: string, label: string) => (label === 'json' ? new jsonWorker.default() : new editorWorker.default()),
    }
    monaco.editor.defineTheme('jsonlab-light', { base: 'vs', inherit: true, rules: [], colors: { 'editor.background': '#ffffff', 'editorLineNumber.foreground': '#8b90b3' } })
    monaco.editor.defineTheme('jsonlab-dark', { base: 'vs-dark', inherit: true, rules: [], colors: { 'editor.background': '#151833', 'editorLineNumber.foreground': '#6c729f' } })
    void document.fonts?.ready.then(() => monaco.editor.remeasureFonts())
    return monaco
  })().catch((error: unknown) => {
    loading = null
    throw error
  })
  return loading
}

const schemas = new Map<string, unknown>()

/** Attaches (or removes) a JSON Schema for one model; the JSON language service checks it in its worker. */
export function setSchema(modelUri: string, value: unknown | null): void {
  if (value === null) schemas.delete(modelUri)
  else schemas.set(modelUri, value)
  jsonDefaults?.setDiagnosticsOptions({
    validate: true,
    allowComments: false,
    trailingCommas: 'error',
    enableSchemaRequest: false,
    schemas: [...schemas].map(([uri, body], i) => ({ uri: `inmemory://jsonlab/schema-${i}.json`, fileMatch: [uri], schema: body })),
  })
}
