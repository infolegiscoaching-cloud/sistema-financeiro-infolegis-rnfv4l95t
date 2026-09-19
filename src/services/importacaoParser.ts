import * as XLSX from 'xlsx'
import type { TipoImportacao } from './importacaoModelos'
import { MODELOS_IMPORTACAO } from './importacaoModelos'
import type { Setor } from '@/types/financeiro'

export interface ProblemaValidacao {
  coluna: string
  motivo: string
}

export interface LinhaImportacao<T = any> {
  numeroLinha: number
  valoresBrutos: Record<string, string>
  dadosMapeados: T
  valida: boolean
  problemas: ProblemaValidacao[]
  // Detecção de duplicidade (clientes e fornecedores)
  ehDuplicado?: boolean
  registroExistenteId?: string
  registroExistenteNome?: string
  acaoDuplicidade?: 'atualizar' | 'pular'
}

export interface ResultadoParseImportacao<T = any> {
  totalLidas: number
  linhasValidas: number
  linhasComErro: number
  linhasDuplicadas: number
  colunasDetectadas: string[]
  linhas: LinhaImportacao<T>[]
}

/**
 * Normaliza chave de cabeçalho para comparação flexível.
 */
export function normalizarChave(chave: string): string {
  return chave
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

/**
 * Limpa caracteres não numéricos de CPF ou CNPJ.
 */
export function limparDocumento(doc?: string | null): string {
  if (!doc) return ''
  return String(doc).replace(/\D/g, '')
}

/**
 * Formata CPF ou CNPJ se tiver 11 ou 14 dígitos.
 */
export function formatarDocumento(doc?: string | null): string {
  const limpo = limparDocumento(doc)
  if (limpo.length === 11) {
    return limpo.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  }
  if (limpo.length === 14) {
    return limpo.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  }
  return doc || ''
}

/**
 * Validação de dígitos verificadores de CPF.
 */
export function validarCpf(cpf: string): boolean {
  const limpo = limparDocumento(cpf)
  if (limpo.length !== 11) return false
  if (/^(\d)\1{10}$/.test(limpo)) return false

  let soma = 0
  for (let i = 0; i < 9; i++) {
    soma += parseInt(limpo.charAt(i), 10) * (10 - i)
  }
  let resto = (soma * 10) % 11
  if (resto === 10 || resto === 11) resto = 0
  if (resto !== parseInt(limpo.charAt(9), 10)) return false

  soma = 0
  for (let i = 0; i < 10; i++) {
    soma += parseInt(limpo.charAt(i), 10) * (11 - i)
  }
  resto = (soma * 10) % 11
  if (resto === 10 || resto === 11) resto = 0
  if (resto !== parseInt(limpo.charAt(10), 10)) return false

  return true
}

/**
 * Validação de dígitos verificadores de CNPJ.
 */
export function validarCnpj(cnpj: string): boolean {
  const limpo = limparDocumento(cnpj)
  if (limpo.length !== 14) return false
  if (/^(\d)\1{13}$/.test(limpo)) return false

  let tamanho = limpo.length - 2
  let numeros = limpo.substring(0, tamanho)
  const digitos = limpo.substring(tamanho)
  let soma = 0
  let pos = tamanho - 7
  for (let i = tamanho; i >= 1; i--) {
    soma += parseInt(numeros.charAt(tamanho - i), 10) * pos--
    if (pos < 2) pos = 9
  }
  let resultado = soma % 11 < 2 ? 0 : 11 - (soma % 11)
  if (resultado !== parseInt(digitos.charAt(0), 10)) return false

  tamanho = tamanho + 1
  numeros = limpo.substring(0, tamanho)
  soma = 0
  pos = tamanho - 7
  for (let i = tamanho; i >= 1; i--) {
    soma += parseInt(numeros.charAt(tamanho - i), 10) * pos--
    if (pos < 2) pos = 9
  }
  resultado = soma % 11 < 2 ? 0 : 11 - (soma % 11)
  if (resultado !== parseInt(digitos.charAt(1), 10)) return false

  return true
}

/**
 * Valida se é CPF ou CNPJ válido quando preenchido.
 */
export function validarCpfOuCnpj(doc: string): { valido: boolean; tipo: 'pf' | 'pj' | null } {
  const limpo = limparDocumento(doc)
  if (!limpo) return { valido: false, tipo: null }
  if (limpo.length === 11) {
    return { valido: validarCpf(limpo), tipo: 'pf' }
  }
  if (limpo.length === 14) {
    return { valido: validarCnpj(limpo), tipo: 'pj' }
  }
  return { valido: false, tipo: null }
}

/**
 * Converte valor em formato brasileiro ("1.234,56", "1234,56", "R$ 1.500,00", "1500.00") para number.
 */
export function parseValorBrasileiro(valorRaw: unknown): { valor: number | null; erro?: string } {
  if (valorRaw === null || valorRaw === undefined || valorRaw === '') {
    return { valor: null, erro: 'Valor vazio ou não informado.' }
  }

  if (typeof valorRaw === 'number') {
    if (isNaN(valorRaw) || valorRaw <= 0) {
      return { valor: null, erro: 'Valor deve ser numérico e maior que zero.' }
    }
    return { valor: Math.round(valorRaw * 100) / 100 }
  }

  let str = String(valorRaw).trim()
  str = str.replace(/R\$/gi, '').replace(/\s+/g, '').trim()
  if (!str) {
    return { valor: null, erro: 'Valor vazio ou não informado.' }
  }

  let parsed = NaN
  if (str.includes(',') && str.includes('.')) {
    // Formato BR clássico "1.234,56"
    parsed = parseFloat(str.replace(/\./g, '').replace(',', '.'))
  } else if (str.includes(',')) {
    // Formato BR simples "1234,56"
    parsed = parseFloat(str.replace(',', '.'))
  } else {
    // Possível formato internacional "1234.56"
    parsed = parseFloat(str)
  }

  if (isNaN(parsed) || parsed <= 0) {
    return {
      valor: null,
      erro: `Valor "${str}" inválido. Use o padrão brasileiro como "1.234,56".`,
    }
  }

  return { valor: Math.round(parsed * 100) / 100 }
}

/**
 * Converte data em vários formatos (DD/MM/AAAA, AAAA-MM-DD, D/M/AAAA, serial Excel) para formato ISO YYYY-MM-DD.
 */
export function parseDataGenerica(dataRaw: unknown): {
  dataIso: string | null
  dataBr: string | null
  erro?: string
} {
  if (dataRaw === null || dataRaw === undefined || dataRaw === '') {
    return { dataIso: null, dataBr: null, erro: 'Data vazia ou não informada.' }
  }

  // Se o SheetJS parseou como número de data serial do Excel (ex: 45564)
  if (typeof dataRaw === 'number' && dataRaw > 20000 && dataRaw < 80000) {
    const dataObj = XLSX.SSF.parse_date_code(dataRaw)
    if (dataObj && dataObj.y && dataObj.m && dataObj.d) {
      const aaaa = String(dataObj.y).padStart(4, '0')
      const mm = String(dataObj.m).padStart(2, '0')
      const dd = String(dataObj.d).padStart(2, '0')
      return {
        dataIso: `${aaaa}-${mm}-${dd}`,
        dataBr: `${dd}/${mm}/${aaaa}`,
      }
    }
  }

  const str = String(dataRaw).trim()

  // Formato DD/MM/AAAA ou D/M/AAAA
  const matchBr = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (matchBr) {
    const dia = parseInt(matchBr[1], 10)
    const mes = parseInt(matchBr[2], 10)
    const ano = parseInt(matchBr[3], 10)
    if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31 && ano >= 1900 && ano <= 2100) {
      const aaaa = String(ano).padStart(4, '0')
      const mm = String(mes).padStart(2, '0')
      const dd = String(dia).padStart(2, '0')
      return {
        dataIso: `${aaaa}-${mm}-${dd}`,
        dataBr: `${dd}/${mm}/${aaaa}`,
      }
    }
  }

  // Formato AAAA-MM-DD ou AAAA/MM/DD
  const matchIso = str.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/)
  if (matchIso) {
    const ano = parseInt(matchIso[1], 10)
    const mes = parseInt(matchIso[2], 10)
    const dia = parseInt(matchIso[3], 10)
    if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31 && ano >= 1900 && ano <= 2100) {
      const aaaa = String(ano).padStart(4, '0')
      const mm = String(mes).padStart(2, '0')
      const dd = String(dia).padStart(2, '0')
      return {
        dataIso: `${aaaa}-${mm}-${dd}`,
        dataBr: `${dd}/${mm}/${aaaa}`,
      }
    }
  }

  // Tentar Date do JS
  const dt = new Date(str)
  if (!isNaN(dt.getTime()) && dt.getFullYear() >= 1900) {
    const aaaa = String(dt.getUTCFullYear()).padStart(4, '0')
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
    const dd = String(dt.getUTCDate()).padStart(2, '0')
    return {
      dataIso: `${aaaa}-${mm}-${dd}`,
      dataBr: `${dd}/${mm}/${aaaa}`,
    }
  }

  return {
    dataIso: null,
    dataBr: null,
    erro: `Data "${str}" inválida. Use o formato DD/MM/AAAA ou AAAA-MM-DD.`,
  }
}

