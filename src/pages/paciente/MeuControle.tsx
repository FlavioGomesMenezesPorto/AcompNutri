import { useEffect, useRef, useState } from 'react'
import { LogOut, CalendarDays, ListChecks, FileText, Check, ChevronLeft, ChevronRight, Plus, Pencil, Bell, FileDown, Loader2 } from 'lucide-react'
import { addDays, parseISO, startOfWeek } from 'date-fns'
import { useAuth } from '../../lib/auth'
import { api } from '../../lib/api'
import { hoje, mesKey, fmt, ymd, habitoAtivoEm } from '../../lib/datas'
import { useHabitosMes } from '../../lib/habitos'
import type { Compromisso, Habito, Humor, StatusRegistro } from '../../lib/types'
import { HUMORES } from '../../lib/types'
import { useDiarioMes } from '../../lib/diario'
import { gerarPdfDia } from '../../lib/relatorio'
import { sincronizarLembretes } from '../../lib/lembretes'
import { ehApp } from '../../lib/nativo'
import { Lembretes } from '../../components/Lembretes'
import { Avatar, Spinner, Vazio, toastErro } from '../../components/ui'
import { Marca } from '../../components/Layout'
import { BotaoInstalar } from '../../components/InstalarApp'
import { MesPicker } from '../../components/MesPicker'
import { GradeHabitos, Legenda } from '../../components/GradeHabitos'
import { ResumoMes } from '../../components/ResumoMes'
import { HabitoModal } from '../../components/HabitoModal'
import { ItemAgenda } from '../prof/Agenda'
// FLAVIO - 30/12/26 - início
import { Link } from 'react-router-dom'
import { ArrowLeft, LayoutGrid, ShieldCheck, Trash2, UserCog } from 'lucide-react'
import { AreaSaude, CartaoPlano, ICONES } from '../../components/saude/AreaSaude'
import { Equipe } from '../../components/saude/Equipe'
import { useNaoLidas } from '../../components/saude/Chat'
import { PacienteModal } from '../../components/PacienteModal'
import { MODULOS, type Modulo } from '../../lib/types'
// FLAVIO - 30/12/26 - fim

