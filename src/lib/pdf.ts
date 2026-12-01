// PDF dos documentos (ficha de EPI, APR, PT, relatório...) gerado no próprio aparelho, sem passar pela impressão.
// Desenha a versão "para impressão" da tela em páginas A4 e, no celular, abre o compartilhar (WhatsApp, e-mail...).
// As bibliotecas só são baixadas quando a pessoa pede o PDF.

const A4 = { largura: 794, altura: 1123 } // pixels a 96 dpi
const MARGEM = { x: 40, y: 44 }
const AREA = { largura: A4.largura - MARGEM.x * 2, altura: A4.altura - MARGEM.y * 2 }
const ESCALA = 2

/** Elementos onde é seguro virar a página (para não cortar uma linha de tabela ao meio). */
const BLOCOS = 'tr, p, h1, h2, h3, h4, li, .info, .assinaturas, .kpis-doc, .logos-doc, .fotos, img, svg, .card, .lista-assinaturas, .item-insp, .secao-doc, .stat, .viz-hbar-linha, .viz-legenda, .titulo-graf'

/** Converte cores modernas (color-mix, oklch...), que o html2canvas não entende, em rgb() comum. */
function normalizarCores(raiz: HTMLElement) {
  const tela = document.createElement('canvas')
  tela.width = tela.height = 1
  const ctx = tela.getContext('2d', { willReadFrequently: true })!
  const paraRgb = (cor: string) => {
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = '#000'
    ctx.fillStyle = cor
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    return `rgba(${r}, ${g}, ${b}, ${+(a / 255).toFixed(3)})`
  }
  const MODERNA = /(color-mix|color|oklch|oklab|lab|lch)\([^()]*(\([^()]*\)[^()]*)*\)/g
  const props = ['color', 'backgroundColor', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'outlineColor', 'fill', 'stroke'] as const
  for (const el of [raiz, ...raiz.querySelectorAll<HTMLElement>('*')]) {
    const cs = getComputedStyle(el)
    for (const p of props) {
      const v = cs[p as keyof CSSStyleDeclaration] as string
      if (v && MODERNA.test(v)) (el.style as unknown as Record<string, string>)[p] = paraRgb(v)
      MODERNA.lastIndex = 0
    }
    const bg = cs.backgroundImage
    if (bg && bg !== 'none' && MODERNA.test(bg)) el.style.backgroundImage = bg.replace(MODERNA, (m) => paraRgb(m))
    MODERNA.lastIndex = 0
  }
}

export async function gerarPdf(alvo: HTMLElement): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])

  // cópia do documento numa área fora da tela, com largura de A4 e cores claras
  const caixa = document.createElement('div')
  caixa.className = 'modo-pdf'
  caixa.style.cssText = `position:fixed;left:-20000px;top:0;width:${AREA.largura}px;background:#fff;`
  const copia = alvo.cloneNode(true) as HTMLElement
  copia.classList.remove('so-impressao')
  caixa.appendChild(copia)
  document.body.appendChild(caixa)
  try {
    await Promise.all([...caixa.querySelectorAll('img')].map((i) => (i.complete ? Promise.resolve() : i.decode().catch(() => {}))))
    await document.fonts?.ready
    normalizarCores(caixa)

    const topo = caixa.getBoundingClientRect().top
    const altura = caixa.scrollHeight
    const quebras = [...new Set([...caixa.querySelectorAll(BLOCOS)].map((el) => Math.round(el.getBoundingClientRect().bottom - topo)))].sort((a, b) => a - b)

    const tela = await html2canvas(caixa, { scale: ESCALA, backgroundColor: '#ffffff', logging: false, useCORS: true, width: AREA.largura, height: altura, windowWidth: AREA.largura })
    const pdf = new jsPDF({ unit: 'px', format: [A4.largura, A4.altura], hotfixes: ['px_scaling'], compress: true })

    let y = 0
    let pagina = 0
    while (y < altura - 2) {
      const limite = y + AREA.altura
      // vira a página no fim do último bloco que cabe (sem deixar a página quase vazia)
      const corte = limite >= altura ? altura : quebras.filter((q) => q > y + AREA.altura * 0.4 && q <= limite).pop() ?? limite
      const fatia = document.createElement('canvas')
      fatia.width = AREA.largura * ESCALA
      fatia.height = Math.ceil((corte - y) * ESCALA)
      const ctx = fatia.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, fatia.width, fatia.height)
      ctx.drawImage(tela, 0, y * ESCALA, fatia.width, fatia.height, 0, 0, fatia.width, fatia.height)
      if (pagina > 0) pdf.addPage([A4.largura, A4.altura])
      pdf.addImage(fatia.toDataURL('image/jpeg', 0.88), 'JPEG', MARGEM.x, MARGEM.y, AREA.largura, corte - y)
      pdf.setFontSize(8)
      pdf.setTextColor(140)
      pdf.text(`TST na Mão · página ${pagina + 1}`, A4.largura - MARGEM.x, A4.altura - 18, { align: 'right' })
      y = corte
      pagina++
    }
    return pdf.output('blob')
  } finally {
    caixa.remove()
  }
}

const nomeArquivo = (nome: string) =>
  nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s.-]/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.pdf'

/** Compartilha (celular) ou baixa (computador) o PDF. Devolve o que aconteceu. */
export async function compartilharPdf(blob: Blob, nome: string): Promise<'compartilhado' | 'baixado' | 'cancelado'> {
  const arquivo = new File([blob], nomeArquivo(nome), { type: 'application/pdf' })
  const toque = matchMedia('(pointer: coarse)').matches
  if (toque && navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], title: nome })
      return 'compartilhado'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelado'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = arquivo.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'baixado'
}