/**
 * Mapeia texto de categoria/setor para os enums válidos do sistema PocketBase:
 * 'contabil' | 'marketing' | 'cursos_treinamentos' | 'certificado_digital'
 */
export function mapearCategoriaSetor(catRaw?: string | null): Setor {
  if (!catRaw) return 'contabil'
  const norm = catRaw
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  if (norm.includes('market') || norm.includes('propagan') || norm.includes('mkt')) {
    return 'marketing'
  }
  if (
    norm.includes('curso') ||
    norm.includes('treina') ||
    norm.includes('palestra') ||
    norm.includes('ingles') ||
    norm.includes('informa')
  ) {
    return 'cursos_treinamentos'
  }
  if (
    norm.includes('certif') ||
    norm.includes('token') ||
    norm.includes('ecpf') ||
    norm.includes('ecnpj')
  ) {
    return 'certificado_digital'
  }
  return 'contabil'
}

/**
 * Lê arquivo (XLSX, XLS ou CSV) do navegador e devolve as linhas com cabeçalhos.
 */
export async function extrairLinhasArquivo(
  arquivo: File,
): Promise<{ cabecalhos: string[]; linhas: Record<string, string>[] }> {
  const extensao = arquivo.name.split('.').pop()?.toLowerCase()

  if (extensao === 'csv') {
    // Ler CSV tratando BOM e delimitadores comuns (; e ,)
    const texto = await arquivo.text()
    return parseCsvManual(texto)
  }

  // Ler XLSX / XLS com SheetJS
  const buffer = await arquivo.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
  const primeiraPlanilhaNome = workbook.SheetNames[0]
  if (!primeiraPlanilhaNome) {
    return { cabecalhos: [], linhas: [] }
  }

  const worksheet = workbook.Sheets[primeiraPlanilhaNome]
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    raw: false,
    defval: '',
  })

  if (!rows || rows.length === 0) {
    return { cabecalhos: [], linhas: [] }
  }

  const cabecalhos = Object.keys(rows[0] || {})
  const linhas = rows.map((r) => {
    const obj: Record<string, string> = {}
    for (const k of cabecalhos) {
      obj[k] = r[k] !== undefined && r[k] !== null ? String(r[k]).trim() : ''
    }
    return obj
  })

  return { cabecalhos, linhas }
}

