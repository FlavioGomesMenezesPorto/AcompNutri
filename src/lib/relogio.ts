// FLAVIO - 30/12/26 - início: smartwatch pelo Health Connect do Android (arquivo novo)
// Os relógios (Samsung, Garmin, Fitbit, Xiaomi…) gravam no Health Connect, e o app só LÊ de lá.
import { addDays, startOfDay } from 'date-fns'
import type { HealthDataType } from '@capgo/capacitor-health'
import { ehApp } from './nativo'
import { ymd } from './datas'
import type { Atividade } from './types'

const TIPOS: HealthDataType[] = ['steps', 'calories', 'sleep', 'heartRate', 'restingHeartRate']
type Dia = Partial<Omit<Atividade, 'origem'>> & { data: string }

const plugin = async () => (await import('@capgo/capacitor-health')).Health

export async function abrirHealthConnect() { await (await plugin()).openHealthConnectSettings() }

/** Lê os últimos 30 dias do relógio. Lança erro com texto pronto para mostrar. */
export async function lerRelogio(): Promise<Dia[]> {
  if (!ehApp) throw new Error('A conexão com o relógio funciona no app Android.')
  const Health = await plugin()
  const d = await Health.isAvailable()
  if (!d.available) throw new Error('Instale ou atualize o app "Conexão Saúde" (Health Connect) do Google e tente de novo.')
  const { readAuthorized: pode } = await Health.requestAuthorization({ read: TIPOS })
  if (!pode.length) throw new Error('Nenhuma permissão foi liberada na Conexão Saúde.')

  const dias = new Map<string, Dia>()
  const doDia = (iso: string) => {
    const k = ymd(new Date(iso))
    if (!dias.has(k)) dias.set(k, { data: k })
    return dias.get(k)!
  }
  const periodo = { startDate: startOfDay(addDays(new Date(), -29)).toISOString(), endDate: new Date().toISOString() }
  const somar = async (dataType: HealthDataType, aggregation: 'sum' | 'average', gravar: (d: Dia, v: number) => void) => {
    if (!pode.includes(dataType)) return
    const { samples } = await Health.queryAggregated({ ...periodo, dataType, aggregation, bucket: 'day' })
    for (const s of samples) if (s.value > 0) gravar(doDia(s.startDate), Math.round(s.value))
  }
  await somar('steps', 'sum', (x, v) => { x.passos = v })
  await somar('calories', 'sum', (x, v) => { x.calorias = v })
  await somar('heartRate', 'average', (x, v) => { x.fc_media = v })
  await somar('restingHeartRate', 'average', (x, v) => { x.fc_repouso = v })

  // sono: conta no dia em que a pessoa acordou
  if (pode.includes('sleep')) {
    const { samples } = await Health.readSamples({ ...periodo, dataType: 'sleep', limit: 1000 })
    for (const s of samples) {
      const min = s.stages?.length
        ? s.stages.filter((e) => e.stage !== 'awake' && e.stage !== 'inBed').reduce((t, e) => t + e.durationMinutes, 0)
        : s.sleepState === 'awake' || s.sleepState === 'inBed' ? 0
          : (Date.parse(s.endDate) - Date.parse(s.startDate)) / 60_000
      if (min > 0) { const x = doDia(s.endDate); x.sono_min = Math.min(1440, Math.round((x.sono_min ?? 0) + min)) }
    }
  }
  return [...dias.values()].filter((x) => x.data <= ymd(new Date())).slice(-31)
}
// FLAVIO - 30/12/26 - fim
