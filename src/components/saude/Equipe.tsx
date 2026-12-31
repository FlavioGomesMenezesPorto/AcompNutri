// FLAVIO - 30/12/26 - início: profissionais que cuidam juntos do mesmo cliente (arquivo novo)
import { useState } from 'react'
import { UserPlus, X } from 'lucide-react'
import { api } from '../../lib/api'
import { TIPOS_PROF, type MembroEquipe } from '../../lib/types'
import { Avatar, Spinner, toast, toastErro } from '../ui'
import { Secao, useLista } from './comum'

/** papel 'paciente' autoriza e remove; o principal convida e remove; o convidado só vê e pode sair. */
export function Equipe({ pacienteId, papel, titular, meuId, onMudou, onSaiu }: {
  pacienteId: string; papel: 'prof' | 'paciente'; titular?: boolean; meuId?: string; onMudou?: () => void; onSaiu?: () => void
}) {
  const { lista, carregar } = useLista<MembroEquipe>(`/pacientes/${pacienteId}/equipe`)
  const [email, setEmail] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const cliente = papel === 'paciente'
  const podeConvidar = cliente || titular

  async function fazer(acao: () => Promise<unknown>, aviso: string) {
    setOcupado(true)
    try { await acao(); toast(aviso); await carregar(); onMudou?.(); return true } catch (e) { toastErro(e); return false } finally { setOcupado(false) }
  }
  async function convidar(e: React.FormEvent) {
    e.preventDefault()
    if (cliente && !confirm(`${email.trim()} vai ver seus hábitos, diário, medidas, exames, dieta e treinos. Continuar?`)) return
    if (await fazer(() => api(`/pacientes/${pacienteId}/equipe`, { method: 'POST', body: { email } }), cliente ? 'Profissional adicionado' : 'Convite criado: falta o cliente autorizar no app')) setEmail('')
  }
  async function remover(m: MembroEquipe) {
    const sair = m.profissional_id === meuId
    if (!confirm(sair ? 'Sair deste acompanhamento? Você deixa de ver este cliente.' : `Remover ${m.nome ?? m.email}? Essa pessoa deixa de ver os dados na hora.`)) return
    setOcupado(true)
    try {
      await api(`/pacientes/${pacienteId}/equipe/${m.id}`, { method: 'DELETE' })
      toast(sair ? 'Você saiu do acompanhamento' : 'Profissional removido')
      if (sair) onSaiu?.(); else { await carregar(); onMudou?.() }
    } catch (e) { toastErro(e) } finally { setOcupado(false) }
  }

  return (
    <Secao titulo={cliente ? 'Quem cuida de mim' : 'Atendimento em conjunto'} sub={cliente ? 'Só quem você autoriza vê os seus dados' : 'Nutricionista, personal e médico no mesmo cliente'}>
      {!lista ? <Spinner /> : (
        <ul className="divide-y divide-stone-100">
          {lista.map((m) => (
            <li key={m.id ?? 'titular'} className="py-3 text-sm">
              <div className="flex items-center gap-3">
                <Avatar nome={m.nome ?? m.email ?? '?'} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{m.nome ?? m.email}</div>
                  <div className="text-xs text-stone-500">
                    {[m.tipo ? TIPOS_PROF[m.tipo].label : 'ainda não criou a conta', m.titular && 'principal', !m.autorizado && !cliente && 'aguardando o cliente autorizar'].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {!m.titular && m.autorizado && (podeConvidar || m.profissional_id === meuId) && (
                  <button className="btn-danger !px-2 !py-1.5" disabled={ocupado} onClick={() => remover(m)}><X size={14} />{m.profissional_id === meuId ? 'Sair' : 'Remover'}</button>
                )}
                {!m.autorizado && titular && <button className="btn-danger !px-2 !py-1.5" disabled={ocupado} onClick={() => remover(m)}><X size={14} />Cancelar</button>}
              </div>
              {!m.autorizado && cliente && (
                <div className="mt-2 rounded-lg bg-amber-50 p-3 text-amber-800">
                  <p>Seu profissional quer que <b>{m.email}</b> também acompanhe você. Essa pessoa verá seus hábitos, diário, medidas, exames, dieta e treinos.</p>
                  <div className="mt-2 flex gap-2">
                    <button className="btn-primary" disabled={ocupado} onClick={() => fazer(() => api(`/pacientes/${pacienteId}/equipe/${m.id}`, { method: 'PATCH' }), 'Autorizado')}>Autorizar</button>
                    <button className="btn-outline" disabled={ocupado} onClick={() => remover(m)}>Recusar</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {podeConvidar && (
        <form onSubmit={convidar} className="mt-2 flex flex-wrap gap-2 border-t border-stone-100 pt-3">
          <input type="email" required className="input min-w-52 flex-1" aria-label="E-mail Google do profissional" placeholder="E-mail Google do profissional" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn-outline" disabled={ocupado}><UserPlus size={16} />{cliente ? 'Adicionar' : 'Convidar'}</button>
          {!cliente && <p className="w-full text-xs text-stone-500">O cliente recebe o pedido no app dele. Sem a autorização dele, o convidado não vê nada. Avise o profissional: o app não envia e-mail.</p>}
        </form>
      )}
    </Secao>
  )
}
// FLAVIO - 30/12/26 - fim
