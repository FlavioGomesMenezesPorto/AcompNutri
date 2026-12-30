// FLAVIO - 30/12/26 - início: peças usadas pelas áreas novas (arquivo novo)
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, Download, FileText, Loader2, Paperclip, X } from 'lucide-react'
import { api, baixarArquivo } from '../../lib/api'
import { salvarArquivo } from '../../lib/arquivos'
import { fmt } from '../../lib/datas'
import type { ComArquivo } from '../../lib/types'
import { Modal, Spinner, toastErro } from '../ui'

/** Carrega uma lista da API e permite recarregar. */
export function useLista<T>(caminho: string) {
  const [lista, setLista] = useState<T[] | null>(null)
  const atual = useRef(caminho)
  atual.current = caminho
  const carregar = useCallback(async () => {
    try {
      const l = await api<T[]>(caminho)
      if (atual.current === caminho) setLista(l)
    } catch (e) {
      if (atual.current === caminho) { toastErro(e); setLista((l) => l ?? []) }
    }
  }, [caminho])
  useEffect(() => { setLista(null); carregar() }, [carregar])
  return { lista, carregar }
}

export function Secao({ titulo, sub, acao, children }: { titulo: string; sub?: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="font-semibold">{titulo}</h2>{sub && <p className="text-xs text-stone-500">{sub}</p>}</div>
        {acao}
      </div>
      {children}
    </section>
  )
}

export function Botoes({ salvando, onCancelar, rotulo = 'Salvar' }: { salvando: boolean; onCancelar: () => void; rotulo?: string }) {
  return (
    <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
      <button type="button" className="btn-ghost" onClick={onCancelar}>Cancelar</button>
      <button className="btn-primary" disabled={salvando}>{salvando ? 'Salvando…' : rotulo}</button>
    </div>
  )
}

/** Tirar foto (abre a câmera no celular) ou escolher foto/PDF. */
export function CampoArquivo({ arquivo, onChange }: { arquivo: File | null; onChange: (f: File | null) => void }) {
  const camera = useRef<HTMLInputElement>(null), galeria = useRef<HTMLInputElement>(null)
  const escolher = (e: React.ChangeEvent<HTMLInputElement>) => { onChange(e.target.files?.[0] ?? null); e.target.value = '' }
  return (
    <div className="sm:col-span-2">
      <span className="label">Foto ou PDF</span>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={escolher} />
      <input ref={galeria} type="file" accept="image/*,application/pdf" hidden onChange={escolher} />
      {arquivo ? (
        <div className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm">
          <Paperclip size={15} className="shrink-0 text-stone-500" /><span className="min-w-0 flex-1 truncate">{arquivo.name}</span>
          <button type="button" className="btn-ghost !p-1" onClick={() => onChange(null)} aria-label="Remover arquivo"><X size={15} /></button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-outline" onClick={() => camera.current?.click()}><Camera size={16} />Tirar foto</button>
          <button type="button" className="btn-outline" onClick={() => galeria.current?.click()}><Paperclip size={16} />Escolher arquivo</button>
        </div>
      )}
    </div>
  )
}

