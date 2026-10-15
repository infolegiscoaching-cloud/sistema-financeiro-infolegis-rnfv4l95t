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
 * Gera o documento PDF a partir de um elemento HTML renderizado
 */
export async function gerarPdfDeElemento(
  elemento: HTMLElement,
  nomeArquivo: string,
): Promise<void> {
  // Aguarda imagens estarem carregadas
  const imagens = Array.from(elemento.querySelectorAll('img'))
  await Promise.all(
    imagens.map((img) => {
      if (img.complete) return Promise.resolve()
      return new Promise<void>((resolve) => {
        img.onload = () => resolve()
        img.onerror = () => resolve()
      })
    }),
  )

  const canvas = await html2canvas(elemento, {
    scale: 2, // Alta resolução (2x / 192 DPI approx)
    useCORS: true,
    allowTaint: true,
    backgroundColor: '#ffffff',
    logging: false,
    imageTimeout: 10000,
    windowWidth: 1024,
  })

  const imgData = canvas.toDataURL('image/jpeg', 0.98)

  // A4 portrait: 210 x 297 mm
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  })

  const pdfWidth = 210
  const pdfHeight = 297
  const margin = 5 // 5mm de margem para folha inteira
  const contentWidth = pdfWidth - margin * 2

  // Mantém proporção da imagem
  const imgWidth = contentWidth
  const imgHeight = (canvas.height * imgWidth) / canvas.width

  // Centraliza verticalmente se couber em 1 página
  const yPosition = imgHeight < pdfHeight - margin * 2 ? margin + 3 : margin

  pdf.addImage(imgData, 'JPEG', margin, yPosition, imgWidth, imgHeight, undefined, 'FAST')
  pdf.save(nomeArquivo)
}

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
 * Cria um elemento de recibo isolado no DOM, executa o html2canvas + jsPDF e remove-o.
 * Permite gerar o PDF fielmente mesmo que o modal não esteja aberto na tela.
 */