/**
 * Parser de CSV manual para garantir suporte perfeito a delimitador ';' (padrão Brasil) e vírgulas.
 */
function parseCsvManual(textoBruto: string): {
  cabecalhos: string[]
  linhas: Record<string, string>[]
} {
  // Remover BOM se presente
  let texto = textoBruto
  if (texto.charCodeAt(0) === 0xfeff) {
    texto = texto.slice(1)
  }

  const linhasBrutas = texto.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (linhasBrutas.length === 0) {
    return { cabecalhos: [], linhas: [] }
  }

  // Detectar delimitador: se tiver mais ponto-e-vírgula que vírgula na 1ª linha
  const primeiraLinha = linhasBrutas[0]
  const countPontoEVirgula = (primeiraLinha.match(/;/g) || []).length
  const countVirgula = (primeiraLinha.match(/,/g) || []).length
  const delimitador = countPontoEVirgula >= countVirgula ? ';' : ','

  const dividirLinhaCsv = (linha: string): string[] => {
    const resultado: string[] = []
    let campoAtual = ''
    let dentroDeAspas = false

    for (let i = 0; i < linha.length; i++) {
      const char = linha[i]
      const proximo = linha[i + 1]

      if (char === '"') {
        if (dentroDeAspas && proximo === '"') {
          campoAtual += '"'
          i++
        } else {
          dentroDeAspas = !dentroDeAspas
        }
      } else if (char === delimitador && !dentroDeAspas) {
        resultado.push(campoAtual.trim())
        campoAtual = ''
      } else {
        campoAtual += char
      }
    }
    resultado.push(campoAtual.trim())
    return resultado
  }

  const cabecalhos = dividirLinhaCsv(linhasBrutas[0])
  const linhas: Record<string, string>[] = []

  for (let i = 1; i < linhasBrutas.length; i++) {
    const partes = dividirLinhaCsv(linhasBrutas[i])
    // Se a linha estiver totalmente vazia
    if (partes.every((p) => p === '')) continue

    const obj: Record<string, string> = {}
    for (let c = 0; c < cabecalhos.length; c++) {
      const col = cabecalhos[c]
      obj[col] = partes[c] !== undefined ? partes[c] : ''
    }
    linhas.push(obj)
  }

  return { cabecalhos, linhas }
}

