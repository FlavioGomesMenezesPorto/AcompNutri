// Relatório mensal em PDF — gerado no próprio aparelho (funciona no site e no app Android,
// onde a impressão do navegador não existe). No app, abre o "Compartilhar" do Android.
import { parseISO } from 'date-fns'
import { diasDoMes, fmt, habitoAtivoEm, hoje, nomeMes, ymd } from './datas'
import type { EstatHabito } from './habitos'
import type { Compromisso, DiaDiario, Habito, ResumoMensal, StatusRegistro } from './types'
import { HUMORES, STATUS, TIPOS } from './types'
import { ehApp } from './nativo'

export type DadosRelatorio = {
  paciente: string
  profissional?: string
  mes: Date
  habitos: Habito[]
  registros: Record<string, StatusRegistro>
  est: EstatHabito[]
  geral: number | null
  maiorSequencia: number
  semanas: { label: string; faixa: string; pct: number | null }[]
  observacoes: string
  resumo: ResumoMensal | null // só entra se compartilhado
  consultas: Compromisso[]
  diario: Record<string, DiaDiario> // observação de cada dia
}

const VERDE: [number, number, number] = [95, 127, 100]
const OK: [number, number, number] = [74, 153, 96]
const NAO: [number, number, number] = [200, 85, 80]
const CINZA: [number, number, number] = [120, 113, 108]

