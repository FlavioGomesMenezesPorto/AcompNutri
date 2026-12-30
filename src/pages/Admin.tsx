// FLAVIO - 30/12/26 - início: painel do dono do app — números gerais e planos (arquivo novo)
import { useCallback, useEffect, useState } from 'react'
import { addMonths, parseISO } from 'date-fns'
import { Cabecalho } from '../components/Layout'
import { Secao } from '../components/saude/comum'
import { Spinner, toast, toastErro } from '../components/ui'
import { api } from '../lib/api'
import { fmt, hoje, ymd } from '../lib/datas'
import { Numero } from './prof/Estatisticas'

type Linha = { usuario_id: string; plano: 'cliente' | 'profissional'; status: 'teste' | 'ativa' | 'cancelada'; valida_ate: string; nome: string | null; email: string }
type Dados = {
  usuarios: number; ativos_7d: number; ativos_30d: number; profissionais: number; acompanhados: number; sozinhos: number
  bytes_arquivos: number; receita_mensal: number; assinaturas: Linha[]
}

export default function Admin() {
  const [d, setD] = useState<Dados | null>(null)
  const carregar = useCallback(() => { api<Dados>('/admin').then(setD).catch(toastErro) }, [])
  useEffect(carregar, [carregar])
  if (!d) return <Spinner />

  async function mudar(a: Linha, status: Linha['status'], valida_ate: string, pergunta: string) {
    if (!confirm(pergunta)) return
    try { await api(`/admin/assinaturas/${a.usuario_id}`, { method: 'PUT', body: { status, valida_ate } }); toast('Plano atualizado'); carregar() } catch (e) { toastErro(e) }
  }
  function renovar(a: Linha) {
    const ate = ymd(addMonths(parseISO(a.status === 'ativa' && a.valida_ate > hoje() ? a.valida_ate : hoje()), 1))
    mudar(a, 'ativa', ate, `Confirmar o pagamento de ${a.email}? O plano fica ativo até ${fmt(ate, 'dd/MM/yyyy')}.`)
  }
  return (
    <>
      <Cabecalho titulo="Administração" sub="Só você vê esta página" />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Numero v={d.usuarios} t="contas" /><Numero v={d.ativos_7d} t="ativas em 7 dias" /><Numero v={d.ativos_30d} t="ativas em 30 dias" />
        <Numero v={d.receita_mensal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })} t="por mês em planos ativos" />
        <Numero v={d.profissionais} t="profissionais" /><Numero v={d.acompanhados} t="clientes acompanhados" /><Numero v={d.sozinhos} t="clientes sozinhos" />
        <Numero v={`${(d.bytes_arquivos / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`} t="em fotos e PDFs" />
      </div>
      <Secao titulo="Planos" sub="Confirme aqui cada pagamento recebido">
        <ul className="divide-y divide-stone-100 text-sm">
          {d.assinaturas.map((a) => (
            <li key={a.usuario_id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <div className="min-w-52 flex-1">
                <div className="truncate font-medium">{a.nome || a.email}</div>
                <div className="truncate text-xs text-stone-500">{a.email} · {a.plano} · {a.status === 'cancelada' ? 'cancelado' : `${a.status === 'teste' ? 'teste' : 'ativo'} até ${fmt(a.valida_ate, 'dd/MM/yyyy')}`}</div>
              </div>
              <button className="btn-outline !py-1 text-xs" onClick={() => renovar(a)}>Confirmar 1 mês</button>
              {a.status !== 'cancelada' && <button className="btn-danger !py-1 text-xs" onClick={() => mudar(a, 'cancelada', a.valida_ate, `Cancelar o plano de ${a.email}?`)}>Cancelar</button>}
            </li>
          ))}
        </ul>
      </Secao>
    </>
  )
}
// FLAVIO - 30/12/26 - fim
