// FLAVIO - 30/12/26 - início: conexão com smartwatch e resumo dos dias (arquivo novo)
import { useCallback, useState } from 'react'
import { Loader2, Pencil, Settings, Watch } from 'lucide-react'
import { api } from '../../lib/api'
import { fmt, hoje } from '../../lib/datas'
import { ehApp } from '../../lib/nativo'
import { abrirHealthConnect, lerRelogio } from '../../lib/relogio'
import type { Atividade } from '../../lib/types'
import { Campo, Modal, Spinner, Vazio, num, toast, toastErro } from '../ui'
import { Botoes, GraficoBarras, Secao, useLista } from './comum'

const horas = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`

export function AtividadeRelogio({ pacienteId, papel }: { pacienteId: string; papel: 'prof' | 'paciente' }) {
  const { lista, carregar } = useLista<Atividade>(`/pacientes/${pacienteId}/atividade`)
  const [lendo, setLendo] = useState(false)
  const [manual, setManual] = useState(false)
  const fechar = useCallback(() => setManual(false), [])
  if (!lista) return <Spinner />

  async function sincronizar() {
    setLendo(true)
    try {
      const dias = await lerRelogio()
      if (!dias.length) return toast('O relógio ainda não gravou nada na Conexão Saúde. Ative a sincronização no app do seu relógio.', true)
      await api(`/pacientes/${pacienteId}/atividade`, { method: 'PUT', body: { origem: 'relogio', dias } })
      toast(`${dias.length} dias atualizados`); carregar()
    } catch (e) { toastErro(e) } finally { setLendo(false) }
  }
  const comPassos = [...lista].reverse().filter((a) => a.passos != null).map((a) => ({ data: a.data, valor: a.passos! }))
  return (
    <div className="space-y-4">
      {papel === 'paciente' && (
        <Secao titulo="Conectar smartwatch" sub="Passos, calorias, sono e batimentos pela Conexão Saúde (Health Connect) do Android">
          {ehApp ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <button className="btn-primary" disabled={lendo} onClick={sincronizar}>{lendo ? <Loader2 size={16} className="animate-spin" /> : <Watch size={16} />}{lendo ? 'Lendo…' : 'Atualizar com o relógio'}</button>
              <button className="btn-outline" onClick={() => abrirHealthConnect().catch(toastErro)}><Settings size={16} />Abrir Conexão Saúde</button>
            </div>
          ) : <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">A conexão funciona no app Android. Aqui no site você pode digitar os dados do dia.</p>}
          <button className="btn-ghost mt-2 w-full" onClick={() => setManual(true)}><Pencil size={15} />Digitar os dados de um dia</button>
        </Secao>
      )}
      {!lista.length ? <div className="card"><Vazio icone={<Watch size={20} />} titulo="Nenhuma atividade ainda" /></div> : <>
        {comPassos.length > 0 && <Secao titulo="Passos por dia" sub="Últimos 30 dias"><GraficoBarras pontos={comPassos} unidade="passos" /></Secao>}
        <Secao titulo="Dia a dia">
          <ul className="divide-y divide-stone-100 text-sm">
            {lista.map((a) => (
              <li key={a.data} className="flex gap-3 py-2">
                <span className="w-14 shrink-0 font-medium tabular-nums">{fmt(a.data, 'dd/MM')}</span>
                <span className="flex flex-wrap gap-x-4 text-stone-600">
                  {a.passos != null && <span><b>{a.passos.toLocaleString('pt-BR')}</b> passos</span>}
                  {a.calorias != null && <span><b>{a.calorias.toLocaleString('pt-BR')}</b> kcal ativas</span>}
                  {a.sono_min != null && <span>sono <b>{horas(a.sono_min)}</b></span>}
                  {a.fc_media != null && <span>média <b>{a.fc_media}</b> bpm</span>}
                  {a.fc_repouso != null && <span>repouso <b>{a.fc_repouso}</b> bpm</span>}
                </span>
              </li>
            ))}
          </ul>
        </Secao>
      </>}
      <Modal aberto={manual} titulo="Dados do dia" onFechar={fechar}><Formulario pacienteId={pacienteId} onFechar={fechar} onSalvo={carregar} /></Modal>
    </div>
  )
}

function Formulario({ pacienteId, onFechar, onSalvo }: { pacienteId: string; onFechar: () => void; onSalvo: () => void }) {
  const [f, setF] = useState({ data: hoje(), passos: '', calorias: '', sono: '', fc_repouso: '' })
  const [salvando, setSalvando] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((v) => ({ ...v, [k]: e.target.value }))
  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!f.passos && !f.calorias && !f.sono && !f.fc_repouso) return toast('Preencha pelo menos um campo.', true)
    setSalvando(true)
    const [h, m] = f.sono.split(':').map(Number)
    try {
      await api(`/pacientes/${pacienteId}/atividade`, {
        method: 'PUT', body: { origem: 'manual', dias: [{ data: f.data, passos: num(f.passos), calorias: num(f.calorias), sono_min: f.sono ? h! * 60 + m! : null, fc_repouso: num(f.fc_repouso) }] },
      })
      toast('Dia salvo'); onSalvo(); onFechar()
    } catch (err) { toastErro(err) } finally { setSalvando(false) }
  }
  return (
    <form onSubmit={salvar} className="grid gap-3 sm:grid-cols-2">
      <Campo label="Data" className="sm:col-span-2"><input type="date" className="input" required max={hoje()} value={f.data} onChange={set('data')} /></Campo>
      <Campo label="Passos"><input inputMode="numeric" className="input" value={f.passos} onChange={set('passos')} /></Campo>
      <Campo label="Calorias ativas (kcal)"><input inputMode="numeric" className="input" value={f.calorias} onChange={set('calorias')} /></Campo>
      <Campo label="Sono (horas:minutos)"><input type="time" className="input" value={f.sono} onChange={set('sono')} /></Campo>
      <Campo label="Batimentos em repouso (bpm)"><input inputMode="numeric" className="input" value={f.fc_repouso} onChange={set('fc_repouso')} /></Campo>
      <Botoes salvando={salvando} onCancelar={onFechar} />
    </form>
  )
}
// FLAVIO - 30/12/26 - fim