export async function gerarRelatorioPdf(d: DadosRelatorio) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const L = 12, W = 210 - 2 * L
  let y = 14
  const fimTabela = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY

  const titulo = (t: string) => {
    if (y > 260) { doc.addPage(); y = 16 }
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(40)
    doc.text(t, L, y); y += 2
  }
  const paragrafo = (t: string) => {
    doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(60)
    for (const linha of doc.splitTextToSize(t, W) as string[]) {
      if (y > 282) { doc.addPage(); y = 16 }
      y += 4.6; doc.text(linha, L, y)
    }
    y += 9
  }

  // cabeçalho
  doc.setFillColor(...VERDE).rect(0, 0, 210, 26, 'F')
  doc.setTextColor(255).setFont('helvetica', 'normal').setFontSize(9)
  // FLAVIO - 30/12/26 - início
  doc.text('RELATÓRIO MENSAL · ACOMPSAÚDE', L, 9)
  // FLAVIO - 30/12/26 - fim
  doc.setFont('helvetica', 'bold').setFontSize(16).text(d.paciente, L, 17)
  doc.setFont('helvetica', 'normal').setFontSize(10)
  doc.text(nomeMes(d.mes), 210 - L, 11, { align: 'right' })
  if (d.profissional) doc.text(`Profissional: ${d.profissional}`, 210 - L, 17, { align: 'right' }) // FLAVIO - 30/12/26
  y = 34

  // indicadores
  const marcacoes = d.est.reduce((a, e) => a + e.ok, 0)
  const kpis = [
    ['Adesão geral', d.geral == null ? '—' : `${d.geral}%`],
    ['Marcações "consegui"', String(marcacoes)],
    ['Maior sequência', `${d.maiorSequencia} ${d.maiorSequencia === 1 ? 'dia' : 'dias'}`],
    ['Consultas no mês', String(d.consultas.length)],
  ]
  const kw = W / 4
  kpis.forEach(([k, v], i) => {
    const x = L + i * kw
    doc.setDrawColor(225).setFillColor(248, 249, 246).roundedRect(x, y, kw - 3, 17, 2, 2, 'FD')
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...CINZA).text(k!, x + 3, y + 5.5)
    doc.setFont('helvetica', 'bold').setFontSize(14).setTextColor(40).text(v!, x + 3, y + 13)
  })
  y += 25

  // desempenho por hábito
  titulo('Desempenho por hábito')
  autoTable(doc, {
    startY: y + 2, margin: { left: L, right: L },
    head: [['Hábito', 'Consegui', 'Não consegui', 'Sem marcação', 'Melhor sequência', 'Adesão']],
    body: d.est.length
      ? d.est.map((e) => [
        e.habito.nome + (e.habito.meta ? ` (${e.habito.meta})` : ''),
        e.ok, e.nao, e.vazio, `${e.melhorSequencia} d`, e.diasConsiderados ? `${e.pct}%` : '—'])
      : [['Nenhum hábito neste mês', '', '', '', '', '']],
    styles: { fontSize: 9, cellPadding: 1.8 },
    headStyles: { fillColor: VERDE },
    columnStyles: { 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' }, 5: { halign: 'center', fontStyle: 'bold' } },
  })
  y = fimTabela() + 9

  // adesão por semana
  titulo('Adesão por semana')
  autoTable(doc, {
    startY: y + 2, margin: { left: L, right: L },
    head: [d.semanas.map((s) => `${s.label} (${s.faixa})`)],
    body: [d.semanas.map((s) => (s.pct == null ? '—' : `${s.pct}%`))],
    styles: { fontSize: 9, halign: 'center', cellPadding: 1.8 },
    headStyles: { fillColor: VERDE },
  })
  y = fimTabela() + 9

  // folha do mês (dia a dia)
  if (d.habitos.length) {
    titulo('Folha do mês')
    const hj = hoje()
    const dias = diasDoMes(d.mes).map(ymd)
    autoTable(doc, {
      startY: y + 2, margin: { left: L, right: L },
      head: [['Hábito', ...dias.map((x) => x.slice(8))]],
      body: d.habitos.map((h) => [h.nome, ...dias.map((x) => {
        const s = d.registros[`${h.id}|${x}`]
        return s === 'ok' ? 'v' : s === 'nao' ? 'x' : !habitoAtivoEm(h, x) || x > hj ? '' : '·'
      })]),
      styles: { fontSize: 6.5, cellPadding: 0.8, halign: 'center', lineWidth: 0.1, lineColor: 220 },
      headStyles: { fillColor: VERDE, fontSize: 6 },
      columnStyles: { 0: { halign: 'left', cellWidth: 30, fontSize: 7 } },
      didParseCell: (c) => {
        if (c.section !== 'body' || c.column.index === 0) return
        if (c.cell.raw === 'v') { c.cell.styles.fillColor = OK; c.cell.styles.textColor = 255 }
        if (c.cell.raw === 'x') { c.cell.styles.fillColor = NAO; c.cell.styles.textColor = 255 }
      },
    })
    y = fimTabela() + 4
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...CINZA)
    doc.text('v = consegui · x = não consegui · · = sem marcação', L, y + 2)
    y += 10
  }

  // observações do paciente
  titulo('Observações do mês')
  paragrafo(d.observacoes.trim() || 'Sem observações neste mês.')

  // avaliação do nutricionista (só se compartilhada)
  const r = d.resumo
  if (r?.compartilhado) {
    titulo(`Avaliação ${d.profissional ? `de ${d.profissional}` : 'do nutricionista'}`)
    const n = (x: number) => x.toLocaleString('pt-BR')
    const medidas = [
      r.peso != null && `Peso: ${n(r.peso)} kg`, r.cintura_cm != null && `Cintura: ${n(r.cintura_cm)} cm`,
      r.quadril_cm != null && `Quadril: ${n(r.quadril_cm)} cm`, r.gordura_pct != null && `Gordura: ${n(r.gordura_pct)}%`,
    ].filter(Boolean).join('   ·   ')
    if (medidas) paragrafo(medidas)
    const campos: [keyof ResumoMensal, string][] = [
      ['pontos_positivos', 'Pontos positivos'], ['a_melhorar', 'O que precisa melhorar'],
      ['resumo', 'Resumo / análise'], ['metas_proximo_mes', 'Metas para o próximo mês'],
    ]
    for (const [k, label] of campos) {
      const t = r[k]
      if (typeof t !== 'string' || !t.trim()) continue
      if (y > 272) { doc.addPage(); y = 16 }
      doc.setFont('helvetica', 'bold').setFontSize(9.5).setTextColor(...VERDE)
      y += 1; doc.text(label, L, y)
      y += 0.5
      paragrafo(t)
      y -= 3
    }
    y += 3
  }

  // consultas
  if (d.consultas.length) {
    titulo('Consultas do mês')
    autoTable(doc, {
      startY: y + 2, margin: { left: L, right: L },
      head: [['Data', 'Consulta', 'Tipo', 'Situação']],
      body: d.consultas.map((c) => [fmt(c.inicio, 'dd/MM HH:mm'), c.titulo, TIPOS[c.tipo].label, STATUS[c.status]]),
      styles: { fontSize: 9, cellPadding: 1.8 }, headStyles: { fillColor: VERDE },
    })
    y = fimTabela() + 8
  }

  // resumo dia a dia (página própria): hábitos do dia + como foi + observação
  const hjR = hoje()
  const diasResumo = diasDoMes(d.mes).map(ymd).filter((x) => x <= hjR)
  if (diasResumo.length) {
    doc.addPage(); y = 16
    titulo('Resumo dia a dia')
    autoTable(doc, {
      startY: y + 2, margin: { left: L, right: L },
      head: [['Dia', 'Hábitos', 'Como foi', 'Observação do dia']],
      body: diasResumo.map((x) => {
        const { ok, total } = placarDia(d.habitos, d.registros, x)
        const o = d.diario[x]
        return [`${fmt(x, 'dd/MM')} ${SEMANA[parseISO(x).getDay()]}`, total ? `${ok}/${total}` : '—', o?.humor ? HUMORES[o.humor].label : '—', o?.texto || '']
      }),
      styles: { fontSize: 8.5, cellPadding: 1.6, valign: 'top' },
      headStyles: { fillColor: VERDE },
      columnStyles: { 0: { cellWidth: 22 }, 1: { cellWidth: 17, halign: 'center' }, 2: { cellWidth: 19 } },
      didParseCell: (c) => {
        if (c.section !== 'body' || c.column.index !== 2) return
        const h = Object.values(HUMORES).find((m) => m.label === c.cell.raw)
        if (h) { c.cell.styles.textColor = hexRgb(h.cor); c.cell.styles.fontStyle = 'bold' }
      },
    })
    y = fimTabela() + 8
  }

  rodape(doc)
  const nome = `relatorio-${fmt(d.mes, 'yyyy-MM')}-${slug(d.paciente)}.pdf`
  await entregarPdf(doc, nome, `Relatório ${nomeMes(d.mes)}`)
}

