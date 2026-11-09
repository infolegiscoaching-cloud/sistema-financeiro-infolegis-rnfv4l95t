import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import type { AcordoRenegociacao } from '@/types/financeiro'
import type { DadosEmitenteFormatados } from '@/contexts/ConfiguracoesContext'
import { formatarMoeda, formatarData } from '@/types/financeiro'
import { getLogoInfolegisProcessadaDataUrl } from './logoInfolegis'
import { getAssinaturaProcessadaDataUrl } from './assinaturaCleiton'
import { valorPorExtenso } from './pdfRecibo'
import { formatarDataExtenso } from './documentosMatricula'

export interface TermoAcordoParams {
  acordo: AcordoRenegociacao
  emitente: DadosEmitenteFormatados
  observacaoExtra?: string
}

/**
 * Gera o HTML formal do "TERMO DE ACORDO DE RENEGOCIAÇÃO DE DÍVIDA"
 * seguindo a identidade visual Infolegis (A4, azul #0F4C81, logo processada,
 * código RENEG-YYYY-XXXX, dados do devedor, tabelas detalhadas e assinaturas).
 */
export async function gerarHtmlTermoAcordo(params: TermoAcordoParams): Promise<string> {
  const { acordo, emitente, observacaoExtra } = params
  const logoProcessada = await getLogoInfolegisProcessadaDataUrl()
  const assinaturaProcessada = await getAssinaturaProcessadaDataUrl()

  const cidadeUfEmitente = emitente.cidadeUf || 'Sidrolândia – MS'
  const razaoSocialEmitente = emitente.razaoSocial || 'INFOLEGIS CURSOS E ASSESSORIA LTDA'
  const nomeFantasiaEmitente = emitente.nomeFantasia || 'INFOLEGIS'
  const cnpjEmitente = emitente.cnpj || '38.070.760/0001-20'
  const enderecoEmitente = emitente.endereco || 'Rua Mato Grosso, 199 – Porto Seguro'
  const telefonesEmitente = emitente.telefones || '(67) 99932-9516'
  const emailEmitente = emitente.email || 'infolegis.cursos@gmail.com'

  // Se houver contratante registrado (ex: responsável financeiro de aluno menor/dependente),
  // o termo sai no nome do Contratante legal e identifica o aluno como Beneficiário.
  const nomeContratante = acordo.contratante_nome || acordo.devedor_nome || 'Devedor'
  const docContratante = acordo.contratante_cpf_cnpj || acordo.devedor_cpf_cnpj || 'Não informado'
  const telefoneContratante =
    acordo.contratante_telefone || acordo.devedor_telefone || 'Não informado'
  const emailContratante = acordo.contratante_email || acordo.devedor_email || 'Não informado'

  const alunoBeneficiario = acordo.aluno_beneficiario_nome || ''
  const isResponsavelDiferente = Boolean(
    alunoBeneficiario &&
    alunoBeneficiario.trim().toLowerCase() !== nomeContratante.trim().toLowerCase(),
  )

  const codigoAcordo = acordo.codigo || 'RENEG'
  const dataHojeExtenso = formatarDataExtenso()

  const contasOriginais = acordo.contas_originais_detalhes || []
  const parcelas = acordo.parcelas_geradas || []

  const totalOriginal = Number(acordo.valor_total_original || 0)
  const valorEntrada = Number(acordo.valor_entrada || 0)
  const valorRenegociado = Number(acordo.valor_renegociado || 0)

  // Juros e desconto discriminados
  const numJuros = Number(acordo.valor_juros || 0)
  const tipoJuros = acordo.tipo_juros || 'reais'
  const jurosReais =
    numJuros > 0 ? (tipoJuros === 'percentual' ? (totalOriginal * numJuros) / 100 : numJuros) : 0

  const numDesconto = Number(acordo.valor_desconto || 0)
  const tipoDesconto = acordo.tipo_desconto || 'reais'
  const descontoReais =
    numDesconto > 0
      ? tipoDesconto === 'percentual'
        ? (totalOriginal * numDesconto) / 100
        : numDesconto
      : 0

  // Linhas da tabela de títulos originais
  const linhasTitulosOriginaisHtml =
    contasOriginais.length > 0
      ? contasOriginais
          .map((c, idx) => {
            const origemSetor = [c.origem, c.setor].filter(Boolean).join(' / ') || 'Cobrança Geral'
            const vencFmt = c.data_vencimento ? formatarData(c.data_vencimento) : '-'
            return `
              <tr style="border-bottom: 1px solid #cbd5e1; background-color: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
                <td style="padding: 6px 8px; border-right: 1px solid #cbd5e1; color: #1e293b;">
                  <strong>${c.descricao || 'Título em atraso'}</strong>
                  ${c.identificador_titulo ? `<span style="display: block; font-size: 8pt; color: #64748b; font-family: monospace;">Ref: ${c.identificador_titulo}</span>` : ''}
                </td>
                <td style="padding: 6px 8px; border-right: 1px solid #cbd5e1; color: #334155; font-size: 8.5pt;">
                  ${origemSetor}
                </td>
                <td style="padding: 6px 8px; text-align: center; border-right: 1px solid #cbd5e1; color: #334155;">
                  ${vencFmt}
                </td>
                <td style="padding: 6px 8px; text-align: right; font-weight: bold; color: #0F4C81;">
                  ${formatarMoeda(c.valor || 0)}
                </td>
              </tr>
            `
          })
          .join('')
      : `
        <tr>
          <td colspan="4" style="padding: 8px; text-align: center; color: #64748b;">
            Débito consolidado no valor de ${formatarMoeda(totalOriginal)}.
          </td>
        </tr>
      `

  // Linhas da tabela do cronograma de parcelas
  const linhasParcelasHtml =
    parcelas.length > 0
      ? parcelas
          .map((p, idx) => {
            const vencFmt = p.data_vencimento ? formatarData(p.data_vencimento) : '-'
            const isPaga = p.status === 'paga'
            const statusLabel =
              p.status === 'paga'
                ? 'Paga'
                : p.status === 'cancelada'
                  ? 'Cancelada'
                  : p.status === 'atrasada'
                    ? 'Em Atraso'
                    : 'Pendente'

            const statusCor = isPaga ? '#047857' : p.status === 'atrasada' ? '#b91c1c' : '#b45309'

            return `
              <tr style="border-bottom: 1px solid #cbd5e1; background-color: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
                <td style="padding: 6px 8px; text-align: center; font-weight: bold; border-right: 1px solid #cbd5e1;">
                  ${p.numero}/${acordo.numero_parcelas}
                </td>
                <td style="padding: 6px 8px; border-right: 1px solid #cbd5e1; font-family: monospace; font-size: 8.5pt; color: #0F4C81; font-weight: bold;">
                  ${p.identificador_titulo || '-'}
                </td>
                <td style="padding: 6px 8px; text-align: center; border-right: 1px solid #cbd5e1; color: #334155;">
                  ${vencFmt}
                </td>
                <td style="padding: 6px 8px; text-align: right; font-weight: bold; border-right: 1px solid #cbd5e1; color: #0F4C81;">
                  ${formatarMoeda(p.valor || 0)}
                </td>
                <td style="padding: 6px 8px; text-align: center; font-weight: bold; color: ${statusCor}; font-size: 8.5pt;">
                  ${statusLabel}
                </td>
              </tr>
            `
          })
          .join('')
      : `
        <tr>
          <td colspan="5" style="padding: 8px; text-align: center; color: #64748b;">
            Cronograma parcelado em ${acordo.numero_parcelas}x de ${formatarMoeda(valorRenegociado / (acordo.numero_parcelas || 1))}.
          </td>
        </tr>
      `

  return `
    <div class="doc-page" style="width: 210mm; min-height: 297mm; padding: 16mm 18mm 14mm 18mm; box-sizing: border-box; background: #ffffff; color: #1e293b; font-family: 'Times New Roman', Times, serif; font-size: 10pt; line-height: 1.45; position: relative;">
      
      <!-- CABEÇALHO OFICIAL COM LOGO E DADOS DO CREDOR -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 10px; border-bottom: 2px solid #0F4C81; padding-bottom: 8px;">
        <tr>
          <td style="width: 30%; vertical-align: middle; padding-bottom: 6px;">
            <img src="${logoProcessada}" alt="Infolegis" style="max-height: 48px; width: auto; max-width: 160px; object-fit: contain; display: block;" />
          </td>
          <td style="width: 70%; text-align: right; vertical-align: middle; font-family: Arial, Helvetica, sans-serif; font-size: 8pt; color: #475569; line-height: 1.3; padding-bottom: 6px;">
            <strong style="color: #0F4C81; font-size: 9.5pt;">${razaoSocialEmitente}</strong><br/>
            Nome Fantasia: <strong>${nomeFantasiaEmitente}</strong> &bull; CNPJ: ${cnpjEmitente}<br/>
            ${enderecoEmitente} &bull; ${cidadeUfEmitente}<br/>
            Contatos: ${telefonesEmitente} &bull; E-mail: ${emailEmitente}
          </td>
        </tr>
      </table>

      <!-- TÍTULO CENTRAL E CÓDIGO DO ACORDO -->
      <div style="text-align: center; margin-top: 8px; margin-bottom: 12px;">
        <h1 style="font-family: Arial, Helvetica, sans-serif; font-size: 13pt; font-weight: bold; color: #0F4C81; text-transform: uppercase; margin: 0; letter-spacing: 0.5px;">
          TERMO DE ACORDO DE RENEGOCIAÇÃO DE DÍVIDA
        </h1>
        <div style="font-family: Arial, Helvetica, sans-serif; font-size: 10pt; font-weight: bold; color: #1e293b; margin-top: 4px;">
          INSTRUMENTO PARTICULAR Nº <span style="color: #0F4C81; background: #e0f2fe; padding: 2px 8px; border-radius: 4px; font-family: monospace;">${codigoAcordo}</span>
        </div>
      </div>

      <!-- QUADRO: PARTES (CREDOR E DEVEDOR) -->
      <div style="border: 1px solid #cbd5e1; border-radius: 4px; margin-bottom: 12px; background: #f8fafc; padding: 8px 10px; font-family: Arial, Helvetica, sans-serif; font-size: 8.5pt; line-height: 1.4;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="width: 50%; vertical-align: top; padding-right: 8px; border-right: 1px solid #e2e8f0;">
              <strong style="color: #0F4C81; text-transform: uppercase; font-size: 8.5pt;">CREDOR:</strong><br/>
              <strong>Razão Social:</strong> ${razaoSocialEmitente}<br/>
              <strong>CNPJ:</strong> ${cnpjEmitente} &bull; <strong>Fantasia:</strong> ${nomeFantasiaEmitente}<br/>
              <strong>Endereço:</strong> ${enderecoEmitente}, ${cidadeUfEmitente}
            </td>
            <td style="width: 50%; vertical-align: top; padding-left: 8px;">
              <strong style="color: #0F4C81; text-transform: uppercase; font-size: 8.5pt;">${isResponsavelDiferente ? 'CONTRATANTE RESPONSÁVEL FINANCEIRO:' : 'DEVEDOR(A) / CONTRATANTE:'}</strong><br/>
              <strong>Nome / Razão Social:</strong> ${nomeContratante}<br/>
              <strong>CPF / CNPJ:</strong> ${docContratante}<br/>
              <strong>Contatos:</strong> ${telefoneContratante} &bull; ${emailContratante}
              ${
                isResponsavelDiferente
                  ? `<div style="margin-top: 3px; padding-top: 2px; border-top: 1px dashed #cbd5e1; font-size: 8pt; color: #475569;">
                      <strong>Aluno(a) Beneficiário(a):</strong> ${alunoBeneficiario}
                    </div>`
                  : ''
              }
            </td>
          </tr>
        </table>
      </div>

      <!-- PREÂMBULO -->
      <div style="text-align: justify; text-indent: 2em; margin-bottom: 10px; font-size: 9.5pt;">
        Pelo presente instrumento particular, as partes acima qualificadas têm, entre si, justo e acordado a presente <strong>RENEGOCIAÇÃO E COMPOSIÇÃO AMIGÁVEL DE DÉBITOS</strong>, que se regerá pelas cláusulas e condições seguintes:
      </div>

      <!-- CLÁUSULA PRIMEIRA: TÍTULOS ORIGINAIS -->
      <div style="margin-bottom: 10px;">
        <div style="font-family: Arial, Helvetica, sans-serif; font-weight: bold; font-size: 9pt; color: #0F4C81; text-transform: uppercase; margin-bottom: 4px;">
          CLÁUSULA 1ª – DOS TÍTULOS E VALORES ORIGINAIS OBJETO DESTE ACORDO
        </div>
        <div style="text-align: justify; margin-bottom: 6px; font-size: 9pt;">
          ${
            isResponsavelDiferente
              ? `O(A) CONTRATANTE RESPONSÁVEL FINANCEIRO, na condição de responsável pela matrícula do(a) aluno(a) beneficiário(a) <strong>${alunoBeneficiario}</strong>, reconhece expressamente e confessa a legitimidade, liquidez e exigibilidade dos débitos vencidos discriminados a seguir, os quais passam a integrar esta renegociação:`
              : 'O(A) DEVEDOR(A) / CONTRATANTE reconhece expressamente e confessa a legitimidade, liquidez e exigibilidade dos débitos vencidos discriminados a seguir, os quais passam a integrar esta renegociação:'
          }
        </div>

        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #0F4C81; font-family: Arial, Helvetica, sans-serif; font-size: 8pt; margin-bottom: 4px;">
          <thead>
            <tr style="background-color: #0F4C81; color: #ffffff;">
              <th style="padding: 5px 6px; text-align: left; border-right: 1px solid #ffffff;">Descrição do Título</th>
              <th style="padding: 5px 6px; text-align: left; border-right: 1px solid #ffffff; width: 28%;">Origem / Subdivisão</th>
              <th style="padding: 5px 6px; text-align: center; border-right: 1px solid #ffffff; width: 16%;">Venc. Original</th>
              <th style="padding: 5px 6px; text-align: right; width: 18%;">Valor (R$)</th>
            </tr>
          </thead>
          <tbody>
            ${linhasTitulosOriginaisHtml}
            <tr style="background-color: #f1f5f9; font-weight: bold; border-top: 1.5px solid #0F4C81;">
              <td colspan="3" style="padding: 5px 6px; text-align: right; border-right: 1px solid #cbd5e1; color: #1e293b;">
                TOTAL DA DÍVIDA ORIGINAL CONSOLIDADA:
              </td>
              <td style="padding: 5px 6px; text-align: right; color: #0F4C81; font-size: 9pt;">
                ${formatarMoeda(totalOriginal)}
              </td>
            </tr>
          </tbody>
        </table>
        <div style="font-size: 8pt; font-style: italic; color: #475569; text-align: right;">
          Valor por extenso: <strong>${valorPorExtenso(totalOriginal)}</strong>.
        </div>
      </div>

      <!-- CLÁUSULA SEGUNDA: CONDIÇÕES DA RENEGOCIAÇÃO -->
      <div style="margin-bottom: 10px;">
        <div style="font-family: Arial, Helvetica, sans-serif; font-weight: bold; font-size: 9pt; color: #0F4C81; text-transform: uppercase; margin-bottom: 4px;">
          CLÁUSULA 2ª – DAS CONDIÇÕES E CRONOGRAMA DE PAGAMENTO RENEGOCIADO
        </div>
        <div style="text-align: justify; margin-bottom: 6px; font-size: 9pt;">
          Mediante concessão de condições especiais, as partes estipulam que o saldo devedor será quitado da seguinte forma:
        </div>

        <!-- Box Resumo de Condições com Discriminação de Juros e Desconto -->
        <table style="width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; background-color: #f8fafc; font-family: Arial, Helvetica, sans-serif; font-size: 8pt; margin-bottom: 6px;">
          <tr>
            <td style="padding: 6px 8px; border-right: 1px solid #e2e8f0; width: 20%;">
              <span style="font-size: 7pt; color: #64748b; text-transform: uppercase; display: block;">Dívida Original</span>
              <strong style="color: #1e293b; font-size: 9.5pt;">${formatarMoeda(totalOriginal)}</strong>
            </td>
            <td style="padding: 6px 8px; border-right: 1px solid #e2e8f0; width: 20%;">
              <span style="font-size: 7pt; color: #b45309; text-transform: uppercase; display: block;">Juros / Acréscimo (+)</span>
              <strong style="color: #b45309; font-size: 9.5pt;">
                ${jurosReais > 0 ? `+${formatarMoeda(jurosReais)}${tipoJuros === 'percentual' ? ` (${numJuros}%)` : ''}` : 'R$ 0,00'}
              </strong>
            </td>
            <td style="padding: 6px 8px; border-right: 1px solid #e2e8f0; width: 20%;">
              <span style="font-size: 7pt; color: #b91c1c; text-transform: uppercase; display: block;">Desconto Concedido (−)</span>
              <strong style="color: #b91c1c; font-size: 9.5pt;">
                ${descontoReais > 0 ? `−${formatarMoeda(descontoReais)}${tipoDesconto === 'percentual' ? ` (${numDesconto}%)` : ''}` : 'R$ 0,00'}
              </strong>
            </td>
            <td style="padding: 6px 8px; border-right: 1px solid #e2e8f0; width: 20%;">
              <span style="font-size: 7pt; color: #047857; text-transform: uppercase; display: block;">Entrada</span>
              <strong style="color: #047857; font-size: 9.5pt;">${valorEntrada > 0 ? formatarMoeda(valorEntrada) : 'Sem entrada'}</strong>
            </td>
            <td style="padding: 6px 8px; width: 20%;">
              <span style="font-size: 7pt; color: #0F4C81; text-transform: uppercase; display: block;">Total a Parcelar</span>
              <strong style="color: #0F4C81; font-size: 9.5pt;">${formatarMoeda(valorRenegociado)} (${acordo.numero_parcelas}x)</strong>
            </td>
          </tr>
        </table>

        <!-- Tabela do Cronograma de Parcelas -->
        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #0F4C81; font-family: Arial, Helvetica, sans-serif; font-size: 8pt; margin-bottom: 4px;">
          <thead>
            <tr style="background-color: #0F4C81; color: #ffffff;">
              <th style="padding: 5px 6px; text-align: center; border-right: 1px solid #ffffff; width: 10%;">Parcela</th>
              <th style="padding: 5px 6px; text-align: left; border-right: 1px solid #ffffff; width: 30%;">Identificador do Título</th>
              <th style="padding: 5px 6px; text-align: center; border-right: 1px solid #ffffff; width: 20%;">Vencimento</th>
              <th style="padding: 5px 6px; text-align: right; border-right: 1px solid #ffffff; width: 22%;">Valor (R$)</th>
              <th style="padding: 5px 6px; text-align: center; width: 18%;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${linhasParcelasHtml}
            <tr style="background-color: #f1f5f9; font-weight: bold; border-top: 1.5px solid #0F4C81;">
              <td colspan="3" style="padding: 5px 6px; text-align: right; border-right: 1px solid #cbd5e1; color: #1e293b;">
                SOMA TOTAL DAS PARCELAS DO ACORDO:
              </td>
              <td style="padding: 5px 6px; text-align: right; border-right: 1px solid #cbd5e1; color: #0F4C81; font-size: 9pt;">
                ${formatarMoeda(valorRenegociado)}
              </td>
              <td style="padding: 5px 6px; text-align: center; color: #0F4C81;">
                ${acordo.numero_parcelas} parcela(s)
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- CLÁUSULAS GERAIS RESUMIDAS -->
      <div style="margin-bottom: 10px; font-size: 8.5pt; text-align: justify; line-height: 1.35;">
        <div style="font-family: Arial, Helvetica, sans-serif; font-weight: bold; font-size: 9pt; color: #0F4C81; text-transform: uppercase; margin-bottom: 3px;">
          CLÁUSULA 3ª – DAS DISPOSIÇÕES GERAIS, ATRASO E RESCISÃO
        </div>
        <p style="margin: 2px 0;">
          <strong>Parágrafo 1º – Emissão e Liquidação:</strong> As parcelas pactuadas deverão ser quitadas até a respectiva data de vencimento mediante boleto bancário emitido pelo CREDOR, transferência bancária ou chave PIX oficial.
        </p>
        <p style="margin: 2px 0;">
          <strong>Parágrafo 2º – Inadimplemento e Vencimento Antecipado:</strong> O atraso superior a 5 (cinco) dias no pagamento de qualquer uma das parcelas acarretará o vencimento antecipado de todas as parcelas vincendas, incidindo multa moratória de 2% (dois por cento), juros moratórios legais de 1% ao mês e correção monetária, facultando ao CREDOR a retomada imediata da cobrança integral da dívida, protesto em cartório e inclusão nos cadastros de proteção ao crédito (SPC/Serasa).
        </p>
        <p style="margin: 2px 0;">
          <strong>Parágrafo 3º – Quitação:</strong> A quitação plena dos débitos somente se aperfeiçoará após a efetiva liquidação e compensação bancária da última parcela prevista no presente acordo.
        </p>
        ${
          acordo.observacao || observacaoExtra
            ? `
          <div style="padding: 5px 8px; background-color: #fffbeb; border: 1px solid #fef3c7; border-radius: 4px; font-size: 8pt; margin-top: 4px;">
            <strong>Observações complementares:</strong> ${[acordo.observacao, observacaoExtra].filter(Boolean).join(' | ')}
          </div>
        `
            : ''
        }
      </div>

      <!-- LOCAL, DATA E ASSINATURAS -->
      <div style="margin-top: 18px; text-align: center;">
        <p style="margin-bottom: 14px; font-size: 9.5pt;">
          ${cidadeUfEmitente}, ${dataHojeExtenso}.
        </p>

        <table style="width: 100%; border-collapse: collapse; margin-top: 8px;">
          <tr>
            <!-- Assinatura Credor -->
            <td style="width: 48%; text-align: center; vertical-align: bottom; padding: 0 10px;">
              <img src="${assinaturaProcessada}" alt="Assinatura" class="img-assinatura-cleiton" style="max-height: 40px; width: auto; display: block; margin: 0 auto -6px auto; filter: brightness(0%) contrast(200%); -webkit-filter: brightness(0%) contrast(200%);" />
              <div style="border-top: 1.5px solid #0F4C81; padding-top: 4px;">
                <strong style="color: #0F4C81; font-family: Arial, Helvetica, sans-serif; font-size: 9pt; display: block;">
                  ${razaoSocialEmitente}
                </strong>
                <span style="font-family: Arial, Helvetica, sans-serif; font-size: 8pt; color: #64748b; display: block;">
                  Credor &bull; CNPJ: ${cnpjEmitente}
                </span>
              </div>
            </td>

            <td style="width: 4%;"></td>

            <!-- Assinatura Devedor / Contratante -->
            <td style="width: 48%; text-align: center; vertical-align: bottom; padding: 0 10px;">
              <div style="height: 34px;"></div>
              <div style="border-top: 1.5px solid #0F4C81; padding-top: 4px;">
                <strong style="color: #1e293b; font-family: Arial, Helvetica, sans-serif; font-size: 9pt; display: block;">
                  ${nomeContratante}
                </strong>
                <span style="font-family: Arial, Helvetica, sans-serif; font-size: 8pt; color: #64748b; display: block;">
                  ${isResponsavelDiferente ? `Contratante Responsável (Aluno: ${alunoBeneficiario})` : 'Devedor(a) / Contratante'} &bull; CPF/CNPJ: ${docContratante}
                </span>
              </div>
            </td>
          </tr>
        </table>
      </div>

      <!-- RODAPÉ DA FOLHA -->
      <div style="position: absolute; bottom: 8mm; left: 18mm; right: 18mm; border-top: 1px solid #e2e8f0; padding-top: 4px; font-family: Arial, Helvetica, sans-serif; font-size: 7pt; color: #94a3b8; text-align: center;">
        Acordo eletrônico registrado sob o nº ${codigoAcordo} &bull; Sistema Financeiro Infolegis &bull; Documento autêntico para efeitos jurídicos.
      </div>
    </div>
  `
}

