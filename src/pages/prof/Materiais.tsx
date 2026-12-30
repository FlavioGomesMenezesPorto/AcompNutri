// FLAVIO - 30/12/26 - início: receitas e materiais do profissional (arquivo novo)
import { useEffect, useState } from 'react'
import { Cabecalho } from '../../components/Layout'
import { Biblioteca } from '../../components/saude/Biblioteca'
import { toastErro } from '../../components/ui'
import { api } from '../../lib/api'
import type { Paciente } from '../../lib/types'

export default function Materiais() {
  const [pacientes, setPacientes] = useState<Paciente[]>([])
  useEffect(() => { api<Paciente[]>('/pacientes', { query: { ativos: 1 } }).then(setPacientes).catch(toastErro) }, [])
  return <><Cabecalho titulo="Materiais" sub="O que você publica aparece no app dos seus clientes" /><Biblioteca gestor pacientes={pacientes} /></>
}
// FLAVIO - 30/12/26 - fim
