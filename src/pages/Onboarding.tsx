import { useState } from 'react'
import { Stethoscope, User, LogOut } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { api, tentar } from '../lib/api'
import { Campo, toastErro, txt } from '../components/ui'
import { Marca } from '../components/Layout'
// FLAVIO - 30/12/26 - início
import { Smartphone } from 'lucide-react'
import { TIPOS_PROF, type TipoProfissional } from '../lib/types'
// FLAVIO - 30/12/26 - fim

export default function Onboarding() {
  const { user, recarregar, sair } = useAuth()
  // FLAVIO - 30/12/26 - início
  const [escolha, setEscolha] = useState<'prof' | 'paciente' | 'sozinho' | null>(null)
  const [tipo, setTipo] = useState<TipoProfissional>('nutricionista')
  // FLAVIO - 30/12/26 - fim
  const [nome, setNome] = useState((user?.user_metadata?.full_name as string) ?? '')
  const [crn, setCrn] = useState('')
  const [telefone, setTelefone] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function cadastrar(e: React.FormEvent) {
    e.preventDefault()
    setSalvando(true)
    const { error } = await tentar(api('/me/profissional', {
      method: 'POST', body: { nome: nome.trim(), crn: txt(crn), telefone: txt(telefone), tipo }, // FLAVIO - 30/12/26
    }))
    setSalvando(false)
    if (error) return toastErro(error)
    await recarregar()
  }

  // FLAVIO - 30/12/26 - início
  /** Cliente que vai usar o app por conta própria */
  async function usarSozinho(e: React.FormEvent) {
    e.preventDefault()
    setSalvando(true)
    const { error } = await tentar(api('/me/autonomo', { method: 'POST', body: { nome: nome.trim() } }))
    setSalvando(false)
    if (error) return toastErro(error)
    await recarregar()
  }
  // FLAVIO - 30/12/26 - fim

  return (
    <div className="safe-top flex min-h-[100dvh] items-center justify-center bg-sage-50 p-4">
      <div className="card w-full max-w-lg p-7">
        <div className="flex items-center justify-between">
          <Marca />
          <button className="btn-ghost text-xs" onClick={sair}><LogOut size={14} />Sair</button>
        </div>
        {/* FLAVIO - 30/12/26 - início */}
        <h1 className="mt-6 text-xl font-semibold">Olá{nome ? `, ${nome.split(' ')[0]}` : ''}! Como você vai usar o AcompSaúde?</h1>
        {/* FLAVIO - 30/12/26 - fim */}
        <p className="mt-1 text-sm text-stone-500">Conectado como {user?.email}</p>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">{/* FLAVIO - 30/12/26 */}
          <button onClick={() => setEscolha('prof')} className={`rounded-xl border p-4 text-left transition ${escolha === 'prof' ? 'border-sage-500 bg-sage-50 ring-2 ring-sage-200' : 'border-stone-200 hover:border-stone-300'}`}>
            <Stethoscope className="text-sage-600" />
            <div className="mt-2 font-medium">Sou profissional</div>{/* FLAVIO - 30/12/26 */}
            <div className="text-xs text-stone-500">Nutricionista, personal ou médico</div>{/* FLAVIO - 30/12/26 */}
          </button>
          <button onClick={() => setEscolha('paciente')} className={`rounded-xl border p-4 text-left transition ${escolha === 'paciente' ? 'border-sage-500 bg-sage-50 ring-2 ring-sage-200' : 'border-stone-200 hover:border-stone-300'}`}>
            <User className="text-sage-600" />
            <div className="mt-2 font-medium">Sou paciente / aluno</div>
            <div className="text-xs text-stone-500">Marcar meus hábitos do dia</div>
          </button>
          {/* FLAVIO - 30/12/26 - início */}
          <button onClick={() => setEscolha('sozinho')} className={`rounded-xl border p-4 text-left transition ${escolha === 'sozinho' ? 'border-sage-500 bg-sage-50 ring-2 ring-sage-200' : 'border-stone-200 hover:border-stone-300'}`}>
            <Smartphone className="text-sage-600" />
            <div className="mt-2 font-medium">Usar sozinho</div>
            <div className="text-xs text-stone-500">Sem profissional, por minha conta</div>
          </button>
          {/* FLAVIO - 30/12/26 - fim */}
        </div>

        {escolha === 'prof' && (
          <form onSubmit={cadastrar} className="mt-6 space-y-3 border-t border-stone-200 pt-5">
            {/* FLAVIO - 30/12/26 - início */}
            <Campo label="Profissão">
              <select className="input" value={tipo} onChange={(e) => setTipo(e.target.value as TipoProfissional)}>
                {Object.entries(TIPOS_PROF).map(([id, t]) => <option key={id} value={id}>{t.label}</option>)}
              </select>
            </Campo>
            {/* FLAVIO - 30/12/26 - fim */}
            <Campo label="Nome completo"><input className="input" value={nome} onChange={(e) => setNome(e.target.value)} required minLength={2} /></Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo label={`${TIPOS_PROF[tipo].registro} (opcional)`}>{/* FLAVIO - 30/12/26 */}<input className="input" value={crn} onChange={(e) => setCrn(e.target.value)} placeholder={TIPOS_PROF[tipo].exemplo} /></Campo>
              <Campo label="Telefone (opcional)"><input className="input" value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="(31) 9…" /></Campo>
            </div>
            <button className="btn-primary w-full" disabled={salvando}>{salvando ? 'Criando…' : 'Criar meu consultório'}</button>
          </form>
        )}

        {/* FLAVIO - 30/12/26 - início */}
        {escolha === 'sozinho' && (
          <form onSubmit={usarSozinho} className="mt-6 space-y-3 border-t border-stone-200 pt-5">
            <Campo label="Seu nome"><input className="input" value={nome} onChange={(e) => setNome(e.target.value)} required minLength={2} /></Campo>
            <p className="text-sm text-stone-500">Você mesmo registra dieta, treinos, bioimpedância e exames. Se depois um profissional cadastrar você, os dois acompanhamentos aparecem no app.</p>
            <button className="btn-primary w-full" disabled={salvando}>{salvando ? 'Criando…' : 'Começar'}</button>
          </form>
        )}
        {/* FLAVIO - 30/12/26 - fim */}

        {escolha === 'paciente' && (
          <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-medium">Ainda não encontramos seu cadastro.</p>
            <p className="mt-1">Peça para seu profissional cadastrar você com o e-mail <b>{user?.email}</b>. Depois, é só voltar aqui.</p>
            <button className="btn-outline mt-3" onClick={recarregar}>Já fui cadastrado — verificar</button>
          </div>
        )}
      </div>
    </div>
  )
}
