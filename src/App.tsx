import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import { LayoutProfissional } from './components/Layout'
import Login, { TelaCarregando, TelaErro } from './pages/Login'
import Onboarding from './pages/Onboarding'
import Inicio from './pages/prof/Inicio'
import Pacientes from './pages/prof/Pacientes'
import PacienteDetalhe from './pages/prof/PacienteDetalhe'
import Agenda from './pages/prof/Agenda'
import Perfil from './pages/prof/Perfil'
import MeuControle from './pages/paciente/MeuControle'
// FLAVIO - 30/12/26 - início
import { Link, useLocation } from 'react-router-dom'
import Mensagens from './pages/prof/Mensagens'
import Materiais from './pages/prof/Materiais'
import Estatisticas from './pages/prof/Estatisticas'
import Admin from './pages/Admin'
// FLAVIO - 30/12/26 - fim

export default function App() {
  // FLAVIO - 30/12/26 - início
  const { papel, admin } = useAuth()
  const { pathname } = useLocation()
  // FLAVIO - 30/12/26 - fim

  if (papel === 'carregando') return <TelaCarregando />
  if (papel === 'anonimo') return <Login />
  if (papel === 'erro') return <TelaErro />
  // FLAVIO - 30/12/26 - início
  // painel do dono do app, também para quem não é profissional
  if (admin && pathname === '/admin' && papel !== 'profissional') {
    return <main className="safe-top mx-auto max-w-5xl p-4"><Link to="/" className="btn-ghost mb-3">Voltar</Link><Admin /></main>
  }
  // FLAVIO - 30/12/26 - fim
  if (papel === 'novo') return <Onboarding />
  if (papel === 'paciente') return <MeuControle />

  return (
    <LayoutProfissional>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/pacientes" element={<Pacientes />} />
        <Route path="/pacientes/:id" element={<PacienteDetalhe />} />
        <Route path="/agenda" element={<Agenda />} />
        <Route path="/perfil" element={<Perfil />} />
        {/* FLAVIO - 30/12/26 - início */}
        <Route path="/mensagens" element={<Mensagens />} />
        <Route path="/materiais" element={<Materiais />} />
        <Route path="/estatisticas" element={<Estatisticas />} />
        {admin && <Route path="/admin" element={<Admin />} />}
        {/* FLAVIO - 30/12/26 - fim */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </LayoutProfissional>
  )
}
