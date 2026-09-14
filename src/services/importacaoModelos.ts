import * as XLSX from 'xlsx'

export type TipoImportacao =
  | 'clientes'
  | 'fornecedores'
  | 'contas_pagar'
  | 'contas_pagas'
  | 'contas_receber'
  | 'contas_recebidas'

export interface DefinicaoModelo {
  tipo: TipoImportacao
  titulo: string
  subtitulo: string
  nomeArquivoBase: string
  cabecalhos: string[]
  exemplos: Record<string, string>[]
}

export const MODELOS_IMPORTACAO: Record<TipoImportacao, DefinicaoModelo> = {
  clientes: {
    tipo: 'clientes',
    titulo: 'Clientes',
    subtitulo: 'Cadastro de clientes pessoas físicas ou jurídicas',
    nomeArquivoBase: 'modelo_importacao_clientes',
    cabecalhos: [
      'nome ou razão social',
      'CPF ou CNPJ',
      'e-mail',
      'telefone',
      'WhatsApp',
      'endereço',
      'cidade',
      'estado',
      'CEP',
    ],
    exemplos: [
      {
        'nome ou razão social': 'Empresa Beta Tecnologia Ltda',
        'CPF ou CNPJ': '12.345.678/0001-90',
        'e-mail': 'contato@betatec.com.br',
        telefone: '(61) 3222-1100',
        WhatsApp: '(61) 98111-2233',
        endereço: 'Setor Comercial Sul, Q. 4, Bloco A, Sala 301',
        cidade: 'Brasília',
        estado: 'DF',
        CEP: '70304-000',
      },
      {
        'nome ou razão social': 'Mariana Duarte Silva',
        'CPF ou CNPJ': '234.567.890-11',
        'e-mail': 'mariana.silva@outlook.com',
        telefone: '(61) 3344-5566',
        WhatsApp: '(61) 99123-8877',
        endereço: 'Rua das Figueiras, 150, Apto 402',
        cidade: 'Brasília',
        estado: 'DF',
        CEP: '70297-400',
      },
      {
        'nome ou razão social': 'Carlos Eduardo Oliveira',
        'CPF ou CNPJ': '345.678.901-22',
        'e-mail': 'carlos.eduardo@gmail.com',
        telefone: '(61) 3456-7890',
        WhatsApp: '(61) 98765-4321',
        endereço: 'Av. Central, Bloco B, Casa 12',
        cidade: 'Goiânia',
        estado: 'GO',
        CEP: '74000-010',
      },
    ],
  },
  fornecedores: {
    tipo: 'fornecedores',
    titulo: 'Fornecedores',
    subtitulo: 'Cadastro de fornecedores e prestadores de serviços',
    nomeArquivoBase: 'modelo_importacao_fornecedores',
    cabecalhos: [
      'nome ou razão social',
      'CPF ou CNPJ',
      'e-mail',
      'telefone',
      'WhatsApp',
      'endereço',
      'cidade',
      'estado',
      'CEP',
    ],
    exemplos: [
      {
        'nome ou razão social': 'TechHost Cloud & Infraestrutura Ltda',
        'CPF ou CNPJ': '33.456.789/0001-44',
        'e-mail': 'financeiro@techhost.com.br',
        telefone: '(61) 3201-9988',
        WhatsApp: '(61) 98888-7766',
        endereço: 'SIG Quadra 1, Lote 505',
        cidade: 'Brasília',
        estado: 'DF',
        CEP: '70610-410',
      },
      {
        'nome ou razão social': 'Papelaria & Suprimentos Planalto Ltda',
        'CPF ou CNPJ': '11.222.333/0001-55',
        'e-mail': 'vendas@papelariaplanalto.com.br',
        telefone: '(61) 3344-5566',
        WhatsApp: '(61) 99999-1122',
        endereço: 'SCS Quadra 6, Bloco B, Loja 12',
        cidade: 'Brasília',
        estado: 'DF',
        CEP: '70306-900',
      },
      {
        'nome ou razão social': 'Dr. Roberto Mendes Advocacia',
        'CPF ou CNPJ': '456.789.123-00',
        'e-mail': 'roberto.mendes@advogados.com.br',
        telefone: '(61) 98123-4567',
        WhatsApp: '(61) 98123-4567',
        endereço: 'SHCGN 708, Bloco F',
        cidade: 'Brasília',
        estado: 'DF',
        CEP: '70740-730',
      },
    ],
  },
  contas_pagar: {
    tipo: 'contas_pagar',
    titulo: 'Contas a Pagar',
    subtitulo: 'Títulos e compromissos financeiros pendentes de pagamento',
    nomeArquivoBase: 'modelo_importacao_contas_a_pagar',
    cabecalhos: [
      'nome do cliente ou fornecedor',
      'descrição da conta',
      'valor',
      'data de vencimento',
      'categoria',
      'centro de custo',
      'observações',
    ],
    exemplos: [
      {
        'nome do cliente ou fornecedor': 'TechHost Cloud & Infraestrutura Ltda',
        'descrição da conta': 'Servidores em nuvem e licenças AWS',
        valor: '1.450,00',
        'data de vencimento': '15/10/2026',
        categoria: 'contabil',
        'centro de custo': 'TI e Infraestrutura',
        observações: 'Fatura mensal de servidores e backup',
      },
      {
        'nome do cliente ou fornecedor': 'Papelaria & Suprimentos Planalto Ltda',
        'descrição da conta': 'Aquisição de apostilas para cursos',
        valor: '890,50',
        'data de vencimento': '20/10/2026',
        categoria: 'cursos_treinamentos',
        'centro de custo': 'Material Didático',
        observações: 'Turma de Informática 2026.2',
      },
      {
        'nome do cliente ou fornecedor': 'Agência Criativa Marketing',
        'descrição da conta': 'Gestão de tráfego pago e mídia online',
        valor: '2.500,00',
        'data de vencimento': '25/10/2026',
        categoria: 'marketing',
        'centro de custo': 'Campanha Institucional',
        observações: 'Meta de captação de novos alunos',
      },
    ],
  },
  contas_pagas: {
    tipo: 'contas_pagas',
    titulo: 'Contas Pagas',
    subtitulo: 'Despesas e obrigações já liquidadas com comprovante de pagamento',
    nomeArquivoBase: 'modelo_importacao_contas_pagas',
    cabecalhos: [
      'nome do cliente ou fornecedor',
      'descrição da conta',
      'valor',
      'data de vencimento',
      'categoria',
      'centro de custo',
      'observações',
      'data do pagamento/recebimento',
      'forma de pagamento/recebimento',
    ],
    exemplos: [
      {
        'nome do cliente ou fornecedor': 'TechHost Cloud & Infraestrutura Ltda',
        'descrição da conta': 'Hospedagem e segurança de dados',
        valor: '1.450,00',
        'data de vencimento': '10/09/2026',
        categoria: 'contabil',
        'centro de custo': 'TI e Infraestrutura',
        observações: 'Liquidado via PIX Nubank',
        'data do pagamento/recebimento': '10/09/2026',
        'forma de pagamento/recebimento': 'PIX',
      },
      {
        'nome do cliente ou fornecedor': 'Dr. Roberto Mendes Advocacia',
        'descrição da conta': 'Honorários de consultoria jurídica societária',
        valor: '3.200,00',
        'data de vencimento': '05/09/2026',
        categoria: 'contabil',
        'centro de custo': 'Jurídico',
        observações: 'Pago via Transferência Bancária BB',
        'data do pagamento/recebimento': '05/09/2026',
        'forma de pagamento/recebimento': 'Transferência Bancária',
      },
      {
        'nome do cliente ou fornecedor': 'CertiTrust Autoridade Certificadora',
        'descrição da conta': 'Lote de tokens e certificados digitais A3',
        valor: '780,00',
        'data de vencimento': '12/09/2026',
        categoria: 'certificado_digital',
        'centro de custo': 'Estoque de Certificados',
        observações: 'Boleto bancário quitado no Itaú',
        'data do pagamento/recebimento': '11/09/2026',
        'forma de pagamento/recebimento': 'Boleto',
      },
    ],
  },
  contas_receber: {
    tipo: 'contas_receber',
    titulo: 'Contas a Receber',
    subtitulo: 'Receitas previstas a receber de clientes ou alunos',
    nomeArquivoBase: 'modelo_importacao_contas_a_receber',
    cabecalhos: [
      'nome do cliente ou fornecedor',
      'descrição da conta',
      'valor',
      'data de vencimento',
      'categoria',
      'centro de custo',
      'observações',
    ],
    exemplos: [
      {
        'nome do cliente ou fornecedor': 'Alfa Consultoria e Treinamentos Ltda',
        'descrição da conta': 'Honorários de assessoria contábil mensal',
        valor: '2.800,00',
        'data de vencimento': '15/10/2026',
        categoria: 'contabil',
        'centro de custo': 'Honorários Contábeis',
        observações: 'Contrato corporativo anual',
      },
      {
        'nome do cliente ou fornecedor': 'Carlos Eduardo Oliveira dos Santos',
        'descrição da conta': 'Parcela 2/4 - Curso de Inglês Executivo',
        valor: '450,00',
        'data de vencimento': '10/10/2026',
        categoria: 'cursos_treinamentos',
        'centro de custo': 'Curso de Inglês',
        observações: 'Turma de Inglês Noturno',
      },
      {
        'nome do cliente ou fornecedor': 'Mariana Duarte Silva',
        'descrição da conta': 'Emissão de Certificado Digital e-CPF A3 em nuvem',
        valor: '195,00',
        'data de vencimento': '18/10/2026',
        categoria: 'certificado_digital',
        'centro de custo': 'Certificado Digital',
        observações: 'Validade de 3 anos',
      },
    ],
  },
  contas_recebidas: {
    tipo: 'contas_recebidas',
    titulo: 'Contas Recebidas',
    subtitulo: 'Receitas financeiras já recebidas e confirmadas em caixa/banco',
    nomeArquivoBase: 'modelo_importacao_contas_recebidas',
    cabecalhos: [
      'nome do cliente ou fornecedor',
      'descrição da conta',
      'valor',
      'data de vencimento',
      'categoria',
      'centro de custo',
      'observações',
      'data do pagamento/recebimento',
      'forma de pagamento/recebimento',
    ],
    exemplos: [
      {
        'nome do cliente ou fornecedor': 'Alfa Consultoria e Treinamentos Ltda',
        'descrição da conta': 'Honorários contábeis competência anterior',
        valor: '2.800,00',
        'data de vencimento': '15/09/2026',
        categoria: 'contabil',
        'centro de custo': 'Honorários Contábeis',
        observações: 'Recebido pontualmente via PIX BB',
        'data do pagamento/recebimento': '15/09/2026',
        'forma de pagamento/recebimento': 'PIX',
      },
      {
        'nome do cliente ou fornecedor': 'Mariana Duarte Silva',
        'descrição da conta': 'Taxa de emissão de certificado digital',
        valor: '195,00',
        'data de vencimento': '08/09/2026',
        categoria: 'certificado_digital',
        'centro de custo': 'Certificado Digital',
        observações: 'Recebido via Cartão de Débito no balcão',
        'data do pagamento/recebimento': '08/09/2026',
        'forma de pagamento/recebimento': 'Cartão',
      },
      {
        'nome do cliente ou fornecedor': 'Carlos Eduardo Oliveira dos Santos',
        'descrição da conta': 'Parcela 1/4 - Curso de Inglês Executivo',
        valor: '450,00',
        'data de vencimento': '10/09/2026',
        categoria: 'cursos_treinamentos',
        'centro de custo': 'Curso de Inglês',
        observações: 'Boleto liquidado na compensação bancária',
        'data do pagamento/recebimento': '09/09/2026',
        'forma de pagamento/recebimento': 'Boleto',
      },
    ],
  },
}

