import { useState } from 'react'
import { useAuth } from '../../lib/auth'
import { api, tentar } from '../../lib/api'
import { Avatar, Campo, toast, toastErro, txt } from '../../components/ui'
import { Cabecalho } from '../../components/Layout'
// FLAVIO - 30/12/26 - início
import { Link } from 'react-router-dom'
import { BarChart3, BookOpen, ShieldCheck } from 'lucide-react'
import { CartaoPlano } from '../../components/saude/AreaSaude'
import { TIPOS_PROF, type TipoProfissional } from '../../lib/types'
// FLAVIO - 30/12/26 - fim

export default function Perfil() {
  const { profissional, user, recarregar, sair } = useAuth()
  const [nome, setNome] = useState(profissional?.nome ?? '')
  const [crn, setCrn] = useState(profissional?.crn ?? '')
  const [telefone, setTelefone] = useState(profissional?.telefone ?? '')
  // FLAVIO - 30/12/26 - início
  const { assinatura, admin } = useAuth()
  const [tipo, setTipo] = useState<TipoProfissional>(profissional?.tipo ?? 'nutricionista')
  // FLAVIO - 30/12/26 - fim
  const [salvando, setSalvando] = useState(false)

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setSalvando(true)
    const { error } = await tentar(api('/me/profissional', { method: 'PUT', body: { nome: nome.trim(), crn: txt(crn), telefone: txt(telefone), tipo } })) // FLAVIO - 30/12/26
    setSalvando(false)
    if (error) return toastErro(error)
    toast('Perfil atualizado'); recarregar()
  }

  return (
    <>
      <Cabecalho titulo="Meu perfil" />
      {/* FLAVIO - 30/12/26 - início */}
      <div className="mb-4 max-w-xl space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <Link to="/materiais" className="btn-outline"><BookOpen size={16} />Receitas e materiais</Link>
          <Link to="/estatisticas" className="btn-outline"><BarChart3 size={16} />Estatística de uso</Link>
          {admin && <Link to="/admin" className="btn-outline sm:col-span-2"><ShieldCheck size={16} />Administração do app</Link>}
        </div>
        {assinatura && <CartaoPlano a={assinatura} />}
      </div>
      {/* FLAVIO - 30/12/26 - fim */}
      <form onSubmit={salvar} className="card max-w-xl space-y-4 p-5">
        <div className="flex items-center gap-3">
          <Avatar nome={nome || '?'} url={user?.user_metadata?.avatar_url as string | undefined} size={52} />
          <div className="text-sm text-stone-500">Conta Google: <b className="text-stone-700">{user?.email}</b></div>
        </div>
        <Campo label="Nome (aparece no resumo impresso)"><input className="input" value={nome} onChange={(e) => setNome(e.target.value)} required minLength={2} /></Campo>
        {/* FLAVIO - 30/12/26 - início */}
        <Campo label="Profissão">
          <select className="input" value={tipo} onChange={(e) => setTipo(e.target.value as TipoProfissional)}>
            {Object.entries(TIPOS_PROF).map(([id, t]) => <option key={id} value={id}>{t.label}</option>)}
          </select>
        </Campo>
        {/* FLAVIO - 30/12/26 - fim */}
        <div className="grid grid-cols-2 gap-3">
          <Campo label={TIPOS_PROF[tipo].registro}>{/* FLAVIO - 30/12/26 */}<input className="input" value={crn} onChange={(e) => setCrn(e.target.value)} /></Campo>
          <Campo label="Telefone"><input className="input" value={telefone} onChange={(e) => setTelefone(e.target.value)} /></Campo>
        </div>
        <div className="flex justify-between">
          <button type="button" className="btn-ghost" onClick={sair}>Sair da conta</button>
          <button className="btn-primary" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </>
  )
}
