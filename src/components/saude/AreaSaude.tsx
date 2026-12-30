// FLAVIO - 30/12/26 - início: abre a área escolhida e mostra o plano (arquivo novo)
import { BookOpen, CreditCard, Dumbbell, FlaskConical, MessageCircle, Scale, UtensilsCrossed, Watch, type LucideIcon } from 'lucide-react'
import { fmt } from '../../lib/datas'
import type { Assinatura, Modulo, Paciente } from '../../lib/types'
import { AtividadeRelogio } from './AtividadeRelogio'
import { Biblioteca } from './Biblioteca'
import { Bioimpedancia } from './Bioimpedancia'
import { Chat } from './Chat'
import { Dieta } from './Dieta'
import { Exames } from './Exames'
import { Treinos } from './Treinos'

export const ICONES: Record<Modulo, LucideIcon> = {
  bioimpedancia: Scale, dieta: UtensilsCrossed, treinos: Dumbbell, exames: FlaskConical, biblioteca: BookOpen, chat: MessageCircle, atividade: Watch,
}

export function AreaSaude({ modulo, paciente, papel }: { modulo: Modulo; paciente: Paciente; papel: 'prof' | 'paciente' }) {
  const gestor = papel === 'prof' || !paciente.profissional_id
  const p = { pacienteId: paciente.id, papel, gestor }
  switch (modulo) {
    case 'bioimpedancia': return <Bioimpedancia {...p} />
    case 'dieta': return <Dieta {...p} />
    case 'treinos': return <Treinos {...p} />
    case 'exames': return <Exames {...p} />
    case 'biblioteca': return <Biblioteca {...p} />
    case 'chat': return <Chat {...p} comQuem={papel === 'prof' ? paciente.nome : paciente.profissional?.nome ?? 'o profissional'} />
    case 'atividade': return <AtividadeRelogio {...p} />
  }
}

export function CartaoPlano({ a }: { a: Assinatura }) {
  const valor = a.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  return (
    <div className={`card p-4 text-sm ${a.cobranca_ativa && !a.em_dia ? '!border-nao' : ''}`}>
      <div className="flex items-center gap-2 font-semibold"><CreditCard size={16} className="text-sage-600" />Plano {a.nome}</div>
      <p className="mt-1 text-stone-600">{valor} por mês{a.limite ? `, até ${a.limite} clientes ativos` : ''}.</p>
      <p className="mt-1 text-stone-500">
        {!a.cobranca_ativa ? 'A cobrança ainda não começou: use à vontade.'
          : a.em_dia ? `${a.status === 'teste' ? 'Período de teste' : 'Em dia'} até ${fmt(a.valida_ate, 'dd/MM/yyyy')}.`
            : 'Seu plano venceu. Você continua vendo seus dados, mas não consegue registrar nada novo.'}
      </p>
    </div>
  )
}
// FLAVIO - 30/12/26 - fim
