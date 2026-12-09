// Lembretes do paciente (horários da dieta e da água), como notificações do próprio celular.
// Ficam agendados no Android, então tocam mesmo com o app fechado e sem internet.
// A configuração é deste aparelho (cada celular tem os seus horários).
import { Capacitor } from '@capacitor/core'
import { ehApp } from './nativo'

export type Refeicao = { id: string; nome: string; hora: string; ativo: boolean } // hora 'HH:mm'
export type ConfigAgua = { ativo: boolean; intervaloMin: number; inicio: string; fim: string }
export type ConfigLembretes = { refeicoes: Refeicao[]; agua: ConfigAgua }

const CHAVE = 'acompnutri.lembretes'
const CANAL = 'lembretes'
const ID_REFEICAO = 1000 // 1000..1099
const ID_AGUA = 2000 // 2000..2199

export const INTERVALOS_AGUA = [30, 45, 60, 90, 120, 180]

export const PADRAO: ConfigLembretes = {
  refeicoes: [
    { id: 'cafe', nome: 'Café da manhã', hora: '07:30', ativo: false },
    { id: 'lanche1', nome: 'Lanche da manhã', hora: '10:00', ativo: false },
    { id: 'almoco', nome: 'Almoço', hora: '12:30', ativo: false },
    { id: 'lanche2', nome: 'Lanche da tarde', hora: '16:00', ativo: false },
    { id: 'jantar', nome: 'Jantar', hora: '19:30', ativo: false },
  ],
  agua: { ativo: false, intervaloMin: 90, inicio: '08:00', fim: '22:00' },
}

export function lerConfig(): ConfigLembretes {
  try {
    const c = JSON.parse(localStorage.getItem(CHAVE) || 'null') as ConfigLembretes | null
    if (c?.refeicoes && c.agua) return c
  } catch { /* configuração corrompida: volta ao padrão */ }
  return clonar(PADRAO)
}

/** Cópia funda (sem structuredClone, que falta em WebViews antigas do Android). */
export const clonar = (c: ConfigLembretes): ConfigLembretes => JSON.parse(JSON.stringify(c))

/** O app instalado tem o plugin de notificações? (um APK antigo não tem) */
export const temNotificacoes = () => ehApp && Capacitor.isPluginAvailable('LocalNotifications')

/** Traduz os erros do plugin para algo que o paciente entenda. */
export function explicarErro(e: unknown): string {
  const err = e as { code?: string; message?: string }
  const m = `${err?.code ?? ''} ${err?.message ?? String(e)}`
  if (/LNOT-0005|not enabled/i.test(m)) return 'As notificações do AcompNutri estão desligadas no Android. Libere em Configurações → Apps → AcompNutri → Notificações.'
  if (/LNOT-0018|exact alarm/i.test(m)) return 'Permita “Alarmes e lembretes” para o AcompNutri nas configurações do Android.'
  if (/not implemented|unimplemented/i.test(m)) return 'Esta versão do app não tem lembretes. Instale a versão mais nova do AcompNutri.'
  return `Não foi possível agendar os lembretes (${err?.code || err?.message || 'erro desconhecido'}).`
}

export function salvarConfig(c: ConfigLembretes) {
  localStorage.setItem(CHAVE, JSON.stringify(c))
}

const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** Horários da água no dia, de "inicio" a "fim" (inclusive), a cada "intervaloMin". */
export function horariosAgua(a: ConfigAgua): string[] {
  const ini = minutos(a.inicio), fim = minutos(a.fim)
  const passo = Math.max(15, a.intervaloMin)
  if (fim < ini) return []
  const out: string[] = []
  for (let t = ini; t <= fim && out.length < 200; t += passo) out.push(hhmm(t))
  return out
}

/** Quantos lembretes por dia esta configuração gera. */
export function totalPorDia(c: ConfigLembretes) {
  return c.refeicoes.filter((r) => r.ativo).length + (c.agua.ativo ? horariosAgua(c.agua).length : 0)
}

async function plugin() {
  return (await import('@capacitor/local-notifications')).LocalNotifications
}

export type Permissao = 'concedida' | 'negada' | 'perguntar' | 'indisponivel' | 'sem-plugin'

export async function verificarPermissao(): Promise<Permissao> {
  if (!ehApp) return 'indisponivel'
  if (!temNotificacoes()) return 'sem-plugin'
  const { display } = await (await plugin()).checkPermissions()
  return display === 'granted' ? 'concedida' : display === 'denied' ? 'negada' : 'perguntar'
}

/** Pede a permissão de notificação (Android 13+ mostra a pergunta do sistema). */
export async function pedirPermissao(): Promise<Permissao> {
  if (!ehApp) return 'indisponivel'
  if (!temNotificacoes()) return 'sem-plugin'
  const { display } = await (await plugin()).requestPermissions()
  return display === 'granted' ? 'concedida' : 'negada'
}

