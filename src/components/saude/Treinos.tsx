// FLAVIO - 30/12/26 - início: treinos montados pelo personal (arquivo novo)
import { useCallback, useState } from 'react'
import { Dumbbell, Pencil, Plus, Trash2, X } from 'lucide-react'
import { api } from '../../lib/api'
import type { Exercicio, Treino } from '../../lib/types'
import { Campo, Modal, Spinner, Vazio, toast, toastErro, txt } from '../ui'
import { Botoes, Secao, useLista } from './comum'

export function Treinos({ pacienteId, gestor }: { pacienteId: string; gestor: boolean }) {
  const { lista, carregar } = useLista<Treino>(`/pacientes/${pacienteId}/treinos`)
  const [modal, setModal] = useState<{ t: Treino | null } | null>(null)
  const fechar = useCallback(() => setModal(null), [])
  if (!lista) return <Spinner />

  async function excluir(t: Treino) {
    if (!confirm(`Excluir o treino "${t.nome}"?`)) return
    try { await api(`/pacientes/${pacienteId}/treinos/${t.id}`, { method: 'DELETE' }); carregar() } catch (e) { toastErro(e) }
  }
  return (
    <Secao titulo="Treinos" acao={gestor && <button className="btn-primary" onClick={() => setModal({ t: null })}><Plus size={16} />Treino</button>}>
      {!lista.length ? <Vazio icone={<Dumbbell size={20} />} titulo="Nenhum treino cadastrado" texto={gestor ? 'Monte o treino com os exercícios, séries e cargas.' : 'Seus treinos aparecerão aqui quando o profissional montar.'} /> : (
        <ul className="space-y-3">
          {lista.map((t) => (
            <li key={t.id} className="rounded-xl border border-stone-200 p-3 text-sm">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{t.nome}</div>{t.dias && <div className="text-xs text-stone-500">{t.dias}</div>}</div>
                {gestor && <>
                  <button className="btn-ghost !p-1.5" onClick={() => setModal({ t })} aria-label={`Editar ${t.nome}`}><Pencil size={14} /></button>
                  <button className="btn-danger !p-1.5" onClick={() => excluir(t)} aria-label={`Excluir ${t.nome}`}><Trash2 size={14} /></button>
                </>}
              </div>
              <ol className="mt-2 divide-y divide-stone-100">
                {t.exercicios.map((x, i) => (
                  <li key={i} className="py-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-medium">{i + 1}. {x.nome}</span>
                      <span className="tabular-nums text-stone-600">
                        {[x.series && x.repeticoes ? `${x.series} × ${x.repeticoes}` : x.series ? `${x.series} séries` : x.repeticoes && `${x.repeticoes} repetições`, x.carga, x.descanso && `descanso ${x.descanso}`].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    {x.obs && <p className="text-stone-500">{x.obs}</p>}
                  </li>
                ))}
              </ol>
              {t.observacoes && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-stone-50 p-2 text-stone-600">{t.observacoes}</p>}
            </li>
          ))}
        </ul>
      )}
      <Modal aberto={!!modal} titulo={modal?.t ? 'Editar treino' : 'Novo treino'} onFechar={fechar} largura="max-w-2xl">
        {modal && <Formulario pacienteId={pacienteId} t={modal.t} onFechar={fechar} onSalvo={carregar} />}
      </Modal>
    </Secao>
  )
}

const VAZIO: Record<keyof Exercicio, string> = { nome: '', series: '', repeticoes: '', carga: '', descanso: '', obs: '' }

function Formulario({ pacienteId, t, onFechar, onSalvo }: { pacienteId: string; t: Treino | null; onFechar: () => void; onSalvo: () => void }) {
  const [nome, setNome] = useState(t?.nome ?? '')
  const [dias, setDias] = useState(t?.dias ?? '')
  const [observacoes, setObservacoes] = useState(t?.observacoes ?? '')
  const [ex, setEx] = useState(() => t?.exercicios.map((x) => ({ nome: x.nome, series: x.series ?? '', repeticoes: x.repeticoes ?? '', carga: x.carga ?? '', descanso: x.descanso ?? '', obs: x.obs ?? '' })) ?? [{ ...VAZIO }])
  const [salvando, setSalvando] = useState(false)
  const mudar = (i: number, k: keyof Exercicio) => (e: React.ChangeEvent<HTMLInputElement>) => setEx((l) => l.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))
  async function salvar(e: React.FormEvent) {
    e.preventDefault(); setSalvando(true)
    try {
      await api(`/pacientes/${pacienteId}/treinos${t ? `/${t.id}` : ''}`, { method: t ? 'PUT' : 'POST', body: { nome, dias: txt(dias), observacoes: txt(observacoes), exercicios: ex } })
      toast('Treino salvo'); onSalvo(); onFechar()
    } catch (err) { toastErro(err) } finally { setSalvando(false) }
  }
  return (
    <form onSubmit={salvar} className="grid gap-3 sm:grid-cols-2">
      <Campo label="Nome do treino"><input className="input" required maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Treino A — peito e tríceps" /></Campo>
      <Campo label="Dias"><input className="input" maxLength={80} value={dias} onChange={(e) => setDias(e.target.value)} placeholder="Ex.: segunda e quinta" /></Campo>
      <div className="space-y-3 sm:col-span-2">
        {ex.map((x, i) => (
          <fieldset key={i} className="rounded-xl border border-stone-200 p-3">
            <div className="mb-2 flex items-center gap-2">
              <input className="input" required maxLength={120} aria-label={`Exercício ${i + 1}`} placeholder={`Exercício ${i + 1}`} value={x.nome} onChange={mudar(i, 'nome')} />
              {ex.length > 1 && <button type="button" className="btn-ghost !p-1.5" onClick={() => setEx((l) => l.filter((_, j) => j !== i))} aria-label={`Remover exercício ${i + 1}`}><X size={15} /></button>}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Campo label="Séries"><input className="input" maxLength={20} value={x.series} onChange={mudar(i, 'series')} placeholder="4" /></Campo>
              <Campo label="Repetições"><input className="input" maxLength={30} value={x.repeticoes} onChange={mudar(i, 'repeticoes')} placeholder="10 a 12" /></Campo>
              <Campo label="Carga"><input className="input" maxLength={30} value={x.carga} onChange={mudar(i, 'carga')} placeholder="20 kg" /></Campo>
              <Campo label="Descanso"><input className="input" maxLength={30} value={x.descanso} onChange={mudar(i, 'descanso')} placeholder="60 s" /></Campo>
            </div>
            <input className="input mt-2" maxLength={300} aria-label={`Observação do exercício ${i + 1}`} placeholder="Observação (opcional)" value={x.obs} onChange={mudar(i, 'obs')} />
          </fieldset>
        ))}
        <button type="button" className="btn-outline w-full" disabled={ex.length >= 40} onClick={() => setEx((l) => [...l, { ...VAZIO }])}><Plus size={15} />Adicionar exercício</button>
      </div>
      <Campo label="Observações" className="sm:col-span-2"><textarea rows={2} maxLength={2000} className="input" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} /></Campo>
      <Botoes salvando={salvando} onCancelar={onFechar} />
    </form>
  )
}
// FLAVIO - 30/12/26 - fim