/**
 * Renderiza e efetua o download do TERMO DE ACORDO DE RENEGOCIAÇÃO DE DÍVIDA em PDF.
 * Nome do arquivo: Acordo_<codigo>.pdf (ex.: Acordo_RENEG-2026-0001.pdf).
 */
export async function baixarPdfTermoAcordo(params: TermoAcordoParams): Promise<void> {
  const html = await gerarHtmlTermoAcordo(params)
  const codigoSanitizado = (params.acordo.codigo || 'RENEG').replace(/[^a-zA-Z0-9_-]/g, '_').trim()
  const nomeArquivo = `Acordo_${codigoSanitizado}.pdf`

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
    const margin = 8
    const contentWidth = pdfWidth - margin * 2

    const imgData = canvas.toDataURL('image/jpeg', 0.98)
    const imgHeight = (canvas.height * contentWidth) / canvas.width

    if (imgHeight <= pdfHeight - margin * 2) {
      pdf.addImage(imgData, 'JPEG', margin, margin, contentWidth, imgHeight, undefined, 'FAST')
    } else {
      let position = margin
      let remainingHeight = imgHeight

      pdf.addImage(imgData, 'JPEG', margin, position, contentWidth, imgHeight, undefined, 'FAST')
      remainingHeight -= pdfHeight - margin * 2

      while (remainingHeight > 0) {
        position -= pdfHeight - margin * 2
        pdf.addPage()
        pdf.addImage(imgData, 'JPEG', margin, position, contentWidth, imgHeight, undefined, 'FAST')
        remainingHeight -= pdfHeight - margin * 2
      }
    }

    pdf.save(nomeArquivo)
  } finally {
    document.body.removeChild(container)
  }
}
