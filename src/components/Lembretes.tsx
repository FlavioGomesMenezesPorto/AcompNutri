import { useEffect, useState } from 'react'
import { Bell, BellOff, BellRing, Droplets, Plus, Trash2, UtensilsCrossed, Smartphone, AlarmClock } from 'lucide-react'
import { ehApp } from '../lib/nativo'
import {
  INTERVALOS_AGUA, abrirAjusteHorarioExato, aplicarLembretes, clonar, diagnostico, explicarErro, testarNotificacao, horarioExatoPermitido, horariosAgua, lerConfig,
  pedirPermissao, salvarConfig, totalPorDia, verificarPermissao, type ConfigLembretes, type Permissao,
} from '../lib/lembretes'
import { toast } from './ui'

const rotuloIntervalo = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h${m % 60}` : `${m / 60}h`)

/** Tela de lembretes do paciente: horários das refeições e da água. */
export function Lembretes() {
  const [c, setC] = useState<ConfigLembretes>(lerConfig)
  const [permissao, setPermissao] = useState<Permissao | null>(null)
  const [exato, setExato] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [alterado, setAlterado] = useState(false)
  const [diag, setDiag] = useState<string[] | null>(null)
  const [testando, setTestando] = useState(false)

  async function testar() {
    setTestando(true)
    try {
      await testarNotificacao()
      toast('Notificação de teste chega em 5 segundos. Pode até fechar o app.')
    } catch (e) {
      console.error(e)
      toast(explicarErro(e), true)
    } finally {
      setDiag(await diagnostico().catch((e) => ['Erro no diagnóstico: ' + explicarErro(e)]))
      setTestando(false)
    }
  }

  useEffect(() => {
    verificarPermissao().then(setPermissao).catch(() => setPermissao('indisponivel'))
    horarioExatoPermitido().then(setExato)
    // ao voltar das configurações do Android, confere de novo
    const f = () => { if (document.visibilityState === 'visible') { verificarPermissao().then(setPermissao); horarioExatoPermitido().then(setExato) } }
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [])

  const mudar = (f: (c: ConfigLembretes) => ConfigLembretes) => { setC((atual) => f(clonar(atual))); setAlterado(true) }
  const total = totalPorDia(c)
  const aguas = horariosAgua(c.agua)

  async function salvar() {
    setSalvando(true)
    // os horários ficam gravados mesmo se o Android recusar o agendamento
    salvarConfig(c)
    setAlterado(false)
    try {
      let p = permissao ?? await verificarPermissao()
      if (p === 'sem-plugin') {
        toast('Horários salvos. Para eles tocarem, instale a versão mais nova do app AcompNutri.', true)
      } else if (ehApp && total > 0 && p !== 'concedida') {
        p = await pedirPermissao()
        if (p !== 'concedida') toast('Horários salvos, mas o Android bloqueou as notificações. Libere nas configurações do app.', true)
      }
      setPermissao(p)
      if (p !== 'sem-plugin' && (!ehApp || total === 0 || p === 'concedida')) {
        await aplicarLembretes(c)
        toast(total ? `${total} lembrete${total === 1 ? '' : 's'} por dia ativado${total === 1 ? '' : 's'}` : 'Lembretes desligados')
      }
    } catch (e) {
      console.error(e)
      toast('Horários salvos, mas: ' + explicarErro(e), true)
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="space-y-4">
      {!ehApp && (
        <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <Smartphone size={18} className="mt-0.5 shrink-0" />
          <p>Os lembretes tocam no <b>app AcompNutri do celular (Android)</b>, mesmo com o app fechado. Pelo site você pode montar os horários, mas eles só valem no aparelho onde forem salvos.</p>
        </div>
      )}
      {permissao === 'sem-plugin' && (
        <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <Smartphone size={18} className="mt-0.5 shrink-0" />
          <p>Esta versão do app ainda não tem lembretes. Você pode montar os horários, mas eles só vão tocar depois de instalar a <b>versão mais nova do AcompNutri</b>.</p>
        </div>
      )}
      {ehApp && permissao === 'negada' && (
        <div className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
          <BellOff size={18} className="mt-0.5 shrink-0" />
          <p>As notificações do AcompNutri estão bloqueadas. Abra <b>Configurações → Apps → AcompNutri → Notificações</b> e permita.</p>
        </div>
      )}
      {ehApp && permissao === 'concedida' && total > 0 && !exato && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white p-3 text-sm text-stone-700">
          <AlarmClock size={18} className="shrink-0 text-sage-600" />
          <p className="min-w-0 flex-1">Para os lembretes tocarem no minuto certo, permita “Alarmes e lembretes”.</p>
          <button className="btn-outline" onClick={abrirAjusteHorarioExato}>Permitir</button>
        </div>
      )}

      {/* refeições */}
      <div className="card p-4">
        <div className="mb-1 flex items-center gap-2">
          <UtensilsCrossed size={17} className="text-sage-600" />
          <h2 className="font-semibold">Horários da dieta</h2>
        </div>
        <p className="mb-3 text-xs text-stone-500">Ligue as refeições que quer lembrar e ajuste o horário de cada uma.</p>
        <ul className="space-y-2">
          {c.refeicoes.map((r, i) => (
            <li key={r.id} className={`flex items-center gap-1.5 rounded-xl border py-2 pl-2 pr-1 ${r.ativo ? 'border-sage-300 bg-sage-50/50' : 'border-stone-200'}`}>
              <Chave ligado={r.ativo} onClick={() => mudar((x) => { x.refeicoes[i]!.ativo = !r.ativo; return x })} rotulo={r.nome} />
              <input className="input min-w-0 flex-1 !border-transparent !bg-transparent !px-1" value={r.nome} maxLength={40}
                onChange={(e) => mudar((x) => { x.refeicoes[i]!.nome = e.target.value; return x })} aria-label="Nome da refeição" />
              <input type="time" className="input !w-[5.5rem] shrink-0 !px-2 tabular-nums [&::-webkit-calendar-picker-indicator]:hidden" value={r.hora} required
                onChange={(e) => e.target.value && mudar((x) => { x.refeicoes[i]!.hora = e.target.value; x.refeicoes[i]!.ativo = true; return x })} aria-label={`Horário de ${r.nome}`} />
              <button className="btn-ghost shrink-0 !p-1.5 text-stone-400" aria-label={`Remover ${r.nome}`}
                onClick={() => mudar((x) => { x.refeicoes.splice(i, 1); return x })}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
        {c.refeicoes.length < 12 && (
          <button className="btn-outline mt-3 w-full"
            onClick={() => mudar((x) => { x.refeicoes.push({ id: crypto.randomUUID(), nome: 'Ceia', hora: '21:30', ativo: true }); return x })}>
            <Plus size={15} />Adicionar refeição
          </button>
        )}
      </div>

      {/* água */}
      <div className="card p-4">
        <div className="mb-1 flex items-center gap-2">
          <Droplets size={17} className="text-sky-600" />
          <h2 className="flex-1 font-semibold">Beber água</h2>
          <Chave ligado={c.agua.ativo} onClick={() => mudar((x) => { x.agua.ativo = !x.agua.ativo; return x })} rotulo="lembrete de água" />
        </div>
        <p className="mb-3 text-xs text-stone-500">Um lembrete a cada intervalo, dentro do horário que você escolher.</p>
        <div className={c.agua.ativo ? '' : 'pointer-events-none opacity-50'}>
          <span className="label">De quanto em quanto tempo</span>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {INTERVALOS_AGUA.map((m) => (
              <button key={m} onClick={() => mudar((x) => { x.agua.intervaloMin = m; return x })}
                className={`chip !px-3 !py-1.5 !text-sm ${c.agua.intervaloMin === m ? 'bg-sky-600 text-white' : 'bg-stone-100 text-stone-600'}`}>
                {rotuloIntervalo(m)}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label><span className="label">Começar às</span>
              <input type="time" className="input tabular-nums" value={c.agua.inicio} onChange={(e) => e.target.value && mudar((x) => { x.agua.inicio = e.target.value; return x })} /></label>
            <label><span className="label">Parar às</span>
              <input type="time" className="input tabular-nums" value={c.agua.fim} onChange={(e) => e.target.value && mudar((x) => { x.agua.fim = e.target.value; return x })} /></label>
          </div>
          <p className="mt-2 text-xs text-stone-500">
            {aguas.length
              ? <>{aguas.length} lembretes por dia: {aguas.slice(0, 8).join(', ')}{aguas.length > 8 ? '…' : ''}</>
              : <span className="text-nao">O horário de parar tem que ser depois do horário de começar.</span>}
          </p>
        </div>
      </div>

      {/* teste + diagnóstico: para descobrir por que um lembrete não toca */}
      <div className="card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-sm text-stone-600">Não está recebendo? Faça um teste: chega uma notificação em 5 segundos.</p>
          <button className="btn-outline" disabled={testando} onClick={testar}><BellRing size={15} />{testando ? 'Testando…' : 'Testar agora'}</button>
        </div>
        {diag && <ul className="mt-3 space-y-1 rounded-lg bg-stone-50 p-3 text-xs text-stone-700">{diag.map((l) => <li key={l}>{l}</li>)}</ul>}
      </div>

      <div className="sticky bottom-[calc(0.75rem+env(safe-area-inset-bottom))] flex items-center gap-3 rounded-xl border border-stone-200 bg-white/95 p-3 shadow-lg backdrop-blur">
        <Bell size={18} className="shrink-0 text-sage-600" />
        <p className="min-w-0 flex-1 text-sm text-stone-600">{total ? `${total} lembrete${total === 1 ? '' : 's'} por dia` : 'Nenhum lembrete ligado'}</p>
        <button className="btn-primary" disabled={salvando || (!alterado && permissao !== 'perguntar')} onClick={salvar}>
          {salvando ? 'Salvando…' : 'Salvar lembretes'}
        </button>
      </div>
    </div>
  )
}

function Chave({ ligado, onClick, rotulo }: { ligado: boolean; onClick: () => void; rotulo: string }) {
  return (
    <button role="switch" aria-checked={ligado} aria-label={`Ligar ${rotulo}`} onClick={onClick}
      className={`relative h-6 w-10 shrink-0 rounded-full transition ${ligado ? 'bg-sage-600' : 'bg-stone-300'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${ligado ? 'left-[1.125rem]' : 'left-0.5'}`} />
    </button>
  )
}
