import * as XLSX from 'xlsx'
import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import type { DadosEmitenteFormatados } from '@/contexts/ConfiguracoesContext'
import { logoHorizontalImg } from '@/components/InfolegisLogo'
import { formatarMoeda } from '@/types/financeiro'

export interface ItemSetorRelatorio {
  key: string
  nome: string
  receitas: number
  despesas: number
  resultado: number
  recsPendentes: number
  pagsPendentes: number
  margem: number
  qtdReceitas: number
  qtdDespesas: number
}

export interface ItemCursoRelatorio {
  nome: string
  receitas: number
  despesas: number
  resultado: number
  pendenteReceber: number
  qtdReceitas: number
  qtdDespesas: number
}

export interface ItemPendenciaClienteRelatorio {
  id: string
  descricao: string
  valor: number
  dataVencimento: string
  status: string
}

export interface ItemClienteRelatorio {
  clienteId: string
  nome: string
  tipo?: string
  cpfCnpj?: string
  receitas: number
  recebido: number
  pendente: number
  qtdLancamentos: number
  pendencias: ItemPendenciaClienteRelatorio[]
}

export interface RelatorioExportData {
  dataInicio: string // YYYY-MM-DD
  dataFim: string // YYYY-MM-DD
  totalReceitas: number
  totalDespesas: number
  resultadoLiquido: number
  totalReceitasRecebidas: number
  totalReceitasPendentes: number
  totalDespesasPagas: number
  totalDespesasPendentes: number
  qtdFaturamentos: number
  qtdCustos: number
  dadosPorSetor: ItemSetorRelatorio[]
  dadosPorCurso: {
    cursos: ItemCursoRelatorio[]
    geral: {
      nome: string
      receitas: number
      despesas: number
      resultado: number
      temLancamentos: boolean
    }
    totalReceitas: number
    totalDespesas: number
    totalResultado: number
  }
  dadosPorCliente: {
    clientes: ItemClienteRelatorio[]
    totalReceitas: number
    totalRecebido: number
    totalPendente: number
    totalLancamentos: number
  }
}

function formatarDataPtBr(dataIso: string): string {
  if (!dataIso) return '-'
  const [y, m, d] = dataIso.split('-')
  return `${d}/${m}/${y}`
}

export function getNomeArquivoRelatorio(
  tipo: 'pdf' | 'xlsx',
  dataInicio: string,
  dataFim: string,
): string {
  const inicioSafe = dataInicio || 'periodo'
  const fimSafe = dataFim || 'periodo'
  return `Relatorio-Financeiro-${inicioSafe}_a_${fimSafe}.${tipo}`
}

/**
 * Exporta o Relatório Financeiro Gerencial para Excel (.xlsx) com 3 abas organizadas em colunas:
 * - "Resumo": Indicadores e totais do período
 * - "Por Setor": Detalhamento de cada setor (Contábil, Marketing, Cursos e Treinamentos, Certificado Digital)
 * - "Por Curso": Detalhamento dos cursos de Cursos e Treinamentos
 */