export async function baixarPdfRecibo(
  recibo: Recibo,
  emitente: DadosEmitenteFormatados,
  layout: LayoutRecibo = 'a4',
): Promise<void> {
  if (layout === 'carne') {
    await baixarPdfReciboCarne(recibo, emitente)
    return
  }
  const isEntrada = recibo.natureza === 'Entrada'
  const termoAcao = isEntrada ? 'Recebemos de' : 'Pagamos a'
  const termoQuadro = isEntrada ? 'RECIBO DE RECEBIMENTO' : 'RECIBO DE PAGAMENTO'
  const extenso = valorPorExtenso(recibo.valor)
  const valorFormatado = formatarMoeda(recibo.valor)
  const dataFormatada = formatarData(recibo.data)
  const numRecibo = String(recibo.numero).padStart(5, '0')
  const nomeArquivo = getNomeArquivoRecibo(recibo)

  // Container temporário oculto na tela (fora da viewport) com dimensões fixas de folha/recibo
  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '0'
  container.style.width = '820px'
  container.style.backgroundColor = '#ffffff'
  container.style.zIndex = '-1000'
  container.style.padding = '24px'
  container.style.fontFamily =
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  container.style.color = '#1e293b'

  // Monta a estrutura HTML exata com inline styles e classes Tailwind compatíveis
  container.innerHTML = `
    <div style="background-color: #ffffff; border: 2px solid #1F3864; border-radius: 8px; padding: 28px; box-sizing: border-box;">
      <!-- Cabeçalho Oficial Infolegis: Logo Maior Centralizada + Bloco de Dados Organizado -->
      <div style="border-bottom: 2px solid #1F3864; padding-bottom: 18px; margin-bottom: 18px;">
        <!-- Logo Maior e Centralizada -->
        <div style="display: flex; justify-content: center; align-items: center; margin-bottom: 12px;">
          <div style="background-color: #ffffff; padding: 6px 16px; border: 1px solid #e2e8f0; border-radius: 8px; display: inline-flex; justify-content: center; align-items: center; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
            <img src="${logoSidebarImg}" alt="INFOLEGIS" style="height: 74px; width: auto; max-width: 280px; display: block; object-fit: contain;" />
          </div>
        </div>

        <!-- Dados do Emitente Centralizados e Organizados -->
        <div style="text-align: center; color: #475569; font-size: 11px; line-height: 1.5; max-width: 680px; margin: 0 auto;">
          <div style="margin-bottom: 2px;">
            <span style="font-weight: 900; font-size: 15px; color: #1F3864; letter-spacing: -0.01em;">
              ${emitente.nomeFantasia}
            </span>
            <span style="font-size: 12px; font-weight: 600; color: #334155; margin-left: 6px;">
              &bull; ${emitente.razaoSocial}
            </span>
          </div>
          <div style="font-size: 11.5px; font-weight: 700; color: #1e293b; margin-bottom: 3px;">
            CNPJ: <span style="font-family: monospace, sans-serif; font-weight: 700;">${emitente.cnpj}</span>
          </div>
          <div style="font-size: 11px; color: #475569; margin-bottom: 3px;">
            ${emitente.endereco} &bull; ${emitente.cidadeUf}${emitente.cep ? ` &bull; CEP ${emitente.cep}` : ''}
          </div>
          <div style="display: flex; justify-content: center; align-items: center; gap: 16px; font-size: 11px; color: #475569;">
            <span>Telefone: <strong>${emitente.telefones}</strong></span>
            <span>&bull;</span>
            <span>E-mail: <strong>${emitente.email}</strong></span>
          </div>
        </div>

        <!-- Faixa de Destaque: Número, Natureza e Valor Formatado -->
        <div style="margin-top: 14px; padding-top: 12px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; align-items: center;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <div style="display: inline-block; background-color: #0F4C81; border-radius: 4px; padding: 4px 12px; font-family: monospace; font-size: 13px; font-weight: bold; color: #ffffff;">
              Nº ${numRecibo}
            </div>
            <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 800; color: #B5A419;">
              ${termoQuadro}
            </div>
          </div>
          <div style="font-size: 24px; font-weight: 900; color: #1F3864; letter-spacing: -0.02em;">
            ${valorFormatado}
          </div>
        </div>
      </div>

      <!-- Corpo do Recibo -->
      <div style="margin-top: 22px; font-size: 13px; color: #334155; line-height: 1.6;">
        <!-- Bloco Valor Extenso -->
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 14px; margin-bottom: 16px;">
          <span style="font-size: 9.5px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; display: block; margin-bottom: 2px;">
            Valor por Extenso
          </span>
          <span style="font-size: 13.5px; font-weight: 800; font-style: italic; color: #0f172a;">
            (${extenso})
          </span>
        </div>

        <!-- Declaração -->
        <p style="margin: 0 0 16px 0; font-size: 13.5px; line-height: 1.65; color: #1e293b;">
          <strong>${termoAcao}:</strong> <strong style="color: #0f172a; text-transform: uppercase;">${recibo.nome_pessoa}</strong>
          ${recibo.documento ? ` &bull; CPF/CNPJ: <strong>${recibo.documento}</strong>` : ''}
          ${recibo.endereco ? `<br/><span style="font-size: 12px; color: #64748b;"><strong>Endereço:</strong> ${recibo.endereco}</span>` : ''},
          a importância supra discriminada de <strong style="color: #0f172a;">${valorFormatado}</strong> (${extenso}).
        </p>

        <!-- Detalhes do Pagamento -->
        <div style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 14px; margin-bottom: 14px; font-size: 12.5px;">
          <div style="margin-bottom: 4px;">
            <strong style="color: #1e293b;">Referente a:</strong> <span style="color: #0f172a; font-weight: 500;">${recibo.descricao}</span>
          </div>
          ${
            recibo.forma_pagamento
              ? `<div style="color: #475569; font-size: 12px; margin-bottom: 3px;">
                  <strong style="color: #334155;">Forma de liquidação:</strong> ${recibo.forma_pagamento}
                </div>`
              : ''
          }
          ${
            recibo.origem
              ? `<div style="color: #64748b; font-size: 11px;">
                  <strong>Modalidade / Origem:</strong> ${recibo.origem} ${
                    recibo.tipo === 'Vinculado' ? '(Lançamento vinculado ao módulo financeiro)' : ''
                  }
                </div>`
              : ''
          }
        </div>

        ${
          recibo.observacao
            ? `<div style="font-size: 12px; color: #475569; font-style: italic; border-left: 3px solid #B5A419; padding: 6px 10px; background-color: #fefce8; border-radius: 0 4px 4px 0; margin-bottom: 14px;">
                <strong style="color: #1e293b; font-style: normal;">Observação:</strong> ${recibo.observacao}
              </div>`
            : ''
        }

        <p style="font-size: 11.5px; color: #475569; padding-top: 10px; border-top: 1px solid #f1f5f9; margin: 0;">
          Para clareza e firmeza do que foi ajustado, firmamos o presente recibo dando plena, geral e irrevogável quitação da quantia acima discriminada.
        </p>
      </div>

      <!-- Data e Assinatura -->
      <div style="margin-top: 32px; padding-top: 20px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; align-items: flex-end;">
        <div style="font-size: 11.5px; color: #475569; line-height: 1.45;">
          <p style="margin: 0; font-weight: bold; color: #1e293b;">Local e Data:</p>
          <p style="margin: 2px 0; font-weight: 600; color: #0f172a; font-size: 12px;">
            ${emitente.cidadeUf}, ${dataFormatada}
          </p>
          <p style="margin: 0; font-size: 10px; color: #94a3b8;">
            Emitente: ${emitente.nomeFantasia} &bull; CNPJ ${emitente.cnpj}
          </p>
        </div>

        <div style="text-align: center; width: 280px;">
          <div style="border-top: 2px solid #1e293b; width: 100%; margin-bottom: 6px;"></div>
          <p style="margin: 0; font-size: 12px; font-weight: 800; color: #1F3864; text-transform: uppercase; letter-spacing: 0.02em;">
            ${isEntrada ? `${emitente.nomeFantasia} — ${emitente.razaoSocial}` : recibo.nome_pessoa}
          </p>
          <p style="margin: 2px 0 0 0; font-size: 10px; color: #64748b; font-weight: 500;">
            ${isEntrada ? 'Assinatura do Emitente / Responsável' : 'Assinatura do Recebedor'}
          </p>
        </div>
      </div>

      <!-- Rodapé de Autenticação -->
      <div style="margin-top: 22px; padding-top: 10px; border-top: 1px dotted #cbd5e1; display: flex; justify-content: space-between; font-size: 9.5px; color: #94a3b8;">
        <span>Recibo emitido eletronicamente via Sistema Financeiro Infolegis</span>
        <span style="font-family: monospace; color: #64748b; font-weight: 500;">
          REF: #${recibo.id ? recibo.id.slice(0, 8) : 'OFICIAL'} &bull; ${emitente.cidadeUf}
        </span>
      </div>
    </div>
  `

  document.body.appendChild(container)

  try {
    await gerarPdfDeElemento(container, nomeArquivo)
  } finally {
    document.body.removeChild(container)
  }
}

