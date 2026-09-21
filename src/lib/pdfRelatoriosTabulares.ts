import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import type { DadosEmitenteFormatados } from '@/contexts/ConfiguracoesContext'
import { getLogoInfolegisProcessadaDataUrl } from './logoInfolegis'
import { formatarDataExtenso } from './documentosMatricula'

export interface ExportarRelatorioTabularParams {
  tituloRelatorio: string
  subtitulo?: string
  periodoStr?: string
  emitente: DadosEmitenteFormatados
  tabelaElementId: string
  nomeArquivoBase: string
  orientacao?: 'portrait' | 'landscape'
}

/**
 * Captura o elemento da tabela estilizada do relatório, aplica o cabeçalho oficial
 * da Infolegis (logo + dados do emitente + período) e gera o PDF via jsPDF + html2canvas.
 */
export async function exportarRelatorioTabularPdf(
  params: ExportarRelatorioTabularParams,
): Promise<void> {
  const {
    tituloRelatorio,
    subtitulo,
    periodoStr,
    emitente,
    tabelaElementId,
    nomeArquivoBase,
    orientacao = 'landscape',
  } = params

  const targetEl = document.getElementById(tabelaElementId)
  if (!targetEl) {
    throw new Error(`Elemento de relatório com id #${tabelaElementId} não foi encontrado.`)
  }

  const logoProcessada = await getLogoInfolegisProcessadaDataUrl()
  const dataEmissao = new Date().toLocaleString('pt-BR')
  const dataHojeExtenso = formatarDataExtenso()

  const cidadeUfEmitente = emitente.cidadeUf || 'Sidrolândia – MS'
  const razaoSocialEmitente = emitente.razaoSocial || 'INFOLEGIS CURSOS E ASSESSORIA LTDA'
  const nomeFantasiaEmitente = emitente.nomeFantasia || 'INFOLEGIS'
  const cnpjEmitente = emitente.cnpj || '38.070.760/0001-20'
  const enderecoEmitente = emitente.endereco || 'Rua Mato Grosso, 199 – Porto Seguro'
  const telefonesEmitente = emitente.telefones || '(67) 99951-8883'
  const emailEmitente = emitente.email || 'infolegis.cursos@gmail.com'

  const cloneTableHtml = targetEl.innerHTML

  const isLandscape = orientacao === 'landscape'
  const docWidthMm = isLandscape ? 297 : 210
  const docHeightMm = isLandscape ? 210 : 297
  const docWidthPx = isLandscape ? 1120 : 800

  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '0'
  container.style.width = `${docWidthPx}px`
  container.style.backgroundColor = '#ffffff'
  container.style.zIndex = '-9999'
  container.style.padding = '24px 28px'
  container.style.fontFamily =
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  container.style.color = '#1e293b'

  container.innerHTML = `
    <div style="background-color: #ffffff; border: 2px solid #0F4C81; border-radius: 8px; padding: 22px; box-sizing: border-box;">
      <!-- CABEÇALHO OFICIAL INFOLEGIS -->
      <table style="width: 100%; border-collapse: collapse; border-bottom: 2px solid #0F4C81; padding-bottom: 14px; margin-bottom: 14px;">
        <tr>
          <td style="width: 25%; vertical-align: middle;">
            <img src="${logoProcessada}" alt="Infolegis" style="max-height: 52px; width: auto; max-width: 180px; object-fit: contain; display: block;" />
          </td>
          <td style="width: 45%; vertical-align: middle; font-size: 8.5pt; color: #475569; line-height: 1.35; padding: 0 12px; border-left: 1px solid #cbd5e1;">
            <strong style="color: #0F4C81; font-size: 10pt;">${razaoSocialEmitente}</strong><br/>
            Nome Fantasia: <strong>${nomeFantasiaEmitente}</strong> &bull; CNPJ: ${cnpjEmitente}<br/>
            ${enderecoEmitente} &bull; ${cidadeUfEmitente}<br/>
            Contatos: ${telefonesEmitente} &bull; E-mail: ${emailEmitente}
          </td>
          <td style="width: 30%; text-align: right; vertical-align: middle; border-left: 1px solid #cbd5e1; padding-left: 12px;">
            <div style="display: inline-block; background-color: #0F4C81; border-radius: 4px; padding: 3px 8px; font-size: 9pt; font-weight: bold; color: #ffffff; text-transform: uppercase;">
              ${tituloRelatorio}
            </div>
            ${periodoStr ? `<div style="font-size: 9pt; font-weight: bold; color: #0F4C81; margin-top: 5px;">Período: ${periodoStr}</div>` : ''}
            <div style="font-size: 8pt; color: #64748b; margin-top: 3px;">Emissão: ${dataEmissao}</div>
          </td>
        </tr>
      </table>

      ${
        subtitulo
          ? `<div style="font-size: 9pt; color: #475569; margin-bottom: 12px; font-style: italic;">${subtitulo}</div>`
          : ''
      }

      <!-- CONTEÚDO DA TABELA DO RELATÓRIO -->
      <div class="relatorio-export-content" style="font-size: 8.5pt;">
        ${cloneTableHtml}
      </div>

      <!-- RODAPÉ DE AUTENTICAÇÃO -->
      <div style="margin-top: 18px; padding-top: 8px; border-top: 1px dotted #cbd5e1; display: flex; justify-content: space-between; font-size: 7.5pt; color: #94a3b8;">
        <span>Relatório emitido eletronicamente via Sistema Financeiro Infolegis</span>
        <span style="font-family: monospace; color: #64748b;">
          ${cidadeUfEmitente}, ${dataHojeExtenso}
        </span>
      </div>
    </div>
  `

  document.body.appendChild(container)

  try {
    const imagens = Array.from(container.querySelectorAll('img'))
    await Promise.all(
      imagens.map((img) => {
        if (img.complete) return Promise.resolve()
        return new Promise<void>((resolve) => {
          img.onload = () => resolve()
          img.onerror = () => resolve()
        })
      }),
    )

    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      imageTimeout: 10000,
      windowWidth: docWidthPx + 50,
    })

    const pdf = new jsPDF({
      orientation: orientacao,
      unit: 'mm',
      format: 'a4',
    })

    const margin = 8
    const contentWidth = docWidthMm - margin * 2
    const imgData = canvas.toDataURL('image/jpeg', 0.98)
    const imgHeight = (canvas.height * contentWidth) / canvas.width

    if (imgHeight <= docHeightMm - margin * 2) {
      pdf.addImage(imgData, 'JPEG', margin, margin, contentWidth, imgHeight, undefined, 'FAST')
    } else {
      let position = margin
      let remainingHeight = imgHeight

      pdf.addImage(imgData, 'JPEG', margin, position, contentWidth, imgHeight, undefined, 'FAST')
      remainingHeight -= docHeightMm - margin * 2

      while (remainingHeight > 0) {
        position -= docHeightMm - margin * 2
        pdf.addPage()
        pdf.addImage(imgData, 'JPEG', margin, position, contentWidth, imgHeight, undefined, 'FAST')
        remainingHeight -= docHeightMm - margin * 2
      }
    }

    const dataSanitizada = new Date().toISOString().slice(0, 10)
    pdf.save(`${nomeArquivoBase}_${dataSanitizada}.pdf`)
  } finally {
    document.body.removeChild(container)
  }
}
