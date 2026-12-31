// FLAVIO - 30/12/26 - início: chat entre profissional e cliente (arquivo novo)
import { useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { api } from '../../lib/api'
import { fmt } from '../../lib/datas'
import type { MembroEquipe, Mensagem } from '../../lib/types'
import { Spinner, toastErro } from '../ui'
import { useLista } from './comum'

/** Avisa os contadores de não lidas para se atualizarem. */
export const avisarLidas = () => window.dispatchEvent(new Event('mensagens-lidas'))

/** Total de mensagens não lidas. Atualiza ao voltar para a tela, sem ficar consultando o banco à toa. */
export function useNaoLidas(ativo = true) {
  const [total, setTotal] = useState(0)
  useEffect(() => {
    if (!ativo) return
    const ler = () => { if (document.visibilityState === 'visible') api<{ total: number }>('/mensagens/nao-lidas').then((r) => setTotal(r.total)).catch(() => {}) }
    ler()
    const t = setInterval(ler, 120_000)
    document.addEventListener('visibilitychange', ler); window.addEventListener('mensagens-lidas', ler)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', ler); window.removeEventListener('mensagens-lidas', ler) }
  }, [ativo])
  return total
}

/** Lado do cliente: escolhe com qual dos profissionais quer falar. */
export function ChatDoCliente({ pacienteId }: { pacienteId: string }) {
  const { lista, carregar } = useLista<MembroEquipe>(`/pacientes/${pacienteId}/equipe`)
  const [escolhido, setEscolhido] = useState<string | null>(null)
  useEffect(() => {
    window.addEventListener('mensagens-lidas', carregar)
    return () => window.removeEventListener('mensagens-lidas', carregar)
  }, [carregar])
  if (!lista) return <Spinner />
  const equipe = lista.filter((m) => m.autorizado && m.profissional_id)
  const atual = equipe.find((m) => m.profissional_id === escolhido) ?? equipe[0]
  if (!atual) return null
  return (
    <>
      {equipe.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {equipe.map((m) => (
            <button key={m.profissional_id} aria-pressed={m === atual} onClick={() => setEscolhido(m.profissional_id)} className={`chip !px-3 !py-1.5 ${m === atual ? 'bg-sage-600 text-white' : 'bg-white text-stone-600'}`}>
              {m.nome}{m !== atual && m.nao_lidas > 0 && <span className="h-2 w-2 rounded-full bg-nao" aria-label="mensagem não lida" />}
            </button>
          ))}
        </div>
      )}
      <Chat key={atual.profissional_id} pacienteId={pacienteId} papel="paciente" profId={atual.profissional_id!} comQuem={atual.nome ?? 'o profissional'} />
    </>
  )
}

export function Chat({ pacienteId, papel, comQuem, profId }: { pacienteId: string; papel: 'prof' | 'paciente'; comQuem: string; profId?: string }) {
  const [msgs, setMsgs] = useState<Mensagem[] | null>(null)
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  const ultimo = useRef(0)

  const juntar = (novas: Mensagem[]) => setMsgs((atuais) => {
    const m = new Map((atuais ?? []).map((x) => [x.id, x]))
    for (const n of novas) m.set(n.id, n)
    return [...m.values()].sort((a, b) => a.id - b.id)
  })

  useEffect(() => {
    let vivo = true, avisou = false
    ultimo.current = 0; setMsgs(null)
    // busca as novas a cada 8 s, só com a conversa aberta e a tela visível
    const buscar = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const novas = await api<Mensagem[]>(`/pacientes/${pacienteId}/mensagens`, { query: { depois: ultimo.current, prof: profId } })
        if (!vivo) return
        if (novas.length) ultimo.current = Math.max(ultimo.current, novas[novas.length - 1]!.id)
        juntar(novas); avisou = false
        if (novas.some((n) => n.autor !== papel)) avisarLidas()
      } catch (e) { if (vivo && !avisou) { avisou = true; toastErro(e); setMsgs((m) => m ?? []) } }
    }
    buscar()
    const t = setInterval(buscar, 8000)
    document.addEventListener('visibilitychange', buscar)
    return () => { vivo = false; clearInterval(t); document.removeEventListener('visibilitychange', buscar) }
  }, [pacienteId, papel, profId])
  useEffect(() => { caixa.current?.scrollTo({ top: caixa.current.scrollHeight }) }, [msgs?.length])

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    const t = texto.trim()
    if (!t || enviando) return
    setEnviando(true)
    try { juntar([await api<Mensagem>(`/pacientes/${pacienteId}/mensagens`, { method: 'POST', query: { prof: profId }, body: { texto: t } })]); setTexto('') } catch (err) { toastErro(err) } finally { setEnviando(false) }
  }

  return (
    <section className="card flex h-[65vh] min-h-80 flex-col">
      <div className="border-b border-stone-200 px-4 py-3"><h2 className="font-semibold">Conversa com {comQuem}</h2><p className="text-xs text-stone-500">Não use para emergências: em caso de urgência, ligue 192.</p></div>
      <div ref={caixa} className="flex-1 space-y-2 overflow-y-auto p-4" aria-live="polite">
        {!msgs ? <Spinner /> : !msgs.length ? <p className="py-10 text-center text-sm text-stone-500">Nenhuma mensagem ainda. Escreva a primeira.</p>
          : msgs.map((m) => (
            <div key={m.id} className={`flex ${m.autor === papel ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${m.autor === papel ? 'rounded-br-sm bg-sage-600 text-white' : 'rounded-bl-sm bg-stone-100'}`}>
                <p className="whitespace-pre-wrap break-words">{m.texto}</p>
                <div className={`mt-0.5 text-right text-[10px] ${m.autor === papel ? 'text-sage-100' : 'text-stone-500'}`}>{fmt(m.created_at, 'dd/MM HH:mm')}</div>
              </div>
            </div>
          ))}
      </div>
      <form onSubmit={enviar} className="flex items-end gap-2 border-t border-stone-200 p-3">
        <textarea rows={1} maxLength={2000} className="input max-h-32" aria-label="Mensagem" placeholder="Escreva uma mensagem" value={texto} onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) enviar(e) }} />
        <button className="btn-primary !px-3" disabled={enviando || !texto.trim()} aria-label="Enviar"><Send size={17} /></button>
      </form>
    </section>
  )
}
// FLAVIO - 30/12/26 - fim