/**
 * Encontra valor na linha por proximidade do nome de cabeçalho esperado.
 */
function obterValorColuna(
  valores: Record<string, string>,
  nomeEsperado: string,
  sinonimos: string[] = [],
): string {
  const chavesEsperadas = [nomeEsperado, ...sinonimos].map(normalizarChave)
  for (const [k, v] of Object.entries(valores)) {
    const normK = normalizarChave(k)
    if (chavesEsperadas.includes(normK)) {
      return (v || '').trim()
    }
  }
  return ''
}

/**
 * Validador e Mapeador para Clientes e Fornecedores
 */
export interface ClienteFornecedorMapeado {
  nome: string
  tipo: 'pf' | 'pj'
  cpf_cnpj: string
  email: string
  telefone: string
  whatsapp: string
  endereco: string
  cidade: string
  estado: string
  cep: string
}

export function validarLinhaClienteFornecedor(
  valores: Record<string, string>,
  numeroLinha: number,
  ehCliente: boolean,
): LinhaImportacao<ClienteFornecedorMapeado> {
  const problemas: ProblemaValidacao[] = []

  const nome = obterValorColuna(valores, 'nome ou razão social', [
    'nome',
    'razao social',
    'cliente',
    'fornecedor',
  ])
  const cpfCnpj = obterValorColuna(valores, 'CPF ou CNPJ', ['cpf', 'cnpj', 'documento', 'cpf_cnpj'])
  const email = obterValorColuna(valores, 'e-mail', ['email', 'correio eletronico'])
  const telefone = obterValorColuna(valores, 'telefone', ['fone', 'tel'])
  const whatsapp = obterValorColuna(valores, 'WhatsApp', ['whats', 'celular', 'zap'])
  const enderecoRaw = obterValorColuna(valores, 'endereço', ['endereco', 'logradouro', 'rua'])
  const tipoViaPlanilha = obterValorColuna(valores, 'tipo de logradouro', [
    'tipo_logradouro',
    'tipo logradouro',
    'tipo_via',
    'tipo via',
    'tipo',
  ])
  const endereco =
    tipoViaPlanilha &&
    enderecoRaw &&
    !enderecoRaw.toLowerCase().startsWith(tipoViaPlanilha.toLowerCase())
      ? `${tipoViaPlanilha} ${enderecoRaw}`
      : enderecoRaw

  const cidade = obterValorColuna(valores, 'cidade', ['municipio'])
  const estado = obterValorColuna(valores, 'estado', ['uf'])
  const cep = obterValorColuna(valores, 'CEP', ['codigo postal'])

  if (!nome) {
    problemas.push({
      coluna: 'nome ou razão social',
      motivo: `Campo obrigatório vazio na linha ${numeroLinha}.`,
    })
  }

  let tipoDetectado: 'pf' | 'pj' = 'pj'
  let documentoFormatado = cpfCnpj

  if (cpfCnpj) {
    const validacaoDoc = validarCpfOuCnpj(cpfCnpj)
    if (!validacaoDoc.valido) {
      problemas.push({
        coluna: 'CPF ou CNPJ',
        motivo: `CPF/CNPJ "${cpfCnpj}" malformado ou com dígitos verificadores inválidos na linha ${numeroLinha}.`,
      })
    } else {
      tipoDetectado = validacaoDoc.tipo || 'pj'
      documentoFormatado = formatarDocumento(cpfCnpj)
    }
  } else {
    // Se não tiver CPF/CNPJ, tipo padrão baseado em palavras corporativas
    const nomeLower = (nome || '').toLowerCase()
    if (
      nomeLower.includes('ltda') ||
      nomeLower.includes('s/a') ||
      nomeLower.includes('me') ||
      nomeLower.includes('eireli') ||
      nomeLower.includes('cia')
    ) {
      tipoDetectado = 'pj'
    } else {
      tipoDetectado = 'pf'
    }
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    problemas.push({
      coluna: 'e-mail',
      motivo: `E-mail "${email}" possui formato inválido na linha ${numeroLinha}.`,
    })
  }

  const dadosMapeados: ClienteFornecedorMapeado = {
    nome,
    tipo: tipoDetectado,
    cpf_cnpj: documentoFormatado,
    email,
    telefone,
    whatsapp: whatsapp || telefone,
    endereco,
    cidade,
    estado: (estado || '').toUpperCase().slice(0, 2),
    cep,
  }

  return {
    numeroLinha,
    valoresBrutos: valores,
    dadosMapeados,
    valida: problemas.length === 0,
    problemas,
  }
}

