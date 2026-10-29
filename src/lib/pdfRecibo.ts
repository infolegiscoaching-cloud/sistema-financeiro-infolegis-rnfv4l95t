import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import type { Recibo } from '@/types/financeiro'
import type { DadosEmitenteFormatados } from '@/contexts/ConfiguracoesContext'
import { formatarMoeda, formatarData } from '@/types/financeiro'
import { logoSidebarImg } from '@/components/InfolegisLogo'

/**
 * Converte um número em reais para extenso (pt-BR)
 */
export function valorPorExtenso(valor: number): string {
  if (isNaN(valor) || valor <= 0) return 'zero reais'

  const unidades = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove']
  const especiais = [
    'dez',
    'onze',
    'doze',
    'treze',
    'quatorze',
    'quinze',
    'dezesseis',
    'dezessete',
    'dezoito',
    'dezenove',
  ]
  const dezenas = [
    '',
    '',
    'vinte',
    'trinta',
    'quarenta',
    'cinquenta',
    'sessenta',
    'setenta',
    'oitenta',
    'noventa',
  ]
  const centenas = [
    '',
    'cento',
    'duzentos',
    'trezentos',
    'quatrocentos',
    'quinhentos',
    'seiscentos',
    'setecentos',
    'oitocentos',
    'novecentos',
  ]

  const converteCentena = (num: number): string => {
    if (num === 0) return ''
    if (num === 100) return 'cem'

    const c = Math.floor(num / 100)
    const d = Math.floor((num % 100) / 10)
    const u = num % 10

    const partes: string[] = []
    if (c > 0) partes.push(centenas[c])

    if (d === 1) {
      partes.push(especiais[u])
    } else {
      if (d > 1) partes.push(dezenas[d])
      if (u > 0) partes.push(unidades[u])
    }

    return partes.join(' e ')
  }

  const inteiro = Math.floor(valor)
  const centavos = Math.round((valor - inteiro) * 100)

  const partesTexto: string[] = []

  if (inteiro > 0) {
    const milhares = Math.floor(inteiro / 1000)
    const resto = inteiro % 1000

    if (milhares > 0) {
      if (milhares === 1) {
        partesTexto.push('um mil')
      } else {
        partesTexto.push(`${converteCentena(milhares)} mil`)
      }
    }

    if (resto > 0) {
      partesTexto.push(converteCentena(resto))
    }

    partesTexto.push(inteiro === 1 ? 'real' : 'reais')
  }

  if (centavos > 0) {
    if (partesTexto.length > 0) partesTexto.push('e')
    partesTexto.push(converteCentena(centavos))
    partesTexto.push(centavos === 1 ? 'centavo' : 'centavos')
  }

  const texto = partesTexto.join(' ')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/**
 * Gera um nome de arquivo claro baseado no número do recibo (ex: Recibo-0001.pdf ou Recibo-2025-0001.pdf)
 */
export function getNomeArquivoRecibo(recibo: Recibo): string {
  const numFormatado = String(recibo.numero).padStart(4, '0')
  if (recibo.data) {
    const ano = recibo.data.slice(0, 4)
    if (/^\d{4}$/.test(ano)) {
      return `Recibo-${ano}-${numFormatado}.pdf`
    }
  }
  return `Recibo-${numFormatado}.pdf`
}

/**
 * Mantido para compatibilidade com chamadas legadas
 */
export type LayoutRecibo = 'a4' | 'carne'

export interface ViaCarneInfo {
  numeroVia: 1 | 2 | 3
  destinatarioVia: string
}

export const VIAS_CARNE: ViaCarneInfo[] = [
  { numeroVia: 1, destinatarioVia: '1ª via — Pagador' },
  { numeroVia: 2, destinatarioVia: '2ª via — Emitente' },
  { numeroVia: 3, destinatarioVia: '3ª via — Arquivo' },
]

/**
 * Renderiza o HTML de uma via única compacta de recibo (cabe até 3 por folha A4)
 */
export function renderizarHtmlReciboCompacto(
  recibo: Recibo,
  emitente: DadosEmitenteFormatados,
): string {
  const isEntrada = recibo.natureza === 'Entrada'
  const termoAcao = isEntrada ? 'Recebemos de' : 'Pagamos a'
  const termoQuadro = isEntrada ? 'RECIBO DE RECEBIMENTO' : 'RECIBO DE PAGAMENTO'
  const extenso = valorPorExtenso(recibo.valor)
  const valorFormatado = formatarMoeda(recibo.valor)
  const dataFormatada = formatarData(recibo.data)
  const numRecibo = String(recibo.numero).padStart(5, '0')

  return `
    <div style="background-color: #ffffff; border: 2px solid #1F3864; border-radius: 6px; padding: 14px 18px; box-sizing: border-box; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; height: 320px; display: flex; flex-direction: column; justify-content: space-between;">
      <!-- Cabeçalho -->
      <div style="border-bottom: 2px solid #1F3864; padding-bottom: 8px; display: flex; justify-content: space-between; align-items: center;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <div style="background-color: #ffffff; padding: 2px 8px; border: 1px solid #e2e8f0; border-radius: 4px; display: inline-flex; align-items: center;">
            <img src="${logoSidebarImg}" alt="INFOLEGIS" style="height: 38px; width: auto; max-width: 140px; display: block; object-fit: contain;" />
          </div>
          <div style="color: #475569; font-size: 10px; line-height: 1.3;">
            <div>
              <span style="font-weight: 900; font-size: 12px; color: #1F3864;">${emitente.nomeFantasia}</span>
              <span style="font-size: 9.5px; color: #64748b;"> &bull; ${emitente.razaoSocial}</span>
            </div>
            <div style="font-weight: 700; color: #1e293b;">CNPJ: ${emitente.cnpj}</div>
            <div style="font-size: 8.5px; color: #64748b;">${emitente.cidadeUf} &bull; Tel: ${emitente.telefones}</div>
          </div>
        </div>

        <div style="text-align: right;">
          <div style="display: inline-block; background-color: #0F4C81; color: #ffffff; font-family: monospace; font-size: 10.5px; font-weight: bold; padding: 2px 8px; border-radius: 3px;">
            Nº ${numRecibo}
          </div>
          <div style="font-size: 18px; font-weight: 900; color: #1F3864; margin-top: 2px;">
            ${valorFormatado}
          </div>
          <div style="font-size: 8px; font-weight: 800; color: #B5A419; text-transform: uppercase;">
            ${termoQuadro}
          </div>
        </div>
      </div>

      <!-- Corpo -->
      <div style="font-size: 11px; color: #334155; line-height: 1.45; margin: 6px 0;">
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 5px 8px; margin-bottom: 6px; display: flex; justify-content: space-between; align-items: baseline;">
          <span style="font-size: 8px; font-weight: bold; text-transform: uppercase; color: #64748b;">Valor por Extenso:</span>
          <span style="font-size: 10.5px; font-weight: 800; font-style: italic; color: #0f172a;">(${extenso})</span>
        </div>

        <p style="margin: 0 0 5px 0;">
          <strong>${termoAcao}:</strong> <strong style="text-transform: uppercase; color: #0f172a;">${recibo.nome_pessoa}</strong>
          ${recibo.documento ? ` &bull; CPF/CNPJ: <strong>${recibo.documento}</strong>` : ''}
          ${recibo.endereco ? `<br/><span style="font-size: 9.5px; color: #64748b;">End: ${recibo.endereco}</span>` : ''}
        </p>

        <div style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 4px; padding: 5px 8px; margin-bottom: 4px; font-size: 10px; display: flex; justify-content: space-between; align-items: baseline;">
          <div><strong>Referente a:</strong> <span style="color: #0f172a;">${recibo.descricao}</span></div>
          ${recibo.forma_pagamento ? `<div style="color: #475569; font-size: 9.5px;"><strong>Forma:</strong> ${recibo.forma_pagamento}</div>` : ''}
        </div>

        ${
          recibo.observacao
            ? `
          <div style="font-size: 9px; color: #475569; font-style: italic; border-left: 2px solid #B5A419; padding: 2px 6px; background-color: #fefce8; border-radius: 0 3px 3px 0; margin-bottom: 4px;">
            <strong>Obs:</strong> ${recibo.observacao}
          </div>
        `
            : ''
        }

        <p style="font-size: 8.5px; color: #64748b; margin: 0;">
          Damos plena, geral e irrevogável quitação da quantia acima.
        </p>
      </div>

      <!-- Rodapé -->
      <div style="border-top: 1px solid #cbd5e1; padding-top: 6px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 9.5px;">
        <div style="color: #64748b;">
          <div style="font-weight: 600; color: #0f172a;">${emitente.cidadeUf}, ${dataFormatada}</div>
          <div style="font-size: 8px; color: #94a3b8; font-family: monospace;">REF: #${recibo.id ? recibo.id.slice(0, 8) : 'OFICIAL'}</div>
        </div>

        <div style="text-align: center; width: 200px;">
          <div style="border-top: 1.5px solid #1e293b; width: 100%; margin-bottom: 3px;"></div>
          <div style="font-size: 9.5px; font-weight: 800; color: #1F3864; text-transform: uppercase;">
            ${isEntrada ? emitente.nomeFantasia : recibo.nome_pessoa}
          </div>
          <div style="font-size: 8px; color: #64748b;">
            ${isEntrada ? 'Assinatura do Emitente' : 'Assinatura do Recebedor'}
          </div>
        </div>
      </div>
    </div>
  `
}

/**
 * Gera um documento PDF paginado contendo uma lista de recibos (até 3 por folha A4 empilhados)
 */
export async function baixarPdfMultiplosRecibos(
  recibos: Recibo[],
  emitente: DadosEmitenteFormatados,
  nomeArquivo = 'Recibos-Selecionados.pdf',
): Promise<void> {
  if (!recibos || recibos.length === 0) return

  // Cria o PDF no formato A4 retrato (210 x 297 mm)
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  })

  // Agrupa os recibos em blocos de até 3 por página
  const chunkSize = 3
  const paginas: Recibo[][] = []
  for (let i = 0; i < recibos.length; i += chunkSize) {
    paginas.push(recibos.slice(i, i + chunkSize))
  }

  for (let pIdx = 0; pIdx < paginas.length; pIdx++) {
    const grupo = paginas[pIdx]

    // Monta o container da página
    const container = document.createElement('div')
    container.style.position = 'fixed'
    container.style.left = '-9999px'
    container.style.top = '0'
    container.style.width = '794px' // ~210mm a 96DPI
    container.style.backgroundColor = '#ffffff'
    container.style.zIndex = '-1000'
    container.style.padding = '20px 24px'
    container.style.boxSizing = 'border-box'
    container.style.display = 'flex'
    container.style.flexDirection = 'column'
    container.style.gap = '14px'

    container.innerHTML = grupo
      .map((recibo) => renderizarHtmlReciboCompacto(recibo, emitente))
      .join('')

    document.body.appendChild(container)

    try {
      const canvas = await html2canvas(container, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        imageTimeout: 10000,
        windowWidth: 1024,
      })

      const imgData = canvas.toDataURL('image/jpeg', 0.98)
      if (pIdx > 0) {
        pdf.addPage('a4', 'portrait')
      }

      const pdfWidth = 210
      const margin = 8
      const contentWidth = pdfWidth - margin * 2
      const imgHeight = (canvas.height * contentWidth) / canvas.width

      pdf.addImage(imgData, 'JPEG', margin, margin, contentWidth, imgHeight, undefined, 'FAST')
    } finally {
      document.body.removeChild(container)
    }
  }

  pdf.save(nomeArquivo)
}

/**
 * Baixa o PDF de um recibo único (via única empilhada)
 */
export async function baixarPdfRecibo(
  recibo: Recibo,
  emitente: DadosEmitenteFormatados,
  _layout?: LayoutRecibo,
): Promise<void> {
  const nomeArquivo = getNomeArquivoRecibo(recibo)
  await baixarPdfMultiplosRecibos([recibo], emitente, nomeArquivo)
}

/**
 * Mantida para retrocompatibilidade sem quebrar imports legados
 */
export async function baixarPdfReciboCarne(
  recibo: Recibo,
  emitente: DadosEmitenteFormatados,
): Promise<void> {
  await baixarPdfRecibo(recibo, emitente)
}
