import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import type { Devedor } from '@/types/financeiro'
import type { DadosEmitenteFormatados } from '@/contexts/ConfiguracoesContext'
import { formatarMoeda, formatarData } from '@/types/financeiro'
import { getLogoInfolegisProcessadaDataUrl } from './logoInfolegis'
import { getAssinaturaProcessadaDataUrl } from './assinaturaCleiton'
import { valorPorExtenso } from './pdfRecibo'
import { formatarDataExtenso } from './documentosMatricula'

export interface NotificacaoExtrajudicialParams {
  devedor: Devedor
  emitente: DadosEmitenteFormatados
  prazoDias?: number
  observacaoExtra?: string
}

/**
 * Gera o HTML formal e juridicamente estruturado da Notificação Extrajudicial
 * com layout impresso oficial Infolegis, logo em alta definição no cabeçalho,
 * quadro de dados do credor e devedor, demonstrativo de débito e termo de notificação.
 */
export async function gerarHtmlNotificacaoExtrajudicial(
  params: NotificacaoExtrajudicialParams,
): Promise<string> {
  const { devedor, emitente, prazoDias = 5, observacaoExtra } = params
  const logoProcessada = await getLogoInfolegisProcessadaDataUrl()
  const assinaturaProcessada = await getAssinaturaProcessadaDataUrl()

  const valorExtenso = valorPorExtenso(devedor.valor_em_aberto || 0)
  const dataHojeExtenso = formatarDataExtenso()

  const cidadeUfEmitente = emitente.cidadeUf || 'Sidrolândia – MS'
  const razaoSocialEmitente = emitente.razaoSocial || 'INFOLEGIS CURSOS E ASSESSORIA LTDA'
  const nomeFantasiaEmitente = emitente.nomeFantasia || 'INFOLEGIS'
  const cnpjEmitente = emitente.cnpj || '38.070.760/0001-20'
  const enderecoEmitente = emitente.endereco || 'Rua Mato Grosso, 199 – Porto Seguro'
  const telefonesEmitente = emitente.telefones || '(67) 99932-9516'
  const emailEmitente = emitente.email || 'infolegis.cursos@gmail.com'

  const nomeDevedor = devedor.nome || 'Prezado(a)'
  const docDevedor = devedor.cpf_cnpj || 'Não informado'
  const contatoDevedor =
    [devedor.telefone, devedor.whatsapp].filter(Boolean).join(' / ') || 'Não informado'
  const emailDevedor = devedor.email || 'Não informado'
  const setorDevedor = devedor.setor || 'Geral'
  const centroCusto = devedor.centro_custo || 'Geral'
  const descricaoDivida = devedor.descricao_divida || 'Pendências financeiras contratuais'
  const parcelasAberto = devedor.parcelas_em_aberto || 1
  const dataVencimentoFmt = devedor.data_vencimento
    ? formatarData(devedor.data_vencimento)
    : 'Vencimento contratual'

  return `
    <div class="doc-page" style="width: 210mm; min-height: 297mm; padding: 18mm 20mm 16mm 20mm; box-sizing: border-box; background: #ffffff; color: #1e293b; font-family: 'Times New Roman', Times, serif; font-size: 11pt; line-height: 1.5; position: relative;">
      
      <!-- CABEÇALHO OFICIAL COM LOGO E DADOS DO CREDOR -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 14px; border-bottom: 2px solid #0F4C81; padding-bottom: 10px;">
        <tr>
          <td style="width: 32%; vertical-align: middle; padding-bottom: 8px;">
            <img src="${logoProcessada}" alt="Infolegis" style="max-height: 52px; width: auto; max-width: 170px; object-fit: contain; display: block;" />
          </td>
          <td style="width: 68%; text-align: right; vertical-align: middle; font-family: Arial, Helvetica, sans-serif; font-size: 8.5pt; color: #475569; line-height: 1.35; padding-bottom: 8px;">
            <strong style="color: #0F4C81; font-size: 10pt;">${razaoSocialEmitente}</strong><br/>
            Nome Fantasia: <strong>${nomeFantasiaEmitente}</strong> &bull; CNPJ: ${cnpjEmitente}<br/>
            ${enderecoEmitente} &bull; ${cidadeUfEmitente}<br/>
            Contatos: ${telefonesEmitente} &bull; E-mail: ${emailEmitente}
          </td>
        </tr>
      </table>

      <!-- TÍTULO CENTRAL -->
      <div style="text-align: center; margin-top: 14px; margin-bottom: 18px;">
        <h1 style="font-family: Arial, Helvetica, sans-serif; font-size: 14pt; font-weight: bold; color: #0F4C81; text-transform: uppercase; margin: 0; letter-spacing: 0.5px;">
          NOTIFICAÇÃO EXTRAJUDICIAL DE COBRANÇA
        </h1>
        <p style="font-family: Arial, Helvetica, sans-serif; font-size: 9pt; color: #64748b; margin-top: 4px; text-transform: uppercase;">
          COMUNICADO FORMAL PARA REGULARIZAÇÃO DE DÉBITO PENDENTE
        </p>
      </div>

      <!-- QUADRO: DADOS DO NOTIFICADO (DEVEDOR) -->
      <div style="border: 1px solid #cbd5e1; border-radius: 4px; margin-bottom: 16px; background: #f8fafc; padding: 10px 12px; font-family: Arial, Helvetica, sans-serif; font-size: 9pt; line-height: 1.45;">
        <div style="font-weight: bold; color: #0F4C81; text-transform: uppercase; font-size: 9.5pt; margin-bottom: 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px;">
          À(AO) NOTIFICADO(A):
        </div>
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="width: 60%; vertical-align: top;">
              <strong>Nome / Razão Social:</strong> ${nomeDevedor}<br/>
              <strong>Tipo de Cadastro:</strong> ${devedor.tipo} &bull; <strong>Setor:</strong> ${setorDevedor}
            </td>
            <td style="width: 40%; vertical-align: top;">
              <strong>CPF / CNPJ:</strong> ${docDevedor}<br/>
              <strong>Centro de Custo / Turma:</strong> ${centroCusto}
            </td>
          </tr>
          <tr>
            <td style="padding-top: 4px;">
              <strong>Telefone / WhatsApp:</strong> ${contatoDevedor}
            </td>
            <td style="padding-top: 4px;">
              <strong>E-mail:</strong> ${emailDevedor}
            </td>
          </tr>
        </table>
      </div>

      <!-- CORPO DA NOTIFICAÇÃO -->
      <div style="text-align: justify; text-indent: 2.5em; margin-bottom: 14px;">
        Pelo presente instrumento particular de <strong>NOTIFICAÇÃO EXTRAJUDICIAL</strong>, a empresa <strong>${razaoSocialEmitente}</strong>, inscrita no CNPJ sob o nº <strong>${cnpjEmitente}</strong>, doravante denominada simplesmente <strong>NOTIFICANTE</strong>, vem, perante Vossa Senhoria / Vossa Senhoria Empresarial, <strong>NOTIFICAR-LHE FORMALMENTE</strong> quanto à existência de débito vencido e não adimplido constante em seus registros contábeis e financeiros, conforme discriminado a seguir:
      </div>

      <!-- TABELA DEMONSTRATIVA DO DÉBITO -->
      <div style="margin-bottom: 16px;">
        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #0F4C81; font-family: Arial, Helvetica, sans-serif; font-size: 9pt;">
          <thead>
            <tr style="background-color: #0F4C81; color: #ffffff;">
              <th style="padding: 6px 8px; text-align: left; border-right: 1px solid #ffffff;">Descrição do Título / Origem</th>
              <th style="padding: 6px 8px; text-align: center; border-right: 1px solid #ffffff;">Parcelas</th>
              <th style="padding: 6px 8px; text-align: center; border-right: 1px solid #ffffff;">Vencimento</th>
              <th style="padding: 6px 8px; text-align: right;">Valor Atual em Aberto</th>
            </tr>
          </thead>
          <tbody>
            <tr style="border-bottom: 1px solid #cbd5e1; background-color: #ffffff;">
              <td style="padding: 8px; border-right: 1px solid #cbd5e1;">
                <strong>${descricaoDivida}</strong><br/>
                <span style="font-size: 8pt; color: #64748b;">Origem: Setor ${setorDevedor} &bull; Referência: ${centroCusto}</span>
              </td>
              <td style="padding: 8px; text-align: center; border-right: 1px solid #cbd5e1;">
                ${parcelasAberto} em aberto
              </td>
              <td style="padding: 8px; text-align: center; border-right: 1px solid #cbd5e1;">
                ${dataVencimentoFmt}
              </td>
              <td style="padding: 8px; text-align: right; font-weight: bold; color: #b91c1c; font-size: 10pt;">
                ${formatarMoeda(devedor.valor_em_aberto || 0)}
              </td>
            </tr>
            <tr style="background-color: #f1f5f9; font-weight: bold;">
              <td colspan="3" style="padding: 7px 8px; text-align: right; border-right: 1px solid #cbd5e1; color: #1e293b;">
                VALOR TOTAL CONSOLIDADO DEVIDO:
              </td>
              <td style="padding: 7px 8px; text-align: right; color: #0F4C81; font-size: 11pt;">
                ${formatarMoeda(devedor.valor_em_aberto || 0)}
              </td>
            </tr>
          </tbody>
        </table>
        <div style="font-size: 8.5pt; font-style: italic; color: #475569; margin-top: 4px; text-align: right;">
          Valor por extenso: <strong>${valorExtenso}</strong>.
        </div>
      </div>

      <!-- TEXTO DE PRAZO E ADVERTÊNCIA LEGAL -->
      <div style="text-align: justify; text-indent: 2.5em; margin-bottom: 12px;">
        Tendo em vista as reiteradas tentativas amigáveis de contato sem a devida quitação ou formalização de acordo, serve a presente para conceder a V. Sa. o <strong>improrrogável prazo de ${prazoDias} (${prazoDias === 5 ? 'cinco' : prazoDias}) dias corridos</strong>, a contar do recebimento deste comunicado, para que proceda à liquidação integral do saldo devedor ou entre em contato com nosso departamento financeiro para regularização negociada.
      </div>

      <div style="text-align: justify; text-indent: 2.5em; margin-bottom: 14px;">
        Fica V. Sa. cientificado(a) de que o não atendimento ao presente aviso dentro do prazo estipulado ensejará a imediata adoção de todas as medidas administrativas e judiciais legalmente admitidas, incluindo, sem limitação, a inclusão do débito junto aos órgãos de proteção ao crédito (SPC/Serasa), o protesto do título em Cartório de Protesto competente e a propositura da competente <strong>Ação de Cobrança / Execução de Título Extrajudicial</strong> perante o Poder Judiciário, com incidência de juros moratórios, correção monetária, custas processuais e honorários advocatícios cabíveis.
      </div>

      ${
        observacaoExtra
          ? `<div style="padding: 8px 10px; background-color: #fffbeb; border: 1px solid #fef3c7; border-radius: 4px; font-size: 9pt; margin-bottom: 14px; text-align: justify;">
              <strong>Observação complementar:</strong> ${observacaoExtra}
            </div>`
          : ''
      }

      <div style="text-align: justify; text-indent: 2.5em; margin-bottom: 24px;">
        Caso o adimplemento da obrigação discriminada tenha ocorrido recentemente, solicitamos a fineza de desconsiderar esta notificação, procedendo ao envio urgente do correspondente comprovante de liquidação para os contatos oficiais acima indicados, para baixa definitiva nos registros internos da NOTIFICANTE.
      </div>

      <!-- LOCAL, DATA E ASSINATURA -->
      <div style="margin-top: 24px; text-align: center;">
        <p style="margin-bottom: 18px; font-size: 11pt;">
          ${cidadeUfEmitente}, ${dataHojeExtenso}.
        </p>

        <div style="display: inline-block; text-align: center; min-width: 280px;">
          <img src="${assinaturaProcessada}" alt="Assinatura" class="img-assinatura-cleiton" style="max-height: 48px; width: auto; display: block; margin: 0 auto -8px auto; filter: brightness(0%) contrast(200%); -webkit-filter: brightness(0%) contrast(200%);" />
          <div style="border-top: 1.5px solid #0F4C81; padding-top: 4px; margin-top: 4px;">
            <strong style="color: #0F4C81; font-family: Arial, Helvetica, sans-serif; font-size: 10pt; display: block;">
              ${razaoSocialEmitente}
            </strong>
            <span style="font-family: Arial, Helvetica, sans-serif; font-size: 8.5pt; color: #64748b; display: block;">
              Departamento de Cobrança e Gestão Financeira
            </span>
            <span style="font-family: Arial, Helvetica, sans-serif; font-size: 8.5pt; color: #64748b;">
              CNPJ: ${cnpjEmitente}
            </span>
          </div>
        </div>
      </div>

      <!-- RODAPÉ DA FOLHA -->
      <div style="position: absolute; bottom: 12mm; left: 20mm; right: 20mm; border-top: 1px solid #e2e8f0; padding-top: 6px; font-family: Arial, Helvetica, sans-serif; font-size: 7.5pt; color: #94a3b8; text-align: center;">
        Documento gerado eletronicamente pelo Sistema Financeiro Infolegis &bull; Autenticidade e integridade resguardadas.
      </div>
    </div>
  `
}