/**
 * Validador e Mapeador para Contas a Pagar / Pagas / Receber / Recebidas
 */
export interface ContaFinanceiraMapeada {
  nomePessoa: string
  descricao: string
  valor: number
  dataVencimentoIso: string
  dataVencimentoBr: string
  categoria: Setor
  centroCusto: string
  observacoes: string
  dataPagamentoRecebimentoIso?: string
  dataPagamentoRecebimentoBr?: string
  formaPagamentoRecebimento?: string
}

export function validarLinhaContaFinanceira(
  valores: Record<string, string>,
  numeroLinha: number,
  tipo: TipoImportacao,
): LinhaImportacao<ContaFinanceiraMapeada> {
  const problemas: ProblemaValidacao[] = []

  const nomePessoa = obterValorColuna(valores, 'nome do cliente ou fornecedor', [
    'nome',
    'cliente',
    'fornecedor',
    'favorecido',
    'sacado',
  ])
  const descricao = obterValorColuna(valores, 'descrição da conta', [
    'descricao',
    'historico',
    'titulo',
  ])
  const valorRaw = obterValorColuna(valores, 'valor', ['quantia', 'valor total', 'valor br'])
  const vencimentoRaw = obterValorColuna(valores, 'data de vencimento', [
    'vencimento',
    'data vencimento',
    'dt vencimento',
  ])
  const categoriaRaw = obterValorColuna(valores, 'categoria', ['setor', 'departamento'])
  const centroCusto = obterValorColuna(valores, 'centro de custo', ['cc', 'centro custo'])
  const observacoes = obterValorColuna(valores, 'observações', ['observacoes', 'obs', 'detalhes'])

  if (!descricao) {
    problemas.push({
      coluna: 'descrição da conta',
      motivo: `Descrição da conta obrigatória vazia na linha ${numeroLinha}.`,
    })
  }

  // Validação do Valor
  const parseVal = parseValorBrasileiro(valorRaw)
  if (parseVal.erro || parseVal.valor === null) {
    problemas.push({
      coluna: 'valor',
      motivo: `Linha ${numeroLinha}: ${parseVal.erro || 'Valor numérico inválido.'}`,
    })
  }

  // Validação do Vencimento
  const parseVenc = parseDataGenerica(vencimentoRaw)
  if (parseVenc.erro || !parseVenc.dataIso) {
    problemas.push({
      coluna: 'data de vencimento',
      motivo: `Linha ${numeroLinha}: ${parseVenc.erro || 'Data de vencimento inválida.'}`,
    })
  }

  // Se for conta paga ou recebida, validar data de pagamento/recebimento e forma
  let dataPagRecIso: string | undefined = undefined
  let dataPagRecBr: string | undefined = undefined
  let formaPagRec: string | undefined = undefined

  const ehLiquidada = tipo === 'contas_pagas' || tipo === 'contas_recebidas'
  if (ehLiquidada) {
    const pagRecDataRaw = obterValorColuna(valores, 'data do pagamento/recebimento', [
      'data pagamento',
      'data recebimento',
      'dt pagamento',
      'dt recebimento',
      'data da quitacao',
    ])
    formaPagRec = obterValorColuna(valores, 'forma de pagamento/recebimento', [
      'forma pagamento',
      'forma recebimento',
      'meio pagamento',
      'meio',
    ])

    const parsePagRec = parseDataGenerica(pagRecDataRaw || vencimentoRaw)
    if (parsePagRec.erro || !parsePagRec.dataIso) {
      problemas.push({
        coluna: 'data do pagamento/recebimento',
        motivo: `Linha ${numeroLinha}: ${parsePagRec.erro || 'Data do pagamento/recebimento inválida.'}`,
      })
    } else {
      dataPagRecIso = parsePagRec.dataIso
      dataPagRecBr = parsePagRec.dataBr || ''
    }

    if (!formaPagRec) {
      // Padrão amigável PIX
      formaPagRec = 'PIX'
    }
  }

  const categoria = mapearCategoriaSetor(categoriaRaw)

  const dadosMapeados: ContaFinanceiraMapeada = {
    nomePessoa,
    descricao,
    valor: parseVal.valor || 0,
    dataVencimentoIso: parseVenc.dataIso || '',
    dataVencimentoBr: parseVenc.dataBr || '',
    categoria,
    centroCusto,
    observacoes,
    dataPagamentoRecebimentoIso: dataPagRecIso,
    dataPagamentoRecebimentoBr: dataPagRecBr,
    formaPagamentoRecebimento: formaPagRec,
  }

  return {
    numeroLinha,
    valoresBrutos: valores,
    dadosMapeados,
    valida: problemas.length === 0,
    problemas,
  }
}