/**
 * Gera PDF no formato Carnê: folha A4 com exatamente 3 vias lado a lado (colunas verticais de 90mm x 200mm)
 * com linhas de corte pontilhadas entre elas.
 */
export async function baixarPdfReciboCarne(
  recibo: Recibo,
  emitente: DadosEmitenteFormatados,
): Promise<void> {
  const isEntrada = recibo.natureza === 'Entrada'
  const termoAcao = isEntrada ? 'Recebemos de' : 'Pagamos a'
  const termoQuadro = isEntrada ? 'RECIBO DE RECEBIMENTO' : 'RECIBO DE PAGAMENTO'
  const extenso = valorPorExtenso(recibo.valor)
  const valorFormatado = formatarMoeda(recibo.valor)
  const dataFormatada = formatarData(recibo.data)
  const numRecibo = String(recibo.numero).padStart(5, '0')
  const nomeArquivo = getNomeArquivoRecibo(recibo).replace('.pdf', '-Carne.pdf')

  // Renderiza uma única via carnê (coluna compacta 90mm de largura)
  const renderizarHtmlViaCarne = (via: ViaCarneInfo) => `
    <div style="width: 320px; box-sizing: border-box; padding: 12px; background: #ffffff; border: 1.5px solid #1F3864; border-radius: 6px; display: flex; flex-direction: column; justify-content: space-between; min-height: 720px; position: relative;">
      
      <!-- Faixa da Via (1ª via / 2ª via / 3ª via) -->
      <div style="background: #1F3864; color: #ffffff; text-align: center; font-size: 10px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; padding: 3px 6px; border-radius: 3px; margin-bottom: 8px;">
        ${via.destinatarioVia}
      </div>

      <!-- Topo: Logo + Identificação Emitente Compacta -->
      <div style="border-bottom: 1.5px solid #1F3864; padding-bottom: 8px; margin-bottom: 8px; text-align: center;">
        <div style="display: flex; justify-content: center; align-items: center; margin-bottom: 4px;">
          <img src="${logoSidebarImg}" alt="INFOLEGIS" style="height: 42px; width: auto; max-width: 170px; display: block; object-fit: contain;" />
        </div>
        <div style="font-size: 10.5px; font-weight: 900; color: #1F3864; line-height: 1.1;">
          ${emitente.nomeFantasia}
        </div>
        <div style="font-size: 9px; color: #475569; margin-top: 1px;">
          CNPJ: ${emitente.cnpj}
        </div>
        <div style="font-size: 8.5px; color: #64748b; line-height: 1.2; margin-top: 2px;">
          ${emitente.cidadeUf} &bull; Tel: ${emitente.telefones}
        </div>

        <!-- Faixa de Destaque: Número e Valor -->
        <div style="margin-top: 6px; padding-top: 6px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; align-items: center;">
          <div style="text-align: left;">
            <span style="display: inline-block; background-color: #0F4C81; color: #ffffff; font-family: monospace; font-size: 10px; font-weight: bold; padding: 2px 6px; border-radius: 3px;">
              Nº ${numRecibo}
            </span>
            <span style="display: block; font-size: 8px; font-weight: 800; color: #B5A419; text-transform: uppercase; margin-top: 1px;">
              ${termoQuadro}
            </span>
          </div>
          <div style="font-size: 15px; font-weight: 900; color: #1F3864; text-align: right; letter-spacing: -0.01em;">
            ${valorFormatado}
          </div>
        </div>
      </div>

      <!-- Conteúdo do Carnê -->
      <div style="font-size: 9.5px; color: #334155; line-height: 1.45; flex-grow: 1;">
        <!-- Valor Extenso -->
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 6px 8px; margin-bottom: 8px;">
          <span style="font-size: 7.5px; font-weight: bold; text-transform: uppercase; color: #64748b; display: block;">
            Valor por Extenso
          </span>
          <span style="font-size: 9.5px; font-weight: 800; color: #0f172a; font-style: italic;">
            (${extenso})
          </span>
        </div>

        <p style="margin: 0 0 6px 0;">
          <strong>${termoAcao}:</strong> <strong style="text-transform: uppercase; color: #0f172a;">${recibo.nome_pessoa}</strong>
          ${recibo.documento ? `<br/><span style="color: #475569;">CPF/CNPJ: <strong>${recibo.documento}</strong></span>` : ''}
          ${recibo.endereco ? `<br/><span style="color: #64748b; font-size: 8.5px;">End: ${recibo.endereco}</span>` : ''}
        </p>

        <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 4px; padding: 6px 8px; margin-bottom: 6px; font-size: 9px;">
          <div>
            <strong>Referente a:</strong> <span style="color: #0f172a;">${recibo.descricao}</span>
          </div>
          ${
            recibo.forma_pagamento
              ? `<div style="color: #475569; font-size: 8.5px; margin-top: 2px;">
                  <strong>Forma:</strong> ${recibo.forma_pagamento}
                </div>`
              : ''
          }
        </div>

        ${
          recibo.observacao
            ? `<div style="font-size: 8.5px; color: #475569; border-left: 2px solid #B5A419; padding: 3px 6px; background: #fefce8; border-radius: 0 3px 3px 0; margin-bottom: 6px;">
                <strong>Obs:</strong> ${recibo.observacao}
              </div>`
            : ''
        }

        <p style="font-size: 8px; color: #64748b; margin: 0; line-height: 1.3;">
          Damos plena e irrevogável quitação da quantia acima.
        </p>
      </div>

      <!-- Data e Assinatura -->
      <div style="margin-top: 10px; padding-top: 8px; border-top: 1px solid #cbd5e1; font-size: 9px;">
        <div style="text-align: center; color: #475569; margin-bottom: 12px; font-size: 8.5px;">
          <strong>${emitente.cidadeUf}</strong>, ${dataFormatada}
        </div>

        <div style="text-align: center; width: 85%; margin: 0 auto;">
          <div style="border-top: 1px solid #1e293b; width: 100%; margin-bottom: 3px;"></div>
          <div style="font-size: 9px; font-weight: 800; color: #1F3864; text-transform: uppercase;">
            ${isEntrada ? emitente.nomeFantasia : recibo.nome_pessoa}
          </div>
          <div style="font-size: 7.5px; color: #64748b;">
            ${isEntrada ? 'Assinatura Emitente' : 'Assinatura Recebedor'}
          </div>
        </div>

        <div style="margin-top: 8px; padding-top: 4px; border-top: 1px dotted #cbd5e1; display: flex; justify-content: space-between; font-size: 7.5px; color: #94a3b8;">
          <span>INFOLEGIS &bull; Carnê 9x20cm</span>
          <span>#${recibo.id ? recibo.id.slice(0, 6) : 'OFICIAL'}</span>
        </div>
      </div>
    </div>
  `

  // Linha de corte vertical pontilhada com ícone de tesoura
  const linhaCorteHtml = `
    <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 28px; position: relative;">
      <div style="height: 100%; border-left: 1.5px dashed #94a3b8; width: 1px;"></div>
      <div style="position: absolute; top: 12px; background: #ffffff; padding: 2px; color: #64748b; font-size: 11px;">
        ✂
      </div>
      <div style="position: absolute; top: 50%; background: #ffffff; padding: 2px; color: #64748b; font-size: 11px; transform: translateY(-50%);">
        ✂
      </div>
      <div style="position: absolute; bottom: 12px; background: #ffffff; padding: 2px; color: #64748b; font-size: 11px;">
        ✂
      </div>
    </div>
  `

  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '0'
  container.style.width = '1060px' // Proporção da folha A4 com 3 vias de 320px + 2 divisórias de 28px
  container.style.backgroundColor = '#ffffff'
  container.style.zIndex = '-1000'
  container.style.padding = '20px 14px'
  container.style.fontFamily =
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  container.style.boxSizing = 'border-box'

  container.innerHTML = `
    <div style="display: flex; flex-direction: row; justify-content: space-between; align-items: stretch; background: #ffffff;">
      ${renderizarHtmlViaCarne(VIAS_CARNE[0])}
      ${linhaCorteHtml}
      ${renderizarHtmlViaCarne(VIAS_CARNE[1])}
      ${linhaCorteHtml}
      ${renderizarHtmlViaCarne(VIAS_CARNE[2])}
    </div>
  `

  document.body.appendChild(container)

  try {
    await gerarPdfDeElemento(container, nomeArquivo)
  } finally {
    document.body.removeChild(container)
  }
}
