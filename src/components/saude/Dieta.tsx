// FLAVIO - 30/12/26 - início: plano alimentar (arquivo novo)
import { useCallback, useState } from 'react'
import { Pencil, Plus, Trash2, UtensilsCrossed } from 'lucide-react'
import { api } from '../../lib/api'
import type { Refeicao } from '../../lib/types'
import { Campo, Modal, Spinner, Vazio, toast, toastErro, txt } from '../ui'
import { Botoes, Secao, useLista } from './comum'

export function Dieta({ pacienteId, gestor }: { pacienteId: string; gestor: boolean }) {
  const { lista, carregar } = useLista<Refeicao>(`/pacientes/${pacienteId}/refeicoes`)
  const [modal, setModal] = useState<{ r: Refeicao | null } | null>(null)
  const fechar = useCallback(() => setModal(null), [])
  if (!lista) return <Spinner />

  async function excluir(r: Refeicao) {
    if (!confirm(`Excluir a refeição "${r.nome}"?`)) return
    try { await api(`/pacientes/${pacienteId}/refeicoes/${r.id}`, { method: 'DELETE' }); carregar() } catch (e) { toastErro(e) }
  }
  return (
    <Secao titulo="Dieta" acao={gestor && <button className="btn-primary" onClick={() => setModal({ r: null })}><Plus size={16} />Refeição</button>}>
      {!lista.length ? <Vazio icone={<UtensilsCrossed size={20} />} titulo="Nenhuma refeição cadastrada" texto={gestor ? 'Monte o plano refeição por refeição.' : 'Seu plano aparecerá aqui quando o profissional montar.'} /> : (
        <ul className="space-y-3">
          {lista.map((r) => (
            <li key={r.id} className="rounded-xl border border-stone-200 p-3 text-sm">
              <div className="flex items-center gap-2">
                {r.horario && <span className="chip bg-sage-100 tabular-nums text-sage-800">{r.horario}</span>}
                <span className="min-w-0 flex-1 truncate font-medium">{r.nome}</span>
                {gestor && <>
                  <button className="btn-ghost !p-1.5" onClick={() => setModal({ r })} aria-label={`Editar ${r.nome}`}><Pencil size={14} /></button>
                  <button className="btn-danger !p-1.5" onClick={() => excluir(r)} aria-label={`Excluir ${r.nome}`}><Trash2 size={14} /></button>
                </>}
              </div>
              <p className="mt-2 whitespace-pre-wrap text-stone-700">{r.itens}</p>
              {r.substituicoes && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-stone-50 p-2 text-stone-600"><b>Pode trocar por:</b> {r.substituicoes}</p>}
            </li>
          ))}
        </ul>
      )}
      <Modal aberto={!!modal} titulo={modal?.r ? 'Editar refeição' : 'Nova refeição'} onFechar={fechar}>
        {modal && <Formulario pacienteId={pacienteId} r={modal.r} onFechar={fechar} onSalvo={carregar} />}
      </Modal>
    </Secao>
  )
}

function Formulario({ pacienteId, r, onFechar, onSalvo }: { pacienteId: string; r: Refeicao | null; onFechar: () => void; onSalvo: () => void }) {
  const [f, setF] = useState({ nome: r?.nome ?? '', horario: r?.horario ?? '', itens: r?.itens ?? '', substituicoes: r?.substituicoes ?? '' })
  const [salvando, setSalvando] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((v) => ({ ...v, [k]: e.target.value }))
  async function salvar(e: React.FormEvent) {
    e.preventDefault(); setSalvando(true)
    try {
      await api(`/pacientes/${pacienteId}/refeicoes${r ? `/${r.id}` : ''}`, { method: r ? 'PUT' : 'POST', body: { ...f, horario: txt(f.horario), substituicoes: txt(f.substituicoes) } })
      toast('Refeição salva'); onSalvo(); onFechar()
    } catch (err) { toastErro(err) } finally { setSalvando(false) }
  }
  return (
    <form onSubmit={salvar} className="grid gap-3 sm:grid-cols-2">
      <Campo label="Refeição"><input className="input" required maxLength={80} value={f.nome} onChange={set('nome')} placeholder="Ex.: Café da manhã" /></Campo>
      <Campo label="Horário"><input type="time" className="input" value={f.horario} onChange={set('horario')} /></Campo>
      <Campo label="Alimentos e quantidades" className="sm:col-span-2"><textarea rows={5} required maxLength={4000} className="input" value={f.itens} onChange={set('itens')} placeholder={'2 ovos mexidos\n1 fatia de pão integral\n1 fruta'} /></Campo>
      <Campo label="Substituições (opcional)" className="sm:col-span-2"><textarea rows={3} maxLength={4000} className="input" value={f.substituicoes} onChange={set('substituicoes')} /></Campo>
      <Botoes salvando={salvando} onCancelar={onFechar} />
    </form>
  )
}
// FLAVIO - 30/12/26 - fim
