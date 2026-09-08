import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import type { Recibo } from '@/types/financeiro'
import type { DadosEmitenteFormatados } from '@/contexts/ConfiguracoesContext'
import { formatarMoeda, formatarData } from '@/types/financeiro'
import { logoHorizontalImg } from '@/components/InfolegisLogo'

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
  const margin = 10 // 10mm de margem
  const contentWidth = pdfWidth - margin * 2

  // Mantém proporção da imagem
  const imgWidth = contentWidth
  const imgHeight = (canvas.height * imgWidth) / canvas.width

  // Centraliza verticalmente se couber em 1 página
  const yPosition = imgHeight < pdfHeight - margin * 2 ? margin + 5 : margin

  pdf.addImage(imgData, 'JPEG', margin, yPosition, imgWidth, imgHeight, undefined, 'FAST')
  pdf.save(nomeArquivo)
}

/**
 * Cria um elemento de recibo isolado no DOM, executa o html2canvas + jsPDF e remove-o.
 * Permite gerar o PDF fielmente mesmo que o modal não esteja aberto na tela.
 */
export async function baixarPdfRecibo(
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
      <!-- Cabeçalho Oficial Infolegis -->
      <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1F3864; padding-bottom: 20px; gap: 20px;">
        <!-- Logo e Dados da Empresa -->
        <div style="display: flex; align-items: center; gap: 16px; flex: 1;">
          <div style="background-color: #ffffff; padding: 4px; border: 1px solid #e2e8f0; border-radius: 6px; flex-shrink: 0;">
            <img src="${logoHorizontalImg}" alt="INFOLEGIS" style="height: 56px; width: auto; max-width: 180px; display: block; object-fit: contain;" />
          </div>
          <div style="border-left: 1px solid #cbd5e1; padding-left: 14px; font-size: 11px; color: #475569; line-height: 1.35;">
            <div style="display: flex; align-items: baseline; gap: 8px; margin-bottom: 2px;">
              <span style="font-weight: 900; font-size: 14px; color: #1F3864; letter-spacing: -0.02em;">
                ${emitente.nomeFantasia}
              </span>
              <span style="font-size: 11px; font-weight: 500; color: #334155;">
                &bull; ${emitente.razaoSocial}
              </span>
            </div>
            <div style="font-size: 11px; font-weight: 700; color: #1e293b; margin-bottom: 2px;">
              <strong>CNPJ:</strong> ${emitente.cnpj}
            </div>
            <div style="font-size: 10.5px; color: #475569; margin-bottom: 3px;">
              📍 ${emitente.endereco}
            </div>
            <div style="display: flex; gap: 14px; font-size: 10.5px; color: #475569;">
              <span>📞 ${emitente.telefones}</span>
              <span>✉️ ${emitente.email}</span>
            </div>
          </div>
        </div>

        <!-- Bloco de Destaque: Número, Valor e Natureza -->
        <div style="text-align: right; border-left: 2px solid #1F3864; padding-left: 20px; min-width: 180px; flex-shrink: 0;">
          <div style="display: inline-block; background-color: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 4px; padding: 4px 10px; font-family: monospace; font-size: 12px; font-weight: bold; color: #1F3864;">
            Nº ${numRecibo}
          </div>
          <div style="margin-top: 8px; font-size: 24px; font-weight: 900; color: #1F3864; letter-spacing: -0.02em;">
            ${valorFormatado}
          </div>
          <div style="font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 800; color: #B5A419; margin-top: 2px;">
            ${termoQuadro}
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
          ${recibo.documento ? ` &bull; CPF/CNPJ: <strong>${recibo.documento}</strong>` : ''},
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