/** Android 12+: o horário exato precisa de autorização; sem ela o lembrete pode atrasar alguns minutos. */
export async function horarioExatoPermitido(): Promise<boolean> {
  if (!temNotificacoes()) return true
  try { return (await (await plugin()).checkExactNotificationSetting()).exact_alarm === 'granted' } catch { return true }
}
export async function abrirAjusteHorarioExato() {
  if (temNotificacoes()) await (await plugin()).changeExactNotificationSetting().catch(() => {})
}

/**
 * Apaga os lembretes agendados e agenda de novo conforme a configuração.
 * Cada lembrete se repete todo dia no mesmo horário.
 */
export async function aplicarLembretes(c: ConfigLembretes) {
  if (!temNotificacoes()) return
  const LN = await plugin()

  await LN.createChannel({
    id: CANAL, name: 'Lembretes da dieta e da água', description: 'Horários das refeições e de beber água',
    importance: 4, visibility: 1, vibration: true,
  }).catch(() => {})

  const pendentes = await LN.getPending()
  const nossos = pendentes.notifications.filter((n) => n.id >= ID_REFEICAO && n.id < ID_AGUA + 200)
  if (nossos.length) await LN.cancel({ notifications: nossos.map((n) => ({ id: n.id })) })

  const agenda = (id: number, hora: string, title: string, body: string) => {
    const [h, m] = hora.split(':').map(Number)
    return { id, title, body, channelId: CANAL, smallIcon: 'ic_stat_lembrete', schedule: { on: { hour: h, minute: m }, allowWhileIdle: true } }
  }

  const notifications = [
    ...c.refeicoes.filter((r) => r.ativo).slice(0, 100).map((r, i) =>
      agenda(ID_REFEICAO + i, r.hora, `🍽️ ${r.nome} · ${r.hora}`,
        'Hora da refeição! Siga o seu plano alimentar e depois marque no AcompNutri como foi.')),
    ...(c.agua.ativo ? horariosAgua(c.agua).map((h, i) =>
      agenda(ID_AGUA + i, h, 'Hora de beber água 💧', 'Um copo agora ajuda a bater a meta do dia.')) : []),
  ]
  if (notifications.length) await LN.schedule({ notifications })
}

/** Ao abrir o app, garante que os lembretes salvos estão agendados (ex.: depois de atualizar o app). */
export async function sincronizarLembretes() {
  if (!temNotificacoes()) return
  try {
    const c = lerConfig()
    if (totalPorDia(c) === 0 || (await verificarPermissao()) !== 'concedida') return
    await aplicarLembretes(c)
  } catch { /* sem lembretes não impede usar o app */ }
}

/** Dispara uma notificação de teste daqui a 5 segundos. */
export async function testarNotificacao() {
  if (!temNotificacoes()) throw new Error('not implemented')
  const LN = await plugin()
  if ((await verificarPermissao()) !== 'concedida' && (await pedirPermissao()) !== 'concedida') throw new Error('LNOT-0005 not enabled')
  await LN.createChannel({
    id: CANAL, name: 'Lembretes da dieta e da água', description: 'Horários das refeições e de beber água',
    importance: 4, visibility: 1, vibration: true,
  }).catch(() => {})
  await LN.schedule({
    notifications: [{
      id: ID_AGUA + 199, title: 'Teste do AcompNutri ✅', body: 'Se você está vendo isto, os lembretes estão funcionando.',
      channelId: CANAL, smallIcon: 'ic_stat_lembrete', schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true },
    }],
  })
}

/** Situação das notificações neste celular, para descobrir por que um lembrete não toca. */
export async function diagnostico(): Promise<string[]> {
  if (!ehApp) return ['Aberto pelo site: lembretes só funcionam no app Android.']
  if (!temNotificacoes()) return ['❌ Esta versão do app não tem o recurso de notificações (instale o APK novo).']
  const LN = await plugin()
  const linhas: string[] = []
  const p = await verificarPermissao().catch(() => 'erro')
  linhas.push(p === 'concedida' ? '✅ Permissão de notificação: liberada' : `❌ Permissão de notificação: ${p}`)
  linhas.push((await horarioExatoPermitido()) ? '✅ Alarmes e lembretes (horário exato): liberado' : '⚠️ Alarmes e lembretes: não liberado (pode atrasar)')
  try {
    const canal = (await LN.listChannels()).channels.find((c) => c.id === CANAL)
    linhas.push(!canal ? '⚠️ Canal de lembretes ainda não criado (salve os lembretes)'
      : canal.importance === 0 ? '❌ Canal "Lembretes" desativado nas configurações do Android' : '✅ Canal de lembretes ativo')
  } catch { /* listChannels indisponível */ }
  try {
    const pend = (await LN.getPending()).notifications.filter((n) => n.id >= ID_REFEICAO && n.id < ID_AGUA + 199)
    const salvos = totalPorDia(lerConfig())
    linhas.push(`${pend.length === salvos && salvos > 0 ? '✅' : pend.length ? '⚠️' : '❌'} Lembretes agendados no Android: ${pend.length} (configurados: ${salvos})`)
  } catch (e) {
    linhas.push('❌ Não consegui ler os lembretes agendados: ' + explicarErro(e))
  }
  return linhas
}
