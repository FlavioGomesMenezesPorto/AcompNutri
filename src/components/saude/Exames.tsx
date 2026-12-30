// FLAVIO - 30/12/26 - início: resultados de exames (arquivo novo)
import { useCallback, useState } from 'react'
import { FlaskConical, Plus, Trash2 } from 'lucide-react'
import { api } from '../../lib/api'
import { enviarArquivo } from '../../lib/arquivos'
import { fmt, hoje } from '../../lib/datas'
import type { Exame } from '../../lib/types'
import { Campo, Modal, Spinner, Vazio, toast, toastErro, txt } from '../ui'
import { Botoes, CampoArquivo, Secao, VerArquivo, useLista } from './comum'

export function Exames({ pacienteId, papel }: { pacienteId: string; papel: 'prof' | 'paciente' }) {
  const { lista, carregar } = useLista<Exame>(`/pacientes/${pacienteId}/exames`)
  const [novo, setNovo] = useState(false)
  const fechar = useCallback(() => setNovo(false), [])
  if (!lista) return <Spinner />

  async function excluir(x: Exame) {
    if (!confirm(`Excluir o exame "${x.titulo}"${x.arquivo_id ? ' e o arquivo dele' : ''}?`)) return
    try { await api(`/pacientes/${pacienteId}/exames/${x.id}`, { method: 'DELETE' }); carregar() } catch (e) { toastErro(e) }
  }
  return (
    <Secao titulo="Resultados de exames" acao={<button className="btn-primary" onClick={() => setNovo(true)}><Plus size={16} />Adicionar</button>}>
      {!lista.length ? <Vazio icone={<FlaskConical size={20} />} titulo="Nenhum exame ainda" texto="Envie a foto ou o PDF do resultado." /> : (
        <ul className="divide-y divide-stone-100">
          {lista.map((x) => (
            <li key={x.id} className="flex items-start gap-3 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{x.titulo}</div>
                <div className="text-xs text-stone-500">{fmt(x.data, 'dd/MM/yyyy')}{x.enviado_por === 'prof' && ' · enviado pelo profissional'}</div>
                {x.notas && <p className="mt-1 whitespace-pre-wrap text-stone-700">{x.notas}</p>}
                {x.arquivo_id && <div className="mt-2"><VerArquivo item={x} titulo={x.titulo} /></div>}
              </div>
              {(papel === 'prof' || x.enviado_por === 'paciente') && <button className="btn-danger !p-1.5" onClick={() => excluir(x)} aria-label={`Excluir ${x.titulo}`}><Trash2 size={15} /></button>}
            </li>
          ))}
        </ul>
      )}
      <Modal aberto={novo} titulo="Novo exame" onFechar={fechar}><Formulario pacienteId={pacienteId} onFechar={fechar} onSalvo={carregar} /></Modal>
    </Secao>
  )
}

function Formulario({ pacienteId, onFechar, onSalvo }: { pacienteId: string; onFechar: () => void; onSalvo: () => void }) {
  const [titulo, setTitulo] = useState('')
  const [data, setData] = useState(hoje())
  const [notas, setNotas] = useState('')
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [salvando, setSalvando] = useState(false)
  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!arquivo && !notas.trim()) return toast('Envie o arquivo ou escreva o resultado.', true)
    setSalvando(true)
    try {
      const arquivo_id = arquivo ? await enviarArquivo(`/pacientes/${pacienteId}/arquivos`, arquivo) : null
      await api(`/pacientes/${pacienteId}/exames`, { method: 'POST', body: { titulo, data, notas: txt(notas), arquivo_id } })
      toast('Exame salvo'); onSalvo(); onFechar()
    } catch (err) { toastErro(err) } finally { setSalvando(false) }
  }
  return (
    <form onSubmit={salvar} className="grid gap-3 sm:grid-cols-2">
      <Campo label="Nome do exame"><input className="input" required maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Hemograma" /></Campo>
      <Campo label="Data"><input type="date" className="input" required max={hoje()} value={data} onChange={(e) => setData(e.target.value)} /></Campo>
      <CampoArquivo arquivo={arquivo} onChange={setArquivo} />
      <Campo label="Resultado ou observações" className="sm:col-span-2"><textarea rows={3} maxLength={4000} className="input" value={notas} onChange={(e) => setNotas(e.target.value)} /></Campo>
      <Botoes salvando={salvando} onCancelar={onFechar} />
    </form>
  )
}
// FLAVIO - 30/12/26 - fim
