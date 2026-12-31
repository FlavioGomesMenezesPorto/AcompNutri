// FLAVIO - 30/12/26 - início: conversas do profissional (arquivo novo)
import { useEffect, useState } from 'react'
import { ArrowLeft, MessageCircle } from 'lucide-react'
import { Cabecalho } from '../../components/Layout'
import { Avatar, Spinner, Vazio } from '../../components/ui'
import { Chat } from '../../components/saude/Chat'
import { useLista } from '../../components/saude/comum'
import { fmt } from '../../lib/datas'

type Conversa = { id: string; nome: string; ultima: string | null; ultima_autor: 'prof' | 'paciente' | null; ultima_em: string | null; nao_lidas: number }

export default function Mensagens() {
  const { lista, carregar } = useLista<Conversa>('/mensagens')
  const [aberta, setAberta] = useState<Conversa | null>(null)
  useEffect(() => {
    window.addEventListener('mensagens-lidas', carregar)
    return () => window.removeEventListener('mensagens-lidas', carregar)
  }, [carregar])
  return (
    <>
      <Cabecalho titulo="Mensagens" />
      {!lista ? <Spinner /> : !lista.length ? <div className="card"><Vazio icone={<MessageCircle />} titulo="Cadastre um cliente para conversar" /></div> : (
        <div className="grid gap-4 md:grid-cols-[280px_1fr]">
          <ul className={`card divide-y divide-stone-100 overflow-hidden md:block md:max-h-[65vh] md:overflow-y-auto ${aberta ? 'hidden' : ''}`}>
            {lista.map((c) => (
              <li key={c.id}>
                <button onClick={() => setAberta(c)} className={`flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-stone-50 ${aberta?.id === c.id ? 'bg-sage-50' : ''}`}>
                  <Avatar nome={c.nome} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2 text-sm"><b className="truncate font-medium">{c.nome}</b>{c.ultima_em && <span className="shrink-0 text-[11px] text-stone-500">{fmt(c.ultima_em, 'dd/MM')}</span>}</span>
                    <span className="block truncate text-xs text-stone-500">{c.ultima ? `${c.ultima_autor === 'prof' ? 'Você: ' : ''}${c.ultima}` : 'Sem mensagens'}</span>
                  </span>
                  {c.nao_lidas > 0 && <span className="chip bg-nao text-white">{c.nao_lidas}</span>}
                </button>
              </li>
            ))}
          </ul>
          {aberta ? (
            <div>
              <button className="btn-ghost mb-2 md:hidden" onClick={() => setAberta(null)}><ArrowLeft size={15} />Conversas</button>
              <Chat pacienteId={aberta.id} papel="prof" comQuem={aberta.nome} />
            </div>
          ) : <div className="card hidden md:block"><Vazio icone={<MessageCircle />} titulo="Escolha uma conversa" /></div>}
        </div>
      )}
    </>
  )
}
// FLAVIO - 30/12/26 - fim
