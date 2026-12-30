// FLAVIO - 30/12/26 - início: bioimpedância — medidas, foto do laudo e evolução (arquivo novo)
import { useCallback, useState } from 'react'
import { Plus, Scale, Trash2 } from 'lucide-react'
import { api } from '../../lib/api'
import { enviarArquivo } from '../../lib/arquivos'
import { fmt, hoje } from '../../lib/datas'
import type { Medida } from '../../lib/types'
import { Campo, Modal, Spinner, Vazio, num, toast, toastErro, txt } from '../ui'
import { Botoes, CampoArquivo, GraficoLinha, Secao, VerArquivo, useLista } from './comum'

const CAMPOS = [
  ['peso', 'Peso', 'kg'], ['gordura_pct', 'Gordura', '%'], ['massa_muscular_kg', 'Massa muscular', 'kg'], ['agua_pct', 'Água', '%'],
  ['gordura_visceral', 'Gordura visceral', 'nível'], ['tmb_kcal', 'Metabolismo basal', 'kcal'], ['cintura_cm', 'Cintura', 'cm'], ['quadril_cm', 'Quadril', 'cm'],
] as const
type Chave = (typeof CAMPOS)[number][0]

export function Bioimpedancia({ pacienteId, papel }: { pacienteId: string; papel: 'prof' | 'paciente' }) {
  const { lista, carregar } = useLista<Medida>(`/pacientes/${pacienteId}/medidas`)
  const [novo, setNovo] = useState(false)
  const [escolhida, setEscolhida] = useState<Chave>('peso')
  const fechar = useCallback(() => setNovo(false), [])
  if (!lista) return <Spinner />

  const comValor = CAMPOS.filter(([k]) => lista.some((m) => m[k] != null))
  const [chave, rotulo, unidade] = comValor.find(([k]) => k === escolhida) ?? comValor[0] ?? CAMPOS[0]
  // lista vem da mais nova para a mais antiga; se houver duas no dia, vale a última
  const pontos = Object.entries(Object.fromEntries([...lista].reverse().filter((m) => m[chave] != null).map((m) => [m.data, m[chave]!])))
    .map(([data, valor]) => ({ data, valor })).sort((a, b) => a.data.localeCompare(b.data))

  async function excluir(m: Medida) {
    if (!confirm(`Excluir a medida de ${fmt(m.data, 'dd/MM/yyyy')}${m.arquivo_id ? ' e a foto dela' : ''}?`)) return
    try { await api(`/pacientes/${pacienteId}/medidas/${m.id}`, { method: 'DELETE' }); carregar() } catch (e) { toastErro(e) }
  }

  return (
    <div className="space-y-4">
      <Secao titulo="Bioimpedância" sub="Digite os números ou tire uma foto do resultado"
        acao={<button className="btn-primary" onClick={() => setNovo(true)}><Plus size={16} />Nova medida</button>}>
        {pontos.length === 0
          ? !lista.length && <Vazio icone={<Scale size={20} />} titulo="Nenhuma medida ainda" texto="Registre a primeira para acompanhar a evolução." />
          : <>
            <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
              {comValor.map(([k, l]) => (
                <button key={k} aria-pressed={k === chave} onClick={() => setEscolhida(k)}
                  className={`chip shrink-0 !px-3 !py-1.5 ${k === chave ? 'bg-sage-600 text-white' : 'bg-stone-100 text-stone-600'}`}>{l}</button>
              ))}
            </div>
            <GraficoLinha pontos={pontos} unidade={unidade} rotulo={rotulo} />
          </>}
      </Secao>

      {lista.length > 0 && (
        <Secao titulo="Histórico">
          <ul className="divide-y divide-stone-100">
            {lista.map((m) => (
              <li key={m.id} className="flex items-start gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{fmt(m.data, "d 'de' MMMM 'de' yyyy")}{m.enviado_por === 'prof' && <span className="chip ml-2 bg-sage-50 text-sage-700">profissional</span>}</div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-stone-600">
                    {CAMPOS.map(([k, l, u]) => m[k] != null && <span key={k}>{l}: <b className="tabular-nums">{m[k]!.toLocaleString('pt-BR')}</b> {u}</span>)}
                  </div>
                  {m.observacao && <p className="mt-1 whitespace-pre-wrap text-stone-500">{m.observacao}</p>}
                  {m.arquivo_id && <div className="mt-2"><VerArquivo item={m} titulo={`Bioimpedância de ${fmt(m.data, 'dd/MM/yyyy')}`} /></div>}
                </div>
                {(papel === 'prof' || m.enviado_por === 'paciente') && <button className="btn-danger !p-1.5" onClick={() => excluir(m)} aria-label="Excluir medida"><Trash2 size={15} /></button>}
              </li>
            ))}
          </ul>
        </Secao>
      )}
      <Modal aberto={novo} titulo="Nova medida" onFechar={fechar}>
        <Formulario pacienteId={pacienteId} onFechar={fechar} onSalvo={carregar} />
      </Modal>
    </div>
  )
}

function Formulario({ pacienteId, onFechar, onSalvo }: { pacienteId: string; onFechar: () => void; onSalvo: () => void }) {
  const [f, setF] = useState<Record<string, string>>({ data: hoje() })
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [salvando, setSalvando] = useState(false)
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((v) => ({ ...v, [k]: e.target.value }))

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!arquivo && !CAMPOS.some(([k]) => f[k]?.trim())) return toast('Preencha pelo menos uma medida ou envie a foto.', true)
    setSalvando(true)
    try {
      const arquivo_id = arquivo ? await enviarArquivo(`/pacientes/${pacienteId}/arquivos`, arquivo) : null
      await api(`/pacientes/${pacienteId}/medidas`, {
        method: 'POST', body: { data: f.data, observacao: txt(f.observacao ?? ''), arquivo_id, ...Object.fromEntries(CAMPOS.map(([k]) => [k, num(f[k] ?? '')])) },
      })
      toast('Medida salva'); onSalvo(); onFechar()
    } catch (err) { toastErro(err) } finally { setSalvando(false) }
  }
  return (
    <form onSubmit={salvar} className="grid gap-3 sm:grid-cols-2">
      <CampoArquivo arquivo={arquivo} onChange={setArquivo} />
      <p className="text-xs text-stone-500 sm:col-span-2">A foto fica guardada junto da medida. Digite os números para eles entrarem no gráfico.</p>
      <Campo label="Data"><input type="date" className="input" max={hoje()} required value={f.data} onChange={set('data')} /></Campo>
      {CAMPOS.map(([k, l, u]) => <Campo key={k} label={`${l} (${u})`}><input inputMode="decimal" className="input" value={f[k] ?? ''} onChange={set(k)} /></Campo>)}
      <Campo label="Observação" className="sm:col-span-2"><textarea rows={2} maxLength={1000} className="input" value={f.observacao ?? ''} onChange={set('observacao')} /></Campo>
      <Botoes salvando={salvando} onCancelar={onFechar} />
    </form>
  )
}
// FLAVIO - 30/12/26 - fim