/**
 * Processa o arquivo carregado de acordo com o tipo escolhido e aplica detecção de duplicidades.
 */
export async function processarArquivoImportacao(
  arquivo: File,
  tipo: TipoImportacao,
  registrosExistentes: { id: string; nome: string; cpf_cnpj?: string }[] = [],
): Promise<ResultadoParseImportacao> {
  const { cabecalhos, linhas } = await extrairLinhasArquivo(arquivo)

  // Mapeamento de documentos existentes para detecção de duplicidades
  const mapExistentePorDoc = new Map<string, { id: string; nome: string }>()
  const mapExistentePorNome = new Map<string, { id: string; nome: string }>()

  for (const reg of registrosExistentes) {
    if (reg.cpf_cnpj) {
      const docLimpo = limparDocumento(reg.cpf_cnpj)
      if (docLimpo) mapExistentePorDoc.set(docLimpo, { id: reg.id, nome: reg.nome })
    }
    const nomeNorm = reg.nome.trim().toLowerCase()
    if (nomeNorm) mapExistentePorNome.set(nomeNorm, { id: reg.id, nome: reg.nome })
  }

  const linhasProcessadas: LinhaImportacao[] = []
  let countValidas = 0
  let countErros = 0
  let countDuplicadas = 0

  for (let i = 0; i < linhas.length; i++) {
    const numeroLinha = i + 2 // +2 porque a linha 1 é o cabeçalho
    const valores = linhas[i]

    if (tipo === 'clientes' || tipo === 'fornecedores') {
      const parsed = validarLinhaClienteFornecedor(valores, numeroLinha, tipo === 'clientes')

      // Verificar duplicidade por CPF/CNPJ
      const docLimpo = limparDocumento(parsed.dadosMapeados.cpf_cnpj)
      let existente: { id: string; nome: string } | undefined = undefined

      if (docLimpo && mapExistentePorDoc.has(docLimpo)) {
        existente = mapExistentePorDoc.get(docLimpo)
      } else if (!docLimpo && parsed.dadosMapeados.nome) {
        const nomeNorm = parsed.dadosMapeados.nome.trim().toLowerCase()
        if (mapExistentePorNome.has(nomeNorm)) {
          existente = mapExistentePorNome.get(nomeNorm)
        }
      }

      if (existente) {
        parsed.ehDuplicado = true
        parsed.registroExistenteId = existente.id
        parsed.registroExistenteNome = existente.nome
        parsed.acaoDuplicidade = 'atualizar' // padrão: atualizar
        countDuplicadas++
      }

      if (parsed.valida) {
        countValidas++
      } else {
        countErros++
      }

      linhasProcessadas.push(parsed)
    } else {
      const parsed = validarLinhaContaFinanceira(valores, numeroLinha, tipo)
      if (parsed.valida) {
        countValidas++
      } else {
        countErros++
      }
      linhasProcessadas.push(parsed)
    }
  }

  return {
    totalLidas: linhasProcessadas.length,
    linhasValidas: countValidas,
    linhasComErro: countErros,
    linhasDuplicadas: countDuplicadas,
    colunasDetectadas: cabecalhos,
    linhas: linhasProcessadas,
  }
}
