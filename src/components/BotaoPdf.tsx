// Botão "PDF": gera o PDF do documento da tela e, no celular, abre o compartilhar (WhatsApp, e-mail, Drive...).
import { useState } from 'react'
import { FileDown, Loader2, Share2 } from 'lucide-react'
import { navegar, toast } from './ui'
import { usePlano } from '../lib/plano'

const noCelular = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

export function BotaoPdf({ alvo = '.doc', nome, primario = false }: { alvo?: string; nome?: string; primario?: boolean }) {
  const [gerando, setGerando] = useState(false)
  const plano = usePlano()
  async function gerar() {
    if (!plano.pro) {
      if (confirm('O PDF e o envio pelo WhatsApp são do plano Pro. Você ainda pode usar o botão Imprimir.\n\nVer o plano Pro?')) navegar('/app/plano')
      return
    }
    const el = (document.querySelector(`.content ${alvo}`) ?? document.querySelector(alvo)) as HTMLElement | null
    if (!el) return alert('Não encontrei o documento desta tela.')
    setGerando(true)
    try {
      const { gerarPdf, compartilharPdf } = await import('../lib/pdf')
      // nome do arquivo: título do próprio documento (ex.: "Ficha de controle de entrega de EPI") + pessoa/data
      const h = (el.querySelector('h2, h1')?.textContent ?? document.title.split(' · ')[0]).trim().toLowerCase()
      const tituloDoc = h.charAt(0).toUpperCase() + h.slice(1)
      const titulo = nome ?? `${tituloDoc} ${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}`
      const r = await compartilharPdf(await gerarPdf(el), titulo)
      if (r === 'baixado') toast('PDF baixado')
    } catch (e) {
      alert('Não foi possível gerar o PDF: ' + (e as Error).message)
    } finally {
      setGerando(false)
    }
  }
  const celular = noCelular()
  return (
    <button className={'btn' + (primario ? ' btn-primary' : '')} onClick={gerar} disabled={gerando} title={celular ? 'Gerar PDF e enviar pelo WhatsApp, e-mail...' : 'Baixar em PDF'}>
      {gerando ? <Loader2 size={16} className="girando" /> : celular ? <Share2 size={16} /> : <FileDown size={16} />}
      {gerando ? 'Gerando PDF...' : celular ? 'Enviar PDF' : 'Baixar PDF'}
    </button>
  )
}