/** Botão que mostra a foto na tela, ou baixa/abre o PDF. */
export function VerArquivo({ item, titulo }: { item: ComArquivo; titulo: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [aberto, setAberto] = useState(false)
  const [baixando, setBaixando] = useState(false)
  const ehFoto = item.arquivo_tipo?.startsWith('image/')
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const fechar = useCallback(() => { setAberto(false); setUrl(null) }, [])
  if (!item.arquivo_id) return null
  const id = item.arquivo_id

  async function baixar() {
    setBaixando(true)
    try { await salvarArquivo(id, item.arquivo_nome || 'arquivo') } catch (e) {
      if (!/cancel/i.test(String((e as Error)?.message ?? e))) toastErro(e)
    } finally { setBaixando(false) }
  }
  async function ver() {
    setAberto(true)
    try { setUrl(URL.createObjectURL(await baixarArquivo(id))) } catch (e) { toastErro(e); setAberto(false) }
  }
  return (
    <>
      <button type="button" className="btn-outline !px-2.5 !py-1 text-xs" disabled={baixando} onClick={ehFoto ? ver : baixar}>
        {baixando ? <Loader2 size={13} className="animate-spin" /> : ehFoto ? <Camera size={13} /> : <FileText size={13} />}
        {ehFoto ? 'Ver foto' : 'Abrir PDF'}
      </button>
      <Modal aberto={aberto} titulo={titulo} onFechar={fechar} largura="max-w-3xl">
        {url ? <>
          <img src={url} alt={titulo} className="mx-auto max-h-[70vh] rounded-lg" />
          <button type="button" className="btn-ghost mt-3 w-full" disabled={baixando} onClick={baixar}><Download size={15} />Salvar foto</button>
        </> : <Spinner texto="Abrindo…" />}
      </Modal>
    </>
  )
}

/** Gráfico de uma medida ao longo do tempo (uma série só; os valores também estão na lista). */
export function GraficoLinha({ pontos, unidade, rotulo }: { pontos: { data: string; valor: number }[]; unidade: string; rotulo: string }) {
  const [foco, setFoco] = useState<number | null>(null)
  const caixa = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(600)
  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const o = new ResizeObserver(() => setW(Math.max(240, el.clientWidth)))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  const H = 190, E = 42, D = 14, T = 14, B = 26
  const vs = pontos.map((p) => p.valor), min = Math.min(...vs), max = Math.max(...vs)
  const folga = (max - min) * 0.15 || Math.max(1, max * 0.05)
  const lo = Math.max(0, min - folga), hi = max + folga
  const t0 = Date.parse(pontos[0]!.data), t1 = Date.parse(pontos[pontos.length - 1]!.data)
  const x = (d: string) => (t1 === t0 ? (E + W - D) / 2 : E + ((Date.parse(d) - t0) / (t1 - t0)) * (W - E - D))
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  const n = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  const p = foco == null ? null : pontos[foco]
  const mover = (e: React.PointerEvent) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    setFoco(pontos.reduce((m, q, i) => (Math.abs(x(q.data) - px) < Math.abs(x(pontos[m]!.data) - px) ? i : m), 0))
  }
  return (
    <div ref={caixa} className="relative">
      <svg width={W} height={H} role="img" aria-label={`${rotulo}: de ${n(vs[0]!)} para ${n(vs[vs.length - 1]!)} ${unidade}`}
        className="block touch-pan-y" onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setFoco(null)}>
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <g key={v}>
            <line x1={E} x2={W - D} y1={y(v)} y2={y(v)} stroke="#e7e5e4" />
            <text x={E - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#78716c">{n(v)}</text>
          </g>
        ))}
        {p && <line x1={x(p.data)} x2={x(p.data)} y1={T} y2={H - B} stroke="#a8a29e" />}
        <polyline fill="none" stroke="#5f7f64" strokeWidth="2" strokeLinejoin="round" points={pontos.map((q) => `${x(q.data)},${y(q.valor)}`).join(' ')} />
        {(pontos.length <= 31 ? pontos : pontos.filter((_, i) => i === foco)).map((q) => (
          <circle key={q.data} cx={x(q.data)} cy={y(q.valor)} r={q === p ? 5.5 : 4} fill="#5f7f64" stroke="#fff" strokeWidth="2" />
        ))}
        <text x={t1 === t0 ? x(pontos[0]!.data) : E} y={H - 6} textAnchor={t1 === t0 ? 'middle' : 'start'} fontSize="11" fill="#78716c">{fmt(pontos[0]!.data, 'dd/MM/yy')}</text>
        {t1 !== t0 && <text x={W - D} y={H - 6} textAnchor="end" fontSize="11" fill="#78716c">{fmt(pontos[pontos.length - 1]!.data, 'dd/MM/yy')}</text>}
      </svg>
      {p && (
        <div className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-stone-800 px-2 py-1 text-xs text-white"
          style={{ left: Math.min(W - 60, Math.max(60, x(p.data))) }}>
          <b>{n(p.valor)} {unidade}</b> · {fmt(p.data, 'dd/MM/yy')}
        </div>
      )}
    </div>
  )
}

/** Barras por dia (uma série só). */
export function GraficoBarras({ pontos, unidade }: { pontos: { data: string; valor: number }[]; unidade: string }) {
  const [foco, setFoco] = useState<number | null>(null)
  const max = Math.max(1, ...pontos.map((p) => p.valor))
  const p = foco == null ? null : pontos[foco]
  return (
    <div>
      <div className="mb-1 h-5 text-xs text-stone-600">
        {p ? <><b>{p.valor.toLocaleString('pt-BR')} {unidade}</b> · {fmt(p.data, 'dd/MM')}</> : <>máximo: {max.toLocaleString('pt-BR')} {unidade}</>}
      </div>
      <div className="flex h-32 items-stretch border-b border-stone-300" onPointerLeave={() => setFoco(null)}>
        {pontos.map((q, i) => (
          <button key={q.data} type="button" aria-label={`${fmt(q.data, 'dd/MM')}: ${q.valor} ${unidade}`} onPointerEnter={() => setFoco(i)} onFocus={() => setFoco(i)} onClick={() => setFoco(i)}
            className="flex min-w-0 flex-1 items-end justify-center px-px">
            <span className={`w-full max-w-6 rounded-t ${foco === i ? 'bg-sage-800' : 'bg-sage-500'}`} style={{ height: `${(q.valor / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-stone-500"><span>{fmt(pontos[0]!.data, 'dd/MM')}</span><span>{fmt(pontos[pontos.length - 1]!.data, 'dd/MM')}</span></div>
    </div>
  )
}
// FLAVIO - 30/12/26 - fim
