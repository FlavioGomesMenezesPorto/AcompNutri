// FLAVIO - 30/12/26 - início: estatística de uso do app pelos clientes (arquivo novo)
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Cabecalho } from '../../components/Layout'
import { GraficoBarras, Secao } from '../../components/saude/comum'
import { Avatar, Spinner, toastErro } from '../../components/ui'
import { api } from '../../lib/api'
import { fmt } from '../../lib/datas'

type Dados = {
  clientes: { id: string; nome: string; no_app: boolean; ultimo_acesso: string | null; ultimo_registro: string | null; dias_com_uso: number }[]
  por_dia: { data: string; clientes: number }[]
}

export default function Estatisticas() {
  const [d, setD] = useState<Dados | null>(null)
  useEffect(() => { api<Dados>('/estatisticas').then(setD).catch((e) => { toastErro(e); setD({ clientes: [], por_dia: [] }) }) }, [])
  if (!d) return <Spinner />
  const usaram = d.clientes.filter((c) => c.dias_com_uso > 0).length
  return (
    <>
      <Cabecalho titulo="Estatística de uso" sub="Últimos 30 dias" />
      <div className="mb-5 grid grid-cols-3 gap-3">
        <Numero v={d.clientes.length} t="clientes ativos" />
        <Numero v={d.clientes.filter((c) => c.no_app).length} t="já entraram no app" />
        <Numero v={usaram} t="registraram algo" />
      </div>
      <div className="space-y-5">
        {d.por_dia.length > 0 && <Secao titulo="Clientes que registraram algo em cada dia"><GraficoBarras pontos={d.por_dia.map((x) => ({ data: x.data, valor: x.clientes }))} unidade="cliente(s)" /></Secao>}
        <Secao titulo="Por cliente">
          {!d.clientes.length && <p className="text-sm text-stone-500">Nenhum cliente ativo.</p>}
          <ul className="divide-y divide-stone-100">
            {d.clientes.map((c) => (
              <li key={c.id}>
                <Link to={`/pacientes/${c.id}`} className="flex items-center gap-3 py-2.5 text-sm hover:opacity-80">
                  <Avatar nome={c.nome} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.nome}</span>
                    <span className="block truncate text-xs text-stone-500">
                      {!c.no_app ? 'ainda não entrou no app' : [c.ultimo_acesso && `último acesso ${fmt(c.ultimo_acesso, 'dd/MM')}`, c.ultimo_registro && `último registro ${fmt(c.ultimo_registro, 'dd/MM')}`].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="text-right"><b className="tabular-nums">{c.dias_com_uso}</b><span className="block text-[11px] text-stone-500">dias de 30</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </Secao>
      </div>
    </>
  )
}

export function Numero({ v, t }: { v: number | string; t: string }) {
  return <div className="card p-3 sm:p-4"><div className="text-2xl font-semibold tabular-nums">{v}</div><div className="text-[11px] text-stone-500 sm:text-xs">{t}</div></div>
}
// FLAVIO - 30/12/26 - fim