/* ---------- PDF de um dia ---------- */

export type DadosDia = {
  paciente: string
  profissional?: string
  data: string
  habitos: Habito[]
  registros: Record<string, StatusRegistro>
  dia: DiaDiario | null
}

export async function gerarPdfDia(d: DadosDia) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const L = 12, W = 210 - 2 * L

  doc.setFillColor(...VERDE).rect(0, 0, 210, 26, 'F')
  doc.setTextColor(255).setFont('helvetica', 'normal').setFontSize(9)
  // FLAVIO - 30/12/26 - início
  doc.text('RESUMO DO DIA · ACOMPSAÚDE', L, 9)
  // FLAVIO - 30/12/26 - fim
  doc.setFont('helvetica', 'bold').setFontSize(16).text(d.paciente, L, 17)
  doc.setFont('helvetica', 'normal').setFontSize(10)
  const dataLonga = fmt(d.data, "EEEE, d 'de' MMMM 'de' yyyy")
  doc.text(dataLonga.charAt(0).toUpperCase() + dataLonga.slice(1), 210 - L, 11, { align: 'right' })
  if (d.profissional) doc.text(`Profissional: ${d.profissional}`, 210 - L, 17, { align: 'right' }) // FLAVIO - 30/12/26
  let y = 36

  const { ok, total } = placarDia(d.habitos, d.registros, d.data)
  const humor = d.dia?.humor ? HUMORES[d.dia.humor] : null
  const kpis: [string, string, [number, number, number]?][] = [
    ['Hábitos cumpridos', total ? `${ok} de ${total}` : '—'],
    ['Aproveitamento', total ? `${Math.round((ok / total) * 100)}%` : '—'],
    ['Como foi o dia', humor?.label ?? '—', humor ? hexRgb(humor.cor) : undefined],
  ]
  const kw = W / 3
  kpis.forEach(([k, v, cor], i) => {
    const x = L + i * kw
    doc.setDrawColor(225).setFillColor(248, 249, 246).roundedRect(x, y, kw - 3, 17, 2, 2, 'FD')
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...CINZA).text(k, x + 3, y + 5.5)
    doc.setFont('helvetica', 'bold').setFontSize(14)
    if (cor) doc.setTextColor(...cor); else doc.setTextColor(40)
    doc.text(v, x + 3, y + 13)
  })
  y += 26

  const ativos = d.habitos.filter((h) => habitoAtivoEm(h, d.data))
  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(40).text('Hábitos do dia', L, y)
  autoTable(doc, {
    startY: y + 3, margin: { left: L, right: L },
    head: [['Hábito', 'Meta', 'Resultado']],
    body: ativos.length
      ? ativos.map((h) => {
        const s = d.registros[`${h.id}|${d.data}`]
        return [h.nome, h.meta ?? '', s === 'ok' ? 'Consegui' : s === 'nao' ? 'Não consegui' : 'Sem marcação']
      })
      : [['Nenhum hábito neste dia', '', '']],
    styles: { fontSize: 10, cellPadding: 2.2 },
    headStyles: { fillColor: VERDE },
    columnStyles: { 2: { cellWidth: 36, halign: 'center', fontStyle: 'bold' } },
    didParseCell: (c) => {
      if (c.section !== 'body' || c.column.index !== 2) return
      if (c.cell.raw === 'Consegui') { c.cell.styles.fillColor = OK; c.cell.styles.textColor = 255 }
      if (c.cell.raw === 'Não consegui') { c.cell.styles.fillColor = NAO; c.cell.styles.textColor = 255 }
    },
  })
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10

  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(40).text('Observação do dia', L, y)
  y += 1.5
  doc.setFont('helvetica', 'normal').setFontSize(10.5).setTextColor(60)
  const texto = d.dia?.texto?.trim() || 'Sem observação neste dia.'
  for (const linha of doc.splitTextToSize(texto, W) as string[]) {
    if (y > 280) { doc.addPage(); y = 16 }
    y += 5.2; doc.text(linha, L, y)
  }

  rodape(doc)
  await entregarPdf(doc, `resumo-dia-${d.data}-${slug(d.paciente)}.pdf`, `Resumo do dia ${fmt(d.data, 'dd/MM')}`)
}

