// FLAVIO - 30/12/26 - início: receitas e materiais (arquivo novo)
// pacienteId = o que aquele cliente vê · sem pacienteId = tudo o que o profissional publicou
import { useCallback, useState } from 'react'
import { BookOpen, ChefHat, ExternalLink, FileText, Plus, Trash2 } from 'lucide-react'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { enviarArquivo } from '../../lib/arquivos'
import type { ItemBiblioteca, Paciente } from '../../lib/types'
import { Campo, Modal, Spinner, Vazio, toast, toastErro, txt } from '../ui'
import { Botoes, CampoArquivo, Secao, VerArquivo, useLista } from './comum'

export function Biblioteca({ pacienteId, gestor, pacientes }: { pacienteId?: string; gestor: boolean; pacientes?: Paciente[] }) {
  const { lista, carregar } = useLista<ItemBiblioteca>(pacienteId ? `/biblioteca?paciente=${pacienteId}` : '/biblioteca')
  const { profissional } = useAuth()
  // em conjunto, cada profissional só apaga o que ele mesmo publicou
  const meu = (x: ItemBiblioteca) => !x.profissional_id || x.profissional_id === profissional?.id
  const [filtro, setFiltro] = useState<'todos' | 'receita' | 'material'>('todos')
  const [novo, setNovo] = useState(false)
  const fechar = useCallback(() => setNovo(false), [])
  if (!lista) return <Spinner />
  const itens = lista.filter((x) => filtro === 'todos' || x.tipo === filtro)

  async function excluir(x: ItemBiblioteca) {
    if (!confirm(`Excluir "${x.titulo}"${!x.paciente_id ? ' para todos os clientes' : ''}?`)) return
    try { await api(`/biblioteca/${x.id}`, { method: 'DELETE' }); carregar() } catch (e) { toastErro(e) }
  }
  return (
    <Secao titulo="Receitas e materiais" acao={gestor && <button className="btn-primary" onClick={() => setNovo(true)}><Plus size={16} />Publicar</button>}>
      <div className="mb-3 flex gap-1.5">
        {([['todos', 'Todos'], ['receita', 'Receitas'], ['material', 'Materiais']] as const).map(([id, l]) => (
          <button key={id} aria-pressed={filtro === id} onClick={() => setFiltro(id)} className={`chip !px-3 !py-1.5 ${filtro === id ? 'bg-sage-600 text-white' : 'bg-stone-100 text-stone-600'}`}>{l}</button>
        ))}
      </div>
      {!itens.length ? <Vazio icone={<BookOpen size={20} />} titulo="Nada publicado ainda" texto={gestor ? 'Publique receitas, guias em PDF, fotos ou links.' : 'O que o profissional publicar aparecerá aqui.'} /> : (
        <ul className="space-y-3">
          {itens.map((x) => (
            <li key={x.id} className="rounded-xl border border-stone-200 p-3 text-sm">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 text-sage-600">{x.tipo === 'receita' ? <ChefHat size={17} /> : <FileText size={17} />}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{x.titulo}</div>
                  {gestor && x.paciente_nome && <div className="text-xs text-stone-500">só para {x.paciente_nome}</div>}
                </div>
                {gestor && meu(x) && <button className="btn-danger !p-1.5" onClick={() => excluir(x)} aria-label={`Excluir ${x.titulo}`}><Trash2 size={14} /></button>}
              </div>
              {x.texto && <p className="mt-2 whitespace-pre-wrap text-stone-700">{x.texto}</p>}
              {(x.link || x.arquivo_id) && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <VerArquivo item={x} titulo={x.titulo} />
                  {x.link && <a className="btn-outline !px-2.5 !py-1 text-xs" href={x.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} />Abrir link</a>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Modal aberto={novo} titulo="Publicar" onFechar={fechar}>
        <Formulario pacienteId={pacienteId} pacientes={pacientes} onFechar={fechar} onSalvo={carregar} />
      </Modal>
    </Secao>
  )
}

function Formulario({ pacienteId, pacientes, onFechar, onSalvo }: { pacienteId?: string; pacientes?: Paciente[]; onFechar: () => void; onSalvo: () => void }) {
  const [f, setF] = useState({ tipo: 'receita', titulo: '', texto: '', link: '', paciente_id: pacienteId ?? '' })
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [salvando, setSalvando] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((v) => ({ ...v, [k]: e.target.value }))
  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!f.texto.trim() && !f.link.trim() && !arquivo) return toast('Escreva um texto, informe um link ou envie um arquivo.', true)
    setSalvando(true)
    try {
      const arquivo_id = arquivo ? await enviarArquivo('/biblioteca/arquivos', arquivo) : null
      await api('/biblioteca', { method: 'POST', body: { ...f, texto: txt(f.texto), link: txt(f.link), paciente_id: f.paciente_id || null, arquivo_id } })
      toast('Publicado'); onSalvo(); onFechar()
    } catch (err) { toastErro(err) } finally { setSalvando(false) }
  }
  return (
    <form onSubmit={salvar} className="grid gap-3 sm:grid-cols-2">
      <Campo label="Tipo"><select className="input" value={f.tipo} onChange={set('tipo')}><option value="receita">Receita</option><option value="material">Material</option></select></Campo>
      {pacientes && (
        <Campo label="Quem vê"><select className="input" value={f.paciente_id} onChange={set('paciente_id')}>
          <option value="">Todos os meus clientes</option>
          {pacientes.map((p) => <option key={p.id} value={p.id}>Só {p.nome}</option>)}
        </select></Campo>
      )}
      <Campo label="Título" className="sm:col-span-2"><input className="input" required maxLength={120} value={f.titulo} onChange={set('titulo')} /></Campo>
      <Campo label={f.tipo === 'receita' ? 'Ingredientes e preparo' : 'Texto'} className="sm:col-span-2"><textarea rows={6} maxLength={20000} className="input" value={f.texto} onChange={set('texto')} /></Campo>
      <Campo label="Link (opcional)" className="sm:col-span-2"><input type="url" className="input" maxLength={500} value={f.link} onChange={set('link')} placeholder="https://…" /></Campo>
      <CampoArquivo arquivo={arquivo} onChange={setArquivo} />
      <Botoes salvando={salvando} onCancelar={onFechar} rotulo="Publicar" />
    </form>
  )
}
// FLAVIO - 30/12/26 - fim
