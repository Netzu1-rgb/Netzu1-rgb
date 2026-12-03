// In-page confirm/prompt (browser dialogs are blocked in some embeds and look out of place).
import { createContext, useContext, useState, type ReactNode } from 'react'

type Ask = { kind: 'confirm' | 'prompt'; message: string; resolve: (v: string | boolean | null) => void }
interface DialogApi {
  confirm: (message: string) => Promise<boolean>
  prompt: (message: string) => Promise<string | null>
}
const Ctx = createContext<DialogApi | null>(null)

export function DialogProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Ask | null>(null)
  const [text, setText] = useState('')
  const api: DialogApi = {
    confirm: (message) => new Promise((r) => setAsk({ kind: 'confirm', message, resolve: (v) => r(v === true) })),
    prompt: (message) => {
      setText('')
      return new Promise((r) => setAsk({ kind: 'prompt', message, resolve: (v) => r(typeof v === 'string' ? v : null) }))
    },
  }
  const close = (v: string | boolean | null) => {
    ask?.resolve(v)
    setAsk(null)
  }
  return (
    <Ctx.Provider value={api}>
      {children}
      {ask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4" onKeyDown={(e) => e.key === 'Escape' && close(null)}>
          <form
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm space-y-4 rounded-lg border border-line bg-panel p-5"
            onSubmit={(e) => {
              e.preventDefault()
              close(ask.kind === 'confirm' ? true : text.trim() || null)
            }}
          >
            <p className="text-sm text-slate-200">{ask.message}</p>
            {ask.kind === 'prompt' && <input id="dialog-input" autoFocus value={text} onChange={(e) => setText(e.target.value)} className="w-full" maxLength={60} />}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => close(ask.kind === 'confirm' ? false : null)}>
                Cancelar
              </button>
              <button className="btn btn-primary" autoFocus={ask.kind === 'confirm'}>
                {ask.kind === 'confirm' ? 'Confirmar' : 'Aceptar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </Ctx.Provider>
  )
}

export function useDialog(): DialogApi {
  const c = useContext(Ctx)
  if (!c) throw new Error('DialogProvider missing')
  return c
}