/** Tela do paciente/aluno: marca os hábitos, escreve observações e vê o resumo compartilhado. */
export default function MeuControle() {
  const { pacientes, user, sair } = useAuth()
  const [idx, setIdx] = useState(0)
  const paciente = pacientes[idx]!
  const [mes, setMes] = useState(new Date())
  // FLAVIO - 30/12/26 - início
  const [aba, setAba] = useState<'hoje' | 'mes' | 'resumo' | 'lembretes' | 'mais'>('hoje')
  const { assinatura, admin, recarregar } = useAuth()
  const [modulo, setModulo] = useState<Modulo | null>(null) // área aberta dentro de "Mais"
  const [meusDados, setMeusDados] = useState(false)
  const sozinho = !paciente.profissional_id
  // sem profissional não há com quem conversar; com profissional, ele escolhe o que aparece
  const modulos = (Object.keys(MODULOS) as Modulo[]).filter((m) => !paciente.modulos_ocultos.includes(m) && !(sozinho && m === 'chat'))
  const naoLidas = useNaoLidas(pacientes.some((p) => p.profissional_id))

  async function excluirTudo() {
    if (!confirm('Excluir o seu cadastro e TODO o histórico (hábitos, medidas, fotos, exames, dieta e treinos)? Isso não pode ser desfeito.')) return
    try { await api(`/pacientes/${paciente.id}`, { method: 'DELETE' }); await recarregar() } catch (e) { toastErro(e) }
  }
  // FLAVIO - 30/12/26 - fim
  const prof = paciente.profissional ?? null
  const [consultas, setConsultas] = useState<Compromisso[]>([])
  const { habitos, registros, carregando, carregar, alternar, definir } = useHabitosMes(paciente.id, mes)
  const [modal, setModal] = useState<{ habito: Habito | null } | null>(null)
  const diario = useDiarioMes(paciente.id, mes)

  // reagenda os lembretes salvos neste celular (ex.: depois de atualizar o app)
  useEffect(() => { sincronizarLembretes() }, [])

  useEffect(() => {
    api<Compromisso[]>(`/pacientes/${paciente.id}/compromissos`, { query: { futuros: 1, limite: 3 } })
      .then(setConsultas).catch(() => setConsultas([]))
  }, [paciente.id])

  // dia que o paciente está marcando (hoje ou um dia anterior que ficou para trás)
  const hj = hoje()
  const [dia, setDia] = useState(hj)
  const irParaDia = (d: string) => {
    if (d > hj) return
    setDia(d)
    if (mesKey(parseISO(d)) !== mesKey(mes)) setMes(parseISO(d)) // carrega os hábitos daquele mês
  }
  const doDia = habitos.filter((h) => habitoAtivoEm(h, dia))
  const feitosNoDia = doDia.filter((h) => registros[`${h.id}|${dia}`] === 'ok').length
  const mesDoDiaCarregado = mesKey(parseISO(dia)) === mesKey(mes)
  const rotuloDia = dia === hj ? 'Hoje' : dia === ymd(addDays(new Date(), -1)) ? 'Ontem' : fmt(dia, 'EEEE')

  // semana do dia escolhido, com a situação de cada dia (só do mês carregado)
  const semana = Array.from({ length: 7 }, (_, i) => ymd(addDays(startOfWeek(parseISO(dia), { weekStartsOn: 1 }), i)))
  const situacao = (d: string) => {
    if (d > hj || mesKey(parseISO(d)) !== mesKey(mes)) return 'fora'
    const hs = habitos.filter((h) => habitoAtivoEm(h, d))
    if (!hs.length) return 'fora'
    const marcados = hs.filter((h) => registros[`${h.id}|${d}`]).length
    return marcados === hs.length ? 'completo' : marcados ? 'parcial' : 'vazio'
  }

  return (
    <div className="min-h-screen">
      <header className="no-print safe-top sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Marca />
          <div className="flex items-center gap-2">
            <BotaoInstalar variante="icone" />
            <Avatar nome={paciente.nome} url={user?.user_metadata?.avatar_url as string | undefined} size={30} />
            <button className="btn-ghost !p-1.5" onClick={sair} aria-label="Sair"><LogOut size={17} /></button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-[calc(4rem+env(safe-area-inset-bottom))] pt-5">
        <div className="no-print">
          <h1 className="text-2xl font-semibold tracking-tight">Olá, {paciente.nome.split(' ')[0]}!</h1>
          <p className="text-sm text-stone-500">{prof ? `Acompanhamento com ${prof.nome}` : 'Seu controle de hábitos'}</p>
          {pacientes.length > 1 && (
            <select className="input mt-2 max-w-xs" value={idx} onChange={(e) => { setIdx(Number(e.target.value)); setModulo(null) /* FLAVIO - 30/12/26 */ }}>
              {pacientes.map((p, i) => <option key={p.id} value={i}>Acompanhamento {i + 1}</option>)}
            </select>
          )}
        </div>

        <div className="no-print my-5 flex gap-1 rounded-xl bg-stone-100 p-1">
          {([['hoje', 'Hoje', ListChecks], ['mes', 'Meu mês', CalendarDays], ['resumo', 'Resumo', FileText], ['lembretes', 'Lembretes', Bell], ['mais', 'Mais', LayoutGrid]] as const) /* FLAVIO - 30/12/26: aba Mais */.map(([id, label, I]) => (
            <button key={id} onClick={() => { setAba(id); setModulo(null); if (id === 'hoje') { setDia(hj); setMes(new Date()) } }}
              className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-[13px] font-medium transition sm:text-sm ${aba === id ? 'bg-white text-sage-800 shadow-sm' : 'text-stone-500'}`}>
              <I size={15} className="hidden shrink-0 min-[420px]:block" /><span className="truncate">{label}</span>
              {id === 'mais' && naoLidas > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-nao" aria-label="mensagem não lida" />}{/* FLAVIO - 30/12/26 */}
            </button>
          ))}
        </div>

        {/* FLAVIO - 30/12/26 - início */}
        {!!paciente.convites && aba !== 'mais' && (
          <button onClick={() => { setAba('mais'); setModulo(null) }} className="no-print mb-4 w-full rounded-lg bg-amber-50 p-3 text-left text-sm text-amber-800">
            Outro profissional quer acompanhar você. <b>Ver pedido</b>
          </button>
        )}
        {aba === 'mais' ? (modulo && modulos.includes(modulo) ? (
          <div>
            <button className="btn-ghost mb-3" onClick={() => setModulo(null)}><ArrowLeft size={15} />Voltar</button>
            <AreaSaude key={paciente.id} modulo={modulo} paciente={paciente} papel="paciente" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {modulos.map((m) => {
                const I = ICONES[m]
                return (
                  <button key={m} onClick={() => setModulo(m)} className="card relative flex flex-col items-start gap-2 p-4 text-left font-medium transition hover:border-sage-400">
                    <span className="rounded-lg bg-sage-100 p-2 text-sage-700"><I size={20} /></span>{MODULOS[m]}
                    {m === 'chat' && naoLidas > 0 && <span className="chip absolute right-3 top-3 bg-nao text-white">{naoLidas}</span>}
                  </button>
                )
              })}
            </div>
            {!sozinho && <Equipe key={paciente.id} pacienteId={paciente.id} papel="paciente" onMudou={recarregar} />}
            {assinatura && <CartaoPlano a={assinatura} />}
            {sozinho && (
              <div className="grid gap-2 sm:grid-cols-2">
                <button className="btn-outline" onClick={() => setMeusDados(true)}><UserCog size={16} />Meus dados</button>
                <button className="btn-danger" onClick={excluirTudo}><Trash2 size={16} />Excluir meu cadastro</button>
              </div>
            )}
            {admin && <Link to="/admin" className="btn-outline w-full"><ShieldCheck size={16} />Administração do app</Link>}
          </div>
        )) :
        /* FLAVIO - 30/12/26 - fim */ aba === 'lembretes' ? <Lembretes /> : carregando && !habitos.length ? <Spinner /> : aba === 'hoje' ? (
          <div className="space-y-5">
            <div className="card p-4">
              {/* navegação entre os dias */}
              <div className="mb-3 flex items-center gap-2">
                <button className="btn-ghost !p-2" onClick={() => irParaDia(ymd(addDays(parseISO(dia), -1)))} aria-label="Dia anterior"><ChevronLeft size={18} /></button>
                <div className="min-w-0 flex-1 text-center">
                  <h2 className="font-semibold capitalize">{rotuloDia}</h2>
                  <div className="text-xs capitalize text-stone-500">{fmt(dia, "d 'de' MMMM")}</div>
                </div>
                <button className="btn-ghost !p-2 disabled:opacity-30" disabled={dia >= hj} onClick={() => irParaDia(ymd(addDays(parseISO(dia), 1)))} aria-label="Próximo dia"><ChevronRight size={18} /></button>
              </div>

              {/* semana: verde = tudo marcado, amarelo = faltou algo, vermelho = nada marcado */}
              <div className="mb-4 grid grid-cols-7 gap-1">
                {semana.map((d) => {
                  const s = situacao(d)
                  return (
                    <button key={d} disabled={d > hj} onClick={() => irParaDia(d)}
                      className={`flex flex-col items-center rounded-lg py-1.5 text-xs transition disabled:opacity-30 ${d === dia ? 'bg-sage-600 text-white' : 'hover:bg-stone-100'}`}>
                      <span className="capitalize">{fmt(d, 'EEEEEE')}</span>
                      <span className="font-semibold tabular-nums">{d.slice(8)}</span>
                      <span className={`mt-0.5 h-1.5 w-1.5 rounded-full ${s === 'completo' ? 'bg-ok' : s === 'parcial' ? 'bg-amber-400' : s === 'vazio' ? 'bg-nao' : 'bg-transparent'}`} />
                    </button>
                  )
                })}
              </div>

              {!mesDoDiaCarregado || carregando ? <Spinner /> : doDia.length === 0 ? (
                <Vazio icone={<ListChecks />} titulo="Nenhum hábito neste dia"
                  texto="Adicione o que você quer acompanhar: dieta, água, treino, sono… Seu nutricionista também pode cadastrar." />
              ) : (
                <>
                  <div className="mb-2 text-right text-xs text-stone-500">{feitosNoDia}/{doDia.length} consegui</div>
                  <ul className="space-y-2">
                    {doDia.map((h) => {
                      const s = registros[`${h.id}|${dia}`]
                      return (
                        <li key={h.id} className="flex items-center gap-3 rounded-xl border border-stone-200 p-3">
                          <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: h.cor }} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 font-medium">
                              <span className="truncate">{h.nome}</span>
                              {h.criado_pelo_paciente && (
                                <button className="shrink-0 p-1 text-stone-400 hover:text-stone-700" onClick={() => setModal({ habito: h })} aria-label={`Editar ${h.nome}`}><Pencil size={13} /></button>
                              )}
                            </div>
                            {h.meta && <div className="truncate text-xs text-stone-500">{h.meta}</div>}
                          </div>
                          <BotaoStatus ativo={s === 'ok'} tipo="ok" onClick={() => definir(h.id, dia, s === 'ok' ? undefined : 'ok')} />
                          <BotaoStatus ativo={s === 'nao'} tipo="nao" onClick={() => definir(h.id, dia, s === 'nao' ? undefined : 'nao')} />
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}
              <button className="btn-outline mt-3 w-full" onClick={() => setModal({ habito: null })}><Plus size={15} />Adicionar hábito</button>
              {dia !== hj && <button className="btn-ghost mt-1 w-full text-sm" onClick={() => irParaDia(hj)}>Voltar para hoje</button>}
            </div>
            {mesDoDiaCarregado && diario.carregado && (
              <DiarioDia key={dia} data={dia} rotulo={rotuloDia} inicial={diario.dias[dia] ?? null} onSalvar={diario.salvar}
                pdf={{ paciente: paciente.nome, profissional: prof?.nome, habitos, registros }} />
            )}
            {consultas.length > 0 && (
              <div className="card p-4">
                <h2 className="mb-3 font-semibold">Próximas consultas</h2>
                <ul className="space-y-2">{consultas.map((c) => <ItemAgenda key={c.id} c={c} mostrarData />)}</ul>
              </div>
            )}
          </div>
        ) : aba === 'mes' ? (
          <div className="space-y-3">
            <MesPicker mes={mes} onChange={setMes} />
            <p className="text-xs text-stone-500">Toque num quadrinho para marcar: vazio → ✓ consegui → ✗ não consegui.</p>
            {habitos.length === 0 ? <div className="card"><Vazio icone={<CalendarDays />} titulo="Sem hábitos neste mês" /></div> : <>
              <GradeHabitos mes={mes} habitos={habitos} registros={registros} onAlternar={alternar} />
              <Legenda />
            </>}
            <Observacoes pacienteId={paciente.id} mes={mes} />
          </div>
        ) : (
          <div className="space-y-4">
            <MesPicker mes={mes} onChange={setMes} />
            <ResumoMes paciente={paciente} mes={mes} habitos={habitos} registros={registros} editavel={false} nomeProfissional={prof?.nome} />
          </div>
        )}
        <p className="no-print mt-10 text-center font-script text-lg text-sage-600">Pequenas ações constroem grandes transformações</p>
      </main>
      <HabitoModal aberto={!!modal} onFechar={() => setModal(null)} pacienteId={paciente.id} habito={modal?.habito ?? null}
        proximaOrdem={habitos.length} onSalvo={carregar} />
      {/* FLAVIO - 30/12/26 - início */}
      <PacienteModal autonomo aberto={meusDados} onFechar={() => setMeusDados(false)} paciente={paciente} onSalvo={recarregar} />
      {/* FLAVIO - 30/12/26 - fim */}
    </div>
  )
}

function BotaoStatus({ ativo, tipo, onClick }: { ativo: boolean; tipo: 'ok' | 'nao'; onClick: () => void }) {
  const ok = tipo === 'ok'
  return (
    <button onClick={onClick} aria-label={ok ? 'Consegui' : 'Não consegui'} aria-pressed={ativo}
      className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 text-lg font-bold transition ${ativo ? (ok ? 'border-ok bg-ok text-white' : 'border-nao bg-nao text-white') : ok ? 'border-stone-200 text-stone-300 hover:border-ok hover:text-ok' : 'border-stone-200 text-stone-300 hover:border-nao hover:text-nao'}`}>
      {ok ? <Check size={20} strokeWidth={3} /> : '✕'}
    </button>
  )
}

function Observacoes({ pacienteId, mes }: { pacienteId: string; mes: Date }) {
  const chave = mesKey(mes)
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<'' | 'salvando' | 'salvo'>('')
  const timer = useRef<number>()

  useEffect(() => {
    setTexto(''); setEstado('')
    api<{ texto: string }>(`/pacientes/${pacienteId}/observacoes`, { query: { mes: chave } }).then((o) => setTexto(o.texto)).catch(toastErro)
  }, [pacienteId, chave])

  function mudar(v: string) {
    setTexto(v); setEstado('salvando')
    clearTimeout(timer.current)
    timer.current = window.setTimeout(async () => {
      try {
        await api(`/pacientes/${pacienteId}/observacoes`, { method: 'PUT', query: { mes: chave }, body: { texto: v } })
        setEstado('salvo')
      } catch (e) { toastErro(e); setEstado('') }
    }, 800)
  }

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">Observações do mês</h2>
        <span className="text-xs text-stone-400">{estado === 'salvando' ? 'Salvando…' : estado === 'salvo' ? 'Salvo ✓' : ''}</span>
      </div>
      <textarea rows={4} maxLength={4000} className="input" value={texto} onChange={(e) => mudar(e.target.value)}
        placeholder="Como foi? Dificuldades, dias especiais, sintomas, o que quiser contar ao seu nutricionista…" />
    </div>
  )
}

/** "Como foi o seu dia?": humor + observação do dia (salva sozinho) e o PDF do dia. */
function DiarioDia({ data, rotulo, inicial, onSalvar, pdf }: {
  data: string
  rotulo: string
  inicial: { humor: Humor | null; texto: string } | null
  onSalvar: (data: string, humor: Humor | null, texto: string) => Promise<void>
  pdf: { paciente: string; profissional?: string; habitos: Habito[]; registros: Record<string, StatusRegistro> }
}) {
  const [humor, setHumor] = useState<Humor | null>(inicial?.humor ?? null)
  const [texto, setTexto] = useState(inicial?.texto ?? '')
  const [estado, setEstado] = useState<'' | 'salvando' | 'salvo'>('')
  const [gerando, setGerando] = useState(false)
  const timer = useRef<number>()
  const ultimo = useRef({ humor, texto })

  function agendar(h: Humor | null, t: string, espera: number) {
    ultimo.current = { humor: h, texto: t }
    setEstado('salvando')
    clearTimeout(timer.current)
    timer.current = window.setTimeout(async () => {
      timer.current = undefined
      try { await onSalvar(data, h, t); setEstado('salvo') } catch (e) { toastErro(e); setEstado('') }
    }, espera)
  }
  // ao trocar de dia ou sair da tela, grava o que ainda estava esperando
  useEffect(() => () => {
    if (timer.current) { clearTimeout(timer.current); onSalvar(data, ultimo.current.humor, ultimo.current.texto).catch(() => {}) }
  }, [data, onSalvar])

  async function baixarPdf() {
    setGerando(true)
    try {
      await gerarPdfDia({ ...pdf, data, dia: { data, humor, texto } })
    } catch (e) {
      if (!/cancel/i.test(String((e as Error)?.message ?? e))) toastErro(e)
    } finally { setGerando(false) }
  }

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold">{rotulo === 'Hoje' ? 'Como foi o seu dia?' : `Como foi ${rotulo === 'Ontem' ? 'ontem' : 'esse dia'}?`}</h2>
        <span className="text-xs text-stone-400">{estado === 'salvando' ? 'Salvando…' : estado === 'salvo' ? 'Salvo ✓' : ''}</span>
      </div>
      <div className="mb-3 grid grid-cols-4 gap-1.5">
        {(Object.entries(HUMORES) as [Humor, (typeof HUMORES)[Humor]][]).map(([id, h]) => (
          <button key={id} aria-pressed={humor === id}
            onClick={() => { const n = humor === id ? null : id; setHumor(n); agendar(n, texto, 0) }}
            className={`flex flex-col items-center rounded-xl border-2 py-2 text-xs font-medium transition ${humor === id ? '' : 'border-stone-200 text-stone-500 hover:bg-stone-50'}`}
            style={humor === id ? { borderColor: h.cor, background: h.cor + '14', color: h.cor } : undefined}>
            <span className="text-xl leading-none">{h.emoji}</span>{h.label}
          </button>
        ))}
      </div>
      <textarea rows={3} maxLength={2000} className="input" value={texto}
        onChange={(e) => { setTexto(e.target.value); agendar(humor, e.target.value, 800) }}
        placeholder="Resumo do dia: o que comeu fora do plano, como se sentiu, treino, sono, sintomas…" />
      <button className="btn-ghost mt-2 w-full text-sm" disabled={gerando} onClick={baixarPdf}>
        {gerando ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />}
        {ehApp ? 'Gerar PDF deste dia' : 'Baixar PDF deste dia'}
      </button>
    </div>
  )
}