/* ---------- utilidades ---------- */

/** Quantos hábitos ativos no dia foram cumpridos. */
export function placarDia(habitos: Habito[], registros: Record<string, StatusRegistro>, data: string) {
  const ativos = habitos.filter((h) => habitoAtivoEm(h, data))
  return { ok: ativos.filter((h) => registros[`${h.id}|${data}`] === 'ok').length, total: ativos.length }
}

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

const hexRgb = (hex: string): [number, number, number] =>
  [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]

const slug = (nome: string) => nome.split(' ')[0]!.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')

type Doc = InstanceType<typeof import('jspdf').jsPDF>

/** Rodapé em todas as páginas. */
function rodape(doc: Doc) {
  const L = 12
  const paginas = doc.getNumberOfPages()
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'italic').setFontSize(8).setTextColor(...CINZA)
    doc.text('Pequenas ações constroem grandes transformações', L, 290)
    doc.text(`Gerado em ${fmt(new Date(), 'dd/MM/yyyy')} · página ${i} de ${paginas}`, 210 - L, 290, { align: 'right' })
  }
}

/** Site: baixa o arquivo. App Android: salva no cache e abre o "Compartilhar". */
async function entregarPdf(doc: Doc, nome: string, titulo: string) {
  if (!ehApp) { doc.save(nome); return }

  // app Android: salva no cache e abre o "Compartilhar" (WhatsApp, Drive, e-mail, salvar…)
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
  const base64 = doc.output('datauristring').split(',')[1]!
  const { uri } = await Filesystem.writeFile({ path: nome, data: base64, directory: Directory.Cache })
  await Share.share({ title: titulo, files: [uri], dialogTitle: 'Enviar ou salvar o PDF' })
}
