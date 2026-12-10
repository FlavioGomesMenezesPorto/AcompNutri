import { useEffect, useState } from 'react'
import { MonitorDown } from 'lucide-react'
import { ehApp } from '../lib/nativo'

/* "Instalar AcompNutri" no computador (Chrome/Edge). O navegador avisa com o evento
   beforeinstallprompt quando o site pode ser instalado; guardamos esse aviso e o botão
   só aparece enquanto ele existir (some depois de instalado e dentro do próprio app). */

type AvisoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let aviso: AvisoInstalar | null = null
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())

if (typeof window !== 'undefined' && !ehApp) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    aviso = e as AvisoInstalar
    avisar()
  })
  window.addEventListener('appinstalled', () => {
    aviso = null
    avisar()
  })
}

function useInstalavel() {
  const [pode, setPode] = useState(!!aviso)
  useEffect(() => {
    const f = () => setPode(!!aviso)
    ouvintes.add(f)
    f()
    return () => { ouvintes.delete(f) }
  }, [])
  return pode
}

async function instalar() {
  if (!aviso) return
  const a = aviso
  await a.prompt()
  const { outcome } = await a.userChoice
  if (outcome === 'accepted') { aviso = null; avisar() }
}

export function BotaoInstalar({ variante = 'lateral' }: { variante?: 'lateral' | 'icone' }) {
  const pode = useInstalavel()
  if (!pode) return null
  if (variante === 'icone')
    return (
      <button className="btn-ghost !p-1.5" onClick={instalar} title="Instalar no computador" aria-label="Instalar no computador">
        <MonitorDown size={17} />
      </button>
    )
  return (
    <button onClick={instalar}
      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-sage-700 transition hover:bg-sage-50">
      <MonitorDown size={17} /> Instalar no computador
    </button>
  )
}