/**
 * Renderiza e baixa a Notificação Extrajudicial em formato PDF
 */
export async function baixarPdfNotificacaoExtrajudicial(
  params: NotificacaoExtrajudicialParams,
): Promise<void> {
  const html = await gerarHtmlNotificacaoExtrajudicial(params)
  const devedorNomeSanitizado = (params.devedor.nome || 'Devedor')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .trim()
  const nomeArquivo = `Notificacao_Extrajudicial_${devedorNomeSanitizado}.pdf`

  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '0'
  container.style.width = '210mm'
  container.style.backgroundColor = '#ffffff'
  container.style.zIndex = '-9999'
  container.innerHTML = html

  document.body.appendChild(container)

  try {
    const pagina = container.querySelector<HTMLElement>('.doc-page') || container

    // Aguardar imagens carregarem
    const imagens = Array.from(pagina.querySelectorAll('img'))
    await Promise.all(
      imagens.map((img) => {
        if (img.complete) return Promise.resolve()
        return new Promise<void>((resolve) => {
          img.onload = () => resolve()
          img.onerror = () => resolve()
        })
      }),
    )

    const canvas = await html2canvas(pagina, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      imageTimeout: 10000,
      windowWidth: 1024,
    })

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    })

    const pdfWidth = 210
    const pdfHeight = 297
    const margin = 10
    const contentWidth = pdfWidth - margin * 2

    const imgData = canvas.toDataURL('image/jpeg', 0.98)
    const imgHeight = (canvas.height * contentWidth) / canvas.width

    pdf.addImage(
      imgData,
      'JPEG',
      margin,
      margin,
      contentWidth,
      Math.min(imgHeight, pdfHeight - margin * 2),
      undefined,
      'FAST',
    )
    pdf.save(nomeArquivo)
  } finally {
    document.body.removeChild(container)
  }
}