export function exportarRelatorioExcel(
  data: RelatorioExportData,
  emitente: DadosEmitenteFormatados,
): void {
  const wb = XLSX.utils.book_new()
  const dataEmissao = new Date().toLocaleString('pt-BR')
  const periodoStr = `${formatarDataPtBr(data.dataInicio)} a ${formatarDataPtBr(data.dataFim)}`

  // ABA POR CLIENTE
  const clienteRows: (string | number)[][] = [
    ['DETALHAMENTO FINANCEIRO POR CLIENTE / EMPRESA'],
    [`Período: ${periodoStr} | Emissão: ${dataEmissao}`],
    [],
    [
      'Cliente / Empresa',
      'CPF / CNPJ',
      'Receitas Totais (R$)',
      'Valor Recebido (R$)',
      'Valor Pendente (R$)',
      'Qtd Lançamentos',
      'Qtd Pendências',
    ],
  ]

  data.dadosPorCliente?.clientes.forEach((cli) => {
    clienteRows.push([
      cli.nome,
      cli.cpfCnpj || '-',
      cli.receitas,
      cli.recebido,
      cli.pendente,
      cli.qtdLancamentos,
      cli.pendencias.length,
    ])
  })

  // Linha de total Clientes
  clienteRows.push([
    'TOTAIS GERAIS (TODOS OS CLIENTES)',
    '-',
    data.dadosPorCliente?.totalReceitas || 0,
    data.dadosPorCliente?.totalRecebido || 0,
    data.dadosPorCliente?.totalPendente || 0,
    data.dadosPorCliente?.totalLancamentos || 0,
    data.dadosPorCliente?.clientes.reduce((acc, c) => acc + c.pendencias.length, 0) || 0,
  ])

  // Adiciona sub-bloco de pendências detalhadas por cliente
  clienteRows.push([])
  clienteRows.push(['LISTA DETALHADA DE PENDÊNCIAS POR CLIENTE NO PERÍODO'])
  clienteRows.push([
    'Cliente',
    'Descrição da Pendência',
    'Vencimento',
    'Valor Pendente (R$)',
    'Status',
  ])

  let temAlgumaPendencia = false
  data.dadosPorCliente?.clientes.forEach((cli) => {
    cli.pendencias.forEach((p) => {
      temAlgumaPendencia = true
      clienteRows.push([
        cli.nome,
        p.descricao,
        formatarDataPtBr(p.dataVencimento.split(' ')[0]),
        p.valor,
        p.status === 'pendente' ? 'Pendente' : p.status,
      ])
    })
  })

  if (!temAlgumaPendencia) {
    clienteRows.push(['Nenhuma pendência encontrada para o período.', '', '', 0, '-'])
  }

  const wsCliente = XLSX.utils.aoa_to_sheet(clienteRows)
  wsCliente['!cols'] = [
    { wch: 34 },
    { wch: 22 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
  ]
  XLSX.utils.book_append_sheet(wb, wsCliente, 'Por Cliente')

  // 1. ABA RESUMO
  const resumoRows: (string | number)[][] = [
    ['SISTEMA FINANCEIRO INFOLEGIS - RELATÓRIO FINANCEIRO GERENCIAL'],
    [`Emitente: ${emitente.nomeFantasia} (${emitente.razaoSocial}) - CNPJ: ${emitente.cnpj}`],
    [`Período: ${periodoStr} | Emissão: ${dataEmissao}`],
    [],
    ['INDICADOR', 'VALOR (R$)', 'STATUS / DETALHE'],
    ['Total de Receitas', data.totalReceitas, `${data.qtdFaturamentos} faturamentos computados`],
    ['Receitas Recebidas', data.totalReceitasRecebidas, 'Valores já liquidados'],
    ['Receitas Pendentes (A Receber)', data.totalReceitasPendentes, 'Valores em aberto'],
    ['Total de Despesas', data.totalDespesas, `${data.qtdCustos} custos computados`],
    ['Despesas Pagas', data.totalDespesasPagas, 'Valores já quitados'],
    ['Despesas Pendentes (A Pagar)', data.totalDespesasPendentes, 'Valores a quitar no período'],
    [
      'Resultado Líquido do Período',
      data.resultadoLiquido,
      data.resultadoLiquido >= 0 ? 'Superávit operacional' : 'Déficit operacional',
    ],
    [
      'Margem Operacional (%)',
      data.totalReceitas > 0 ? (data.resultadoLiquido / data.totalReceitas) * 100 : 0,
      'Resultado / Receitas Totais',
    ],
  ]

  const wsResumo = XLSX.utils.aoa_to_sheet(resumoRows)
  wsResumo['!cols'] = [{ wch: 32 }, { wch: 18 }, { wch: 35 }]
  XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo')

  // 2. ABA POR SETOR
  const setorRows: (string | number)[][] = [
    ['DEMONSTRATIVO POR SETOR / UNIDADE DE NEGÓCIO'],
    [`Período: ${periodoStr}`],
    [],
    [
      'Setor',
      'Receitas (R$)',
      'Despesas (R$)',
      'Resultado Líquido (R$)',
      'Margem (%)',
      'A Receber Pendente (R$)',
      'A Pagar Pendente (R$)',
      'Qtd Receitas',
      'Qtd Despesas',
    ],
  ]

  data.dadosPorSetor.forEach((s) => {
    setorRows.push([
      s.nome,
      s.receitas,
      s.despesas,
      s.resultado,
      Number(s.margem.toFixed(2)),
      s.recsPendentes,
      s.pagsPendentes,
      s.qtdReceitas,
      s.qtdDespesas,
    ])
  })

  // Linha de total
  const margemConsolidada =
    data.totalReceitas > 0 ? (data.resultadoLiquido / data.totalReceitas) * 100 : 0
  setorRows.push([
    'TOTAL CONSOLIDADO',
    data.totalReceitas,
    data.totalDespesas,
    data.resultadoLiquido,
    Number(margemConsolidada.toFixed(2)),
    data.totalReceitasPendentes,
    data.totalDespesasPendentes,
    data.qtdFaturamentos,
    data.qtdCustos,
  ])

  const wsSetor = XLSX.utils.aoa_to_sheet(setorRows)
  wsSetor['!cols'] = [
    { wch: 28 },
    { wch: 16 },
    { wch: 16 },
    { wch: 22 },
    { wch: 14 },
    { wch: 24 },
    { wch: 22 },
    { wch: 14 },
    { wch: 14 },
  ]
  XLSX.utils.book_append_sheet(wb, wsSetor, 'Por Setor')

  // 3. ABA POR CURSO (Cursos e Treinamentos)
  const cursoRows: (string | number)[][] = [
    ['DETALHAMENTO DO SETOR DE CURSOS E TREINAMENTOS'],
    [`Período: ${periodoStr}`],
    [],
    [
      'Curso / Modalidade',
      'Receitas (R$)',
      'Despesas (R$)',
      'Resultado (R$)',
      'Margem (%)',
      'Pendente a Receber (R$)',
      'Qtd Receitas',
      'Qtd Despesas',
    ],
  ]

  data.dadosPorCurso.cursos.forEach((c) => {
    const margem = c.receitas > 0 ? (c.resultado / c.receitas) * 100 : c.despesas > 0 ? -100 : 0
    cursoRows.push([
      c.nome,
      c.receitas,
      c.despesas,
      c.resultado,
      Number(margem.toFixed(2)),
      c.pendenteReceber,
      c.qtdReceitas,
      c.qtdDespesas,
    ])
  })

  if (data.dadosPorCurso.geral.temLancamentos) {
    cursoRows.push([
      data.dadosPorCurso.geral.nome,
      data.dadosPorCurso.geral.receitas,
      data.dadosPorCurso.geral.despesas,
      data.dadosPorCurso.geral.resultado,
      0,
      0,
      0,
      0,
    ])
  }

  // Linha de total Cursos
  const totalPendenteCursos = data.dadosPorCurso.cursos.reduce(
    (acc, cur) => acc + cur.pendenteReceber,
    0,
  )
  const margemCursos =
    data.dadosPorCurso.totalReceitas > 0
      ? (data.dadosPorCurso.totalResultado / data.dadosPorCurso.totalReceitas) * 100
      : 0
  cursoRows.push([
    'TOTAL DO SETOR DE CURSOS',
    data.dadosPorCurso.totalReceitas,
    data.dadosPorCurso.totalDespesas,
    data.dadosPorCurso.totalResultado,
    Number(margemCursos.toFixed(2)),
    totalPendenteCursos,
    data.dadosPorCurso.cursos.reduce((acc, cur) => acc + cur.qtdReceitas, 0),
    data.dadosPorCurso.cursos.reduce((acc, cur) => acc + cur.qtdDespesas, 0),
  ])

  const wsCurso = XLSX.utils.aoa_to_sheet(cursoRows)
  wsCurso['!cols'] = [
    { wch: 36 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
    { wch: 24 },
    { wch: 14 },
    { wch: 14 },
  ]
  XLSX.utils.book_append_sheet(wb, wsCurso, 'Por Curso')

  const fileName = getNomeArquivoRelatorio('xlsx', data.dataInicio, data.dataFim)
  XLSX.writeFile(wb, fileName)
}

/**
 * Exporta o Relatório Financeiro Gerencial para PDF com o cabeçalho oficial da Infolegis,
 * indicadores principais, tabela de desempenho por setor e tabela de Cursos e Treinamentos.
 */
export async function exportarRelatorioPdf(
  data: RelatorioExportData,
  emitente: DadosEmitenteFormatados,
): Promise<void> {
  const dataEmissao = new Date().toLocaleString('pt-BR')
  const periodoStr = `${formatarDataPtBr(data.dataInicio)} a ${formatarDataPtBr(data.dataFim)}`
  const nomeArquivo = getNomeArquivoRelatorio('pdf', data.dataInicio, data.dataFim)

  const superavit = data.resultadoLiquido >= 0
  const sinalResultado = superavit ? '+' : ''
  const margemGeral =
    data.totalReceitas > 0 ? ((data.resultadoLiquido / data.totalReceitas) * 100).toFixed(1) : '0.0'

  // Montagem das linhas da tabela de setores
  const linhasSetoresHtml = data.dadosPorSetor
    .map((s) => {
      const isPositivo = s.resultado >= 0
      return `
        <tr style="border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 7px 10px; font-weight: 600; color: #1e293b;">${s.nome}</td>
          <td style="padding: 7px 10px; text-align: right; font-weight: 700; color: #059669;">
            ${formatarMoeda(s.receitas)}
            <span style="display: block; font-size: 9px; color: #64748b; font-weight: normal;">${s.qtdReceitas} entrada(s)</span>
          </td>
          <td style="padding: 7px 10px; text-align: right; font-weight: 700; color: #e11d48;">
            ${formatarMoeda(s.despesas)}
            <span style="display: block; font-size: 9px; color: #64748b; font-weight: normal;">${s.qtdDespesas} saída(s)</span>
          </td>
          <td style="padding: 7px 10px; text-align: right; font-weight: 700; color: ${isPositivo ? '#047857' : '#be123c'};">
            ${isPositivo ? '+' : ''}${formatarMoeda(s.resultado)}
          </td>
          <td style="padding: 7px 10px; text-align: center; font-weight: 600; color: ${isPositivo ? '#047857' : '#be123c'};">
            ${isPositivo ? '+' : ''}${s.margem.toFixed(1)}%
          </td>
          <td style="padding: 7px 10px; text-align: right; font-weight: 600; color: #d97706;">
            ${formatarMoeda(s.recsPendentes)}
          </td>
          <td style="padding: 7px 10px; text-align: right; font-weight: 600; color: #4f46e5;">
            ${formatarMoeda(s.pagsPendentes)}
          </td>
        </tr>
      `
    })
    .join('')

  // Montagem das linhas da tabela de cursos
  const linhasCursosHtml = data.dadosPorCurso.cursos
    .map((c) => {
      const isPos = c.resultado >= 0
      const margemCurso =
        c.receitas > 0 ? (c.resultado / c.receitas) * 100 : c.despesas > 0 ? -100 : 0
      return `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 6px 10px; font-weight: 600; color: #1e293b;">${c.nome}</td>
          <td style="padding: 6px 10px; text-align: right; font-weight: 700; color: #059669;">
            ${formatarMoeda(c.receitas)}
          </td>
          <td style="padding: 6px 10px; text-align: right; font-weight: 700; color: #e11d48;">
            ${formatarMoeda(c.despesas)}
          </td>
          <td style="padding: 6px 10px; text-align: right; font-weight: 700; color: ${isPos ? '#047857' : '#be123c'};">
            ${isPos ? '+' : ''}${formatarMoeda(c.resultado)}
          </td>
          <td style="padding: 6px 10px; text-align: center; font-weight: 600; font-size: 10px; color: ${isPos ? '#047857' : '#be123c'};">
            ${c.receitas === 0 && c.despesas === 0 ? '-' : `${margemCurso.toFixed(0)}%`}
          </td>
          <td style="padding: 6px 10px; text-align: right; font-weight: 600; color: #d97706;">
            ${formatarMoeda(c.pendenteReceber)}
          </td>
        </tr>
      `
    })
    .join('')

  const linhaCursosGeralHtml = data.dadosPorCurso.geral.temLancamentos
    ? `
      <tr style="border-bottom: 1px solid #f1f5f9; background-color: #f8fafc; font-style: italic;">
        <td style="padding: 6px 10px; color: #475569;">${data.dadosPorCurso.geral.nome}</td>
        <td style="padding: 6px 10px; text-align: right; font-weight: 600; color: #059669;">
          ${formatarMoeda(data.dadosPorCurso.geral.receitas)}
        </td>
        <td style="padding: 6px 10px; text-align: right; font-weight: 600; color: #e11d48;">
          ${formatarMoeda(data.dadosPorCurso.geral.despesas)}
        </td>
        <td style="padding: 6px 10px; text-align: right; font-weight: 700; color: ${data.dadosPorCurso.geral.resultado >= 0 ? '#047857' : '#be123c'};">
          ${data.dadosPorCurso.geral.resultado >= 0 ? '+' : ''}${formatarMoeda(data.dadosPorCurso.geral.resultado)}
        </td>
        <td style="padding: 6px 10px; text-align: center; color: #94a3b8;">-</td>
        <td style="padding: 6px 10px; text-align: right; color: #94a3b8;">-</td>
      </tr>
    `
    : ''

  // Montagem das linhas da tabela de clientes
  const clientes = data.dadosPorCliente?.clientes || []
  const linhasClientesHtml = clientes
    .map((cli) => {
      const temPend = cli.pendente > 0
      return `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 7px 10px; font-weight: 600; color: #1e293b;">
            ${cli.nome}
            ${cli.cpfCnpj ? `<span style="display: block; font-size: 9px; color: #64748b; font-weight: normal;">Doc: ${cli.cpfCnpj}</span>` : ''}
          </td>
          <td style="padding: 7px 10px; text-align: right; font-weight: 700; color: #059669;">
            ${formatarMoeda(cli.receitas)}
          </td>
          <td style="padding: 7px 10px; text-align: right; font-weight: 700; color: #0284c7;">
            ${formatarMoeda(cli.recebido)}
          </td>
          <td style="padding: 7px 10px; text-align: right; font-weight: 700; color: ${temPend ? '#d97706' : '#64748b'};">
            ${formatarMoeda(cli.pendente)}
          </td>
          <td style="padding: 7px 10px; text-align: center; font-weight: 600; color: #475569;">
            ${cli.qtdLancamentos}
          </td>
          <td style="padding: 7px 10px; text-align: center;">
            <span style="display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 10px; font-weight: bold; background-color: ${temPend ? '#fef3c7' : '#ecfdf5'}; color: ${temPend ? '#92400e' : '#065f46'};">
              ${cli.pendencias.length} pendente(s)
            </span>
          </td>
        </tr>
      `
    })
    .join('')

  // Montagem do detalhamento das pendências individuais por cliente no PDF
  const pendenciasDetalhadasHtml = clientes
    .flatMap((cli) =>
      cli.pendencias.map(
        (p) => `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 5px 8px; font-weight: 600; color: #1e293b;">${cli.nome}</td>
          <td style="padding: 5px 8px; color: #334155;">${p.descricao}</td>
          <td style="padding: 5px 8px; text-align: center; color: #475569;">${formatarDataPtBr(p.dataVencimento.split(' ')[0])}</td>
          <td style="padding: 5px 8px; text-align: right; font-weight: 700; color: #b45309;">${formatarMoeda(p.valor)}</td>
          <td style="padding: 5px 8px; text-align: center;">
            <span style="display: inline-block; padding: 2px 6px; border-radius: 3px; font-size: 9.5px; font-weight: 600; background-color: #fef3c7; color: #92400e;">
              Pendente
            </span>
          </td>
        </tr>
      `,
      ),
    )
    .join('')

  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '0'
  container.style.width = '960px'
  container.style.backgroundColor = '#ffffff'
  container.style.zIndex = '-1000'
  container.style.padding = '28px'
  container.style.fontFamily =
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  container.style.color = '#1e293b'

  container.innerHTML = `
    <div style="background-color: #ffffff; border: 2px solid #1F3864; border-radius: 8px; padding: 26px; box-sizing: border-box;">
      <!-- CABEÇALHO OFICIAL INFOLEGIS -->
      <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1F3864; padding-bottom: 18px; gap: 20px;">
        <!-- Logo e Dados do Emitente -->
        <div style="display: flex; align-items: center; gap: 16px; flex: 1;">
          <div style="background-color: #ffffff; padding: 4px; border: 1px solid #e2e8f0; border-radius: 6px; flex-shrink: 0;">
            <img src="${logoHorizontalImg}" alt="INFOLEGIS" style="height: 52px; width: auto; max-width: 175px; display: block; object-fit: contain;" />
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
            <div style="font-size: 10.5px; color: #475569; margin-bottom: 2px;">
              📍 ${emitente.endereco} &bull; ${emitente.cidadeUf} &bull; CEP ${emitente.cep}
            </div>
            <div style="display: flex; gap: 14px; font-size: 10.5px; color: #475569;">
              <span>📞 ${emitente.telefones}</span>
              <span>✉️ ${emitente.email}</span>
            </div>
          </div>
        </div>

        <!-- Bloco do Título do Relatório -->
        <div style="text-align: right; border-left: 2px solid #1F3864; padding-left: 20px; min-width: 220px; flex-shrink: 0;">
          <div style="display: inline-block; background-color: #0F4C81; border-radius: 4px; padding: 4px 10px; font-size: 11px; font-weight: bold; color: #ffffff; letter-spacing: 0.05em; text-transform: uppercase;">
            Relatório Financeiro
          </div>
          <div style="margin-top: 6px; font-size: 12px; font-weight: bold; color: #1F3864;">
            Período: ${periodoStr}
          </div>
          <div style="margin-top: 3px; font-size: 10px; color: #64748b;">
            Emissão: ${dataEmissao}
          </div>
        </div>
      </div>

      <!-- INDICADORES PRINCIPAIS (Cards) -->
      <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; margin-top: 18px;">
        <!-- Receitas -->
        <div style="border: 1px solid #a7f3d0; background-color: #ecfdf5; border-radius: 6px; padding: 12px 14px;">
          <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #047857;">
            Total de Receitas
          </div>
          <div style="font-size: 20px; font-weight: 800; color: #059669; margin-top: 4px;">
            ${formatarMoeda(data.totalReceitas)}
          </div>
          <div style="margin-top: 6px; padding-top: 6px; border-top: 1px solid #d1fae5; font-size: 10px; color: #065f46; display: flex; justify-content: space-between;">
            <span>${data.qtdFaturamentos} faturamentos</span>
            <span><strong>${formatarMoeda(data.totalReceitasRecebidas)}</strong> recebidos</span>
          </div>
        </div>

        <!-- Despesas -->
        <div style="border: 1px solid #fecdd3; background-color: #fff1f2; border-radius: 6px; padding: 12px 14px;">
          <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #be123c;">
            Total de Despesas
          </div>
          <div style="font-size: 20px; font-weight: 800; color: #e11d48; margin-top: 4px;">
            ${formatarMoeda(data.totalDespesas)}
          </div>
          <div style="margin-top: 6px; padding-top: 6px; border-top: 1px solid #ffe4e6; font-size: 10px; color: #9f1239; display: flex; justify-content: space-between;">
            <span>${data.qtdCustos} custos</span>
            <span><strong>${formatarMoeda(data.totalDespesasPagas)}</strong> pagos</span>
          </div>
        </div>

        <!-- Resultado -->
        <div style="border: 1px solid ${superavit ? '#a7f3d0' : '#fecdd3'}; background-color: ${superavit ? '#f0fdf4' : '#fff1f2'}; border-radius: 6px; padding: 12px 14px;">
          <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: ${superavit ? '#047857' : '#be123c'};">
            Resultado Líquido
          </div>
          <div style="font-size: 20px; font-weight: 800; color: ${superavit ? '#047857' : '#be123c'}; margin-top: 4px;">
            ${sinalResultado}${formatarMoeda(data.resultadoLiquido)}
          </div>
          <div style="margin-top: 6px; padding-top: 6px; border-top: 1px solid ${superavit ? '#dcfce7' : '#ffe4e6'}; font-size: 10px; color: ${superavit ? '#065f46' : '#9f1239'}; display: flex; justify-content: space-between;">
            <span>${superavit ? 'Superávit operacional' : 'Déficit operacional'}</span>
            <span><strong>${margemGeral}% margem</strong></span>
          </div>
        </div>
      </div>

      <!-- VALORES EM ABERTO NO PERÍODO -->
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 12px;">
        <div style="background-color: #fefce8; border: 1px solid #fef08a; border-radius: 6px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <div style="font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #854d0e;">
              Valores a Receber em Aberto (Pendentes)
            </div>
            <div style="font-size: 15px; font-weight: 800; color: #ca8a04; margin-top: 2px;">
              ${formatarMoeda(data.totalReceitasPendentes)}
            </div>
          </div>
          <div style="font-size: 10px; color: #713f12; text-align: right;">
            Aguardando compensação
          </div>
        </div>

        <div style="background-color: #eef2ff; border: 1px solid #c7d2fe; border-radius: 6px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <div style="font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #3730a3;">
              Valores a Pagar em Aberto (Pendentes)
            </div>
            <div style="font-size: 15px; font-weight: 800; color: #4f46e5; margin-top: 2px;">
              ${formatarMoeda(data.totalDespesasPendentes)}
            </div>
          </div>
          <div style="font-size: 10px; color: #312e81; text-align: right;">
            Compromissos pendentes
          </div>
        </div>
      </div>

      <!-- TABELA 1: DETALHAMENTO POR SETOR -->
      <div style="margin-top: 20px;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
          <div style="font-size: 12px; font-weight: 800; color: #1F3864; text-transform: uppercase; letter-spacing: 0.03em;">
            1. Desempenho Financeiro por Setor
          </div>
          <div style="font-size: 10px; color: #64748b;">
            Consolidação das 4 unidades de negócio
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
          <thead>
            <tr style="background-color: #0F4C81; color: #ffffff;">
              <th style="padding: 8px 10px; text-align: left; font-weight: 700;">Setor</th>
              <th style="padding: 8px 10px; text-align: right; font-weight: 700;">Receitas</th>
              <th style="padding: 8px 10px; text-align: right; font-weight: 700;">Despesas</th>
              <th style="padding: 8px 10px; text-align: right; font-weight: 700;">Resultado</th>
              <th style="padding: 8px 10px; text-align: center; font-weight: 700;">Margem</th>
              <th style="padding: 8px 10px; text-align: right; font-weight: 700;">A Receber Pendente</th>
              <th style="padding: 8px 10px; text-align: right; font-weight: 700;">A Pagar Pendente</th>
            </tr>
          </thead>
          <tbody>
            ${linhasSetoresHtml}
          </tbody>
          <tfoot>
            <tr style="background-color: #f1f5f9; font-weight: 800; border-top: 2px solid #0F4C81; color: #0f172a;">
              <td style="padding: 8px 10px;">TOTAL CONSOLIDADO</td>
              <td style="padding: 8px 10px; text-align: right; color: #059669;">${formatarMoeda(data.totalReceitas)}</td>
              <td style="padding: 8px 10px; text-align: right; color: #e11d48;">${formatarMoeda(data.totalDespesas)}</td>
              <td style="padding: 8px 10px; text-align: right; color: ${superavit ? '#047857' : '#be123c'};">
                ${sinalResultado}${formatarMoeda(data.resultadoLiquido)}
              </td>
              <td style="padding: 8px 10px; text-align: center; color: ${superavit ? '#047857' : '#be123c'};">
                ${sinalResultado}${margemGeral}%
              </td>
              <td style="padding: 8px 10px; text-align: right; color: #d97706;">${formatarMoeda(data.totalReceitasPendentes)}</td>
              <td style="padding: 8px 10px; text-align: right; color: #4f46e5;">${formatarMoeda(data.totalDespesasPendentes)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- TABELA: DETALHAMENTO POR CLIENTE -->
      <div style="margin-top: 20px;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
          <div style="font-size: 12px; font-weight: 800; color: #0F4C81; text-transform: uppercase; letter-spacing: 0.03em;">
            2. Detalhamento por Cliente / Empresa
          </div>
          <div style="font-size: 10px; color: #64748b;">
            Receitas totais, recebimentos e pendências no período (ordenado por volume de receita)
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 10.5px;">
          <thead>
            <tr style="background-color: #0F4C81; color: #ffffff;">
              <th style="padding: 7px 10px; text-align: left; font-weight: 700;">Cliente / Empresa</th>
              <th style="padding: 7px 10px; text-align: right; font-weight: 700;">Receitas Totais</th>
              <th style="padding: 7px 10px; text-align: right; font-weight: 700;">Já Recebido</th>
              <th style="padding: 7px 10px; text-align: right; font-weight: 700;">Ainda Pendente</th>
              <th style="padding: 7px 10px; text-align: center; font-weight: 700;">Lançamentos</th>
              <th style="padding: 7px 10px; text-align: center; font-weight: 700;">Pendências</th>
            </tr>
          </thead>
          <tbody>
            ${
              linhasClientesHtml ||
              `<tr><td colspan="6" style="padding: 12px; text-align: center; color: #94a3b8;">Nenhum lançamento vinculado no período.</td></tr>`
            }
          </tbody>
          <tfoot>
            <tr style="background-color: #e0f2fe; font-weight: 800; border-top: 2px solid #0F4C81; color: #0369a1;">
              <td style="padding: 7px 10px;">TOTAIS GERAIS (TODOS OS CLIENTES)</td>
              <td style="padding: 7px 10px; text-align: right; color: #047857;">${formatarMoeda(data.dadosPorCliente?.totalReceitas || 0)}</td>
              <td style="padding: 7px 10px; text-align: right; color: #0284c7;">${formatarMoeda(data.dadosPorCliente?.totalRecebido || 0)}</td>
              <td style="padding: 7px 10px; text-align: right; color: #b45309;">${formatarMoeda(data.dadosPorCliente?.totalPendente || 0)}</td>
              <td style="padding: 7px 10px; text-align: center; color: #0369a1;">${data.dadosPorCliente?.totalLancamentos || 0}</td>
              <td style="padding: 7px 10px; text-align: center; color: #b45309;">
                ${data.dadosPorCliente?.clientes.reduce((acc, c) => acc + c.pendencias.length, 0) || 0}
              </td>
            </tr>
          </tfoot>
        </table>

        ${
          pendenciasDetalhadasHtml
            ? `
          <div style="margin-top: 12px; border: 1px solid #fed7aa; border-radius: 6px; overflow: hidden;">
            <div style="background-color: #fff7ed; padding: 6px 10px; font-size: 10px; font-weight: bold; color: #9a3412; text-transform: uppercase; border-bottom: 1px solid #fed7aa;">
              Pendências detalhadas por cliente no período
            </div>
            <table style="width: 100%; border-collapse: collapse; font-size: 10px;">
              <thead>
                <tr style="background-color: #ffedd5; color: #7c2d12;">
                  <th style="padding: 5px 8px; text-align: left;">Cliente</th>
                  <th style="padding: 5px 8px; text-align: left;">Descrição da Pendência</th>
                  <th style="padding: 5px 8px; text-align: center;">Vencimento</th>
                  <th style="padding: 5px 8px; text-align: right;">Valor</th>
                  <th style="padding: 5px 8px; text-align: center;">Status</th>
                </tr>
              </thead>
              <tbody>
                ${pendenciasDetalhadasHtml}
              </tbody>
            </table>
          </div>
        `
            : ''
        }
      </div>

      <!-- TABELA 3: DETALHAMENTO DE CURSOS E TREINAMENTOS -->
      <div style="margin-top: 20px;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
          <div style="font-size: 12px; font-weight: 800; color: #EA580C; text-transform: uppercase; letter-spacing: 0.03em;">
            3. Detalhamento do Setor de Cursos e Treinamentos
          </div>
          <div style="font-size: 10px; color: #64748b;">
            Desdobramento individual por curso / modalidade
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 10.5px;">
          <thead>
            <tr style="background-color: #ea580c; color: #ffffff;">
              <th style="padding: 7px 10px; text-align: left; font-weight: 700;">Curso / Modalidade</th>
              <th style="padding: 7px 10px; text-align: right; font-weight: 700;">Receitas</th>
              <th style="padding: 7px 10px; text-align: right; font-weight: 700;">Despesas</th>
              <th style="padding: 7px 10px; text-align: right; font-weight: 700;">Resultado</th>
              <th style="padding: 7px 10px; text-align: center; font-weight: 700;">Margem</th>
              <th style="padding: 7px 10px; text-align: right; font-weight: 700;">Pendente a Receber</th>
            </tr>
          </thead>
          <tbody>
            ${linhasCursosHtml}
            ${linhaCursosGeralHtml}
          </tbody>
          <tfoot>
            <tr style="background-color: #ffedd5; font-weight: 800; border-top: 2px solid #ea580c; color: #7c2d12;">
              <td style="padding: 7px 10px;">TOTAL DO SETOR DE CURSOS</td>
              <td style="padding: 7px 10px; text-align: right; color: #047857;">${formatarMoeda(data.dadosPorCurso.totalReceitas)}</td>
              <td style="padding: 7px 10px; text-align: right; color: #be123c;">${formatarMoeda(data.dadosPorCurso.totalDespesas)}</td>
              <td style="padding: 7px 10px; text-align: right; color: ${data.dadosPorCurso.totalResultado >= 0 ? '#047857' : '#be123c'};">
                ${data.dadosPorCurso.totalResultado >= 0 ? '+' : ''}${formatarMoeda(data.dadosPorCurso.totalResultado)}
              </td>
              <td style="padding: 7px 10px; text-align: center; color: ${data.dadosPorCurso.totalResultado >= 0 ? '#047857' : '#be123c'};">
                ${
                  data.dadosPorCurso.totalReceitas > 0
                    ? `${((data.dadosPorCurso.totalResultado / data.dadosPorCurso.totalReceitas) * 100).toFixed(0)}%`
                    : '0%'
                }
              </td>
              <td style="padding: 7px 10px; text-align: right; color: #b45309;">
                ${formatarMoeda(
                  data.dadosPorCurso.cursos.reduce((sum, c) => sum + c.pendenteReceber, 0),
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- RODAPÉ DE AUTENTICAÇÃO -->
      <div style="margin-top: 22px; padding-top: 10px; border-top: 1px dotted #cbd5e1; display: flex; justify-content: space-between; font-size: 9.5px; color: #94a3b8;">
        <span>Relatório emitido eletronicamente via Sistema Financeiro Infolegis</span>
        <span style="font-family: monospace; color: #64748b; font-weight: 500;">
          ${emitente.nomeFantasia} &bull; CNPJ ${emitente.cnpj} &bull; ${emitente.cidadeUf}
        </span>
      </div>
    </div>
  `

  document.body.appendChild(container)

  try {
    // Aguarda imagens estarem carregadas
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
    const margin = 10
    const contentWidth = pdfWidth - margin * 2

    const imgWidth = contentWidth
    const imgHeight = (canvas.height * imgWidth) / canvas.width

    if (imgHeight <= pdfHeight - margin * 2) {
      pdf.addImage(imgData, 'JPEG', margin, margin, imgWidth, imgHeight, undefined, 'FAST')
    } else {
      // Se exceder 1 página, adiciona páginas subsequentes com o fatiamento proporcional
      let position = margin
      let remainingHeight = imgHeight

      pdf.addImage(imgData, 'JPEG', margin, position, imgWidth, imgHeight, undefined, 'FAST')
      remainingHeight -= pdfHeight - margin * 2

      while (remainingHeight > 0) {
        position -= pdfHeight - margin * 2
        pdf.addPage()
        pdf.addImage(imgData, 'JPEG', margin, position, imgWidth, imgHeight, undefined, 'FAST')
        remainingHeight -= pdfHeight - margin * 2
      }
    }

    pdf.save(nomeArquivo)
  } finally {
    document.body.removeChild(container)
  }
}