/**
 * Escapa valores para CSV com delimitador ponto-e-vírgula (padrão Brasil).
 */
function escaparValorCsv(valor: string | number | undefined | null): string {
  if (valor === undefined || valor === null) return ''
  const str = String(valor)
  if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Faz download de um arquivo no navegador do usuário.
 */
function dispararDownload(blob: Blob, nomeArquivo: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nomeArquivo
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/**
 * Gera e baixa o arquivo modelo no formato Excel (.xlsx).
 */
export function baixarModeloExcel(tipo: TipoImportacao) {
  const modelo = MODELOS_IMPORTACAO[tipo]
  if (!modelo) return

  // Montar array de objetos com cabeçalhos exatos na primeira linha
  const dados = modelo.exemplos.map((ex) => {
    const row: Record<string, string> = {}
    for (const h of modelo.cabecalhos) {
      row[h] = ex[h] || ''
    }
    return row
  })

  const worksheet = XLSX.utils.json_to_sheet(dados, { header: modelo.cabecalhos })

  // Ajustar largura automática das colunas
  const colWidths = modelo.cabecalhos.map((h) => {
    let maxLen = h.length
    for (const ex of modelo.exemplos) {
      const val = ex[h] || ''
      if (val.length > maxLen) maxLen = val.length
    }
    return { wch: Math.min(Math.max(maxLen + 4, 12), 40) }
  })
  worksheet['!cols'] = colWidths

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, modelo.titulo.slice(0, 30))

  const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
  const blob = new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })

  dispararDownload(blob, `${modelo.nomeArquivoBase}.xlsx`)
}

/**
 * Gera e baixa o arquivo modelo no formato CSV (.csv) com delimitador ';' e BOM UTF-8 (para abrir perfeito no Excel pt-BR).
 */
export function baixarModeloCsv(tipo: TipoImportacao) {
  const modelo = MODELOS_IMPORTACAO[tipo]
  if (!modelo) return

  const linhas: string[] = []

  // Linha 1: Cabeçalhos exatamente com os nomes em português
  linhas.push(modelo.cabecalhos.map((h) => escaparValorCsv(h)).join(';'))

  // Linhas seguintes: Exemplos ilustrativos
  for (const ex of modelo.exemplos) {
    const row = modelo.cabecalhos.map((h) => escaparValorCsv(ex[h] || ''))
    linhas.push(row.join(';'))
  }

  const csvTexto = linhas.join('\r\n')

  // Adicionar BOM UTF-8 (\uFEFF) para que o Excel identifique a codificação UTF-8 automaticamente
  const bom = new Uint8Array([0xef, 0xbb, 0xbf])
  const blob = new Blob([bom, csvTexto], { type: 'text/csv;charset=utf-8;' })

  dispararDownload(blob, `${modelo.nomeArquivoBase}.csv`)
}
