import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { mesKey } from './datas'
import type { DiaDiario, Humor } from './types'
import { toastErro } from '../components/ui'

/** Diário do mês (observação de cada dia): { 'yyyy-MM-dd': DiaDiario } */
export function useDiarioMes(pacienteId: string | undefined, mes: Date) {
  const [dias, setDias] = useState<Record<string, DiaDiario>>({})
  const [carregado, setCarregado] = useState(false)
  const chave = mesKey(mes)

  useEffect(() => {
    if (!pacienteId) return
    let vivo = true
    setCarregado(false)
    api<DiaDiario[]>(`/pacientes/${pacienteId}/diario`, { query: { mes: chave } })
      .then((l) => { if (vivo) setDias(Object.fromEntries(l.map((d) => [d.data, d]))) })
      .catch((e) => { if (vivo) { setDias({}); toastErro(e) } })
      .finally(() => { if (vivo) setCarregado(true) })
    return () => { vivo = false }
  }, [pacienteId, chave])

  /** Grava o dia (texto e humor vazios apagam). */
  const salvar = useCallback(async (data: string, humor: Humor | null, texto: string) => {
    if (!pacienteId) return
    const d = await api<DiaDiario>(`/pacientes/${pacienteId}/diario/${data}`, { method: 'PUT', body: { humor, texto } })
    setDias((atual) => {
      const n = { ...atual }
      if (d.humor || d.texto) n[data] = d; else delete n[data]
      return n
    })
  }, [pacienteId])

  return { dias, carregado, salvar }
}
