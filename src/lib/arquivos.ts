// FLAVIO - 30/12/26 - início: envio e abertura de fotos/PDFs (arquivo novo)
import { api, baixarArquivo } from './api'
import { ehApp } from './nativo'

/** Diminui a foto (até 1600 px, JPEG) para enviar rápido e gastar pouco espaço. PDF vai como está. */
async function preparar(f: File): Promise<Blob> {
  if (f.type === 'application/pdf') return f
  try {
    const img = await createImageBitmap(f, { imageOrientation: 'from-image' })
    const k = Math.min(1, 1600 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.82))
    return b ?? f
  } catch {
    throw new Error('Não foi possível ler esta foto. Tente JPG, PNG ou PDF.')
  }
}

/** Envia o arquivo e devolve o id para ligar ao registro. caminho: '/pacientes/<id>/arquivos' ou '/biblioteca/arquivos' */
export async function enviarArquivo(caminho: string, f: File): Promise<string> {
  const blob = await preparar(f)
  if (blob.size > 6 * 1024 * 1024) throw new Error('Arquivo grande demais (máximo 6 MB).')
  const r = await api<{ id: string }>(caminho, { method: 'POST', body: blob, query: { nome: f.name } })
  return r.id
}

/** Site: baixa o arquivo. App Android: abre o "Compartilhar" para ver ou salvar. */
export async function salvarArquivo(id: string, nome: string) {
  const blob = await baixarArquivo(id)
  if (!ehApp) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = nome; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
    return
  }
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
  const base64 = await new Promise<string>((ok, falha) => {
    const l = new FileReader()
    l.onload = () => ok(String(l.result).split(',')[1]!); l.onerror = () => falha(l.error)
    l.readAsDataURL(blob)
  })
  const { uri } = await Filesystem.writeFile({ path: nome.replace(/[^\p{L}\p{N}._ -]/gu, '_'), data: base64, directory: Directory.Cache })
  await Share.share({ title: nome, files: [uri], dialogTitle: 'Abrir ou salvar o arquivo' })
}
// FLAVIO - 30/12/26 - fim
