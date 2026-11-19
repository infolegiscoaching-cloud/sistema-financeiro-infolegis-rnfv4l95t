export type SetorPadrao = 'contabil' | 'marketing' | 'cursos_treinamentos' | 'certificado_digital'
export type Setor = SetorPadrao | (string & {})

export type StatusConta = 'pendente' | 'pago'

export type StatusRecebimento = 'pendente' | 'recebido' | 'renegociada'

export type TipoSaida = 'pagamento' | 'adiantamento' | 'vale'

import type { RecordModel } from 'pocketbase'

export type TipoFornecedor = 'pf' | 'pj'

export interface Fornecedor extends RecordModel {
  nome: string
  tipo: TipoFornecedor
  cpf_cnpj?: string
  telefone?: string
  whatsapp?: string
  email?: string
  endereco?: string
  cidade?: string
  estado?: string
  cep?: string
  observacao?: string
}

export type TipoPessoaConta = 'pj' | 'pf'

export interface ContaPagar extends RecordModel {
  descricao: string
  setor: Setor
  origem?: string
  curso?: CursoEspecifico | string
  valor: number
  data_vencimento: string
  status: StatusConta
  tipo_pessoa?: TipoPessoaConta
  fornecedor?: string
  tipo_saida?: TipoSaida
  data_pagamento?: string
  valor_pago?: number
  numero_documento?: string
  conta?: string
  conciliado?: boolean
  data_conciliacao?: string
  origem_vale?: string
  tipo_lancamento?: string
  centro_custo?: string
  forma_pagamento?: string
  observacao?: string
  // Lançamento parcelado/recorrente (grupo de parcelas/ocorrências)
  parcelamento_id?: string
  parcela_numero?: number
  parcela_total?: number
  valor_total_parcelamento?: number
  recorrencia_periodicidade?: string | null
  expand?: {
    fornecedor?: Fornecedor
    conta?: ContaBancaria
  }
}

/** Forma de lançamento de uma conta a pagar: única, parcelada ou recorrente. */
export type FormaLancamentoPagar = 'avista' | 'parcelado' | 'recorrente'

export type TipoCliente = 'pf' | 'pj'

export interface ClienteSocio {
  nome: string
  qualificacao?: string
  pais?: string
  faixa_etaria?: string
  data_entrada?: string
  cpf_cnpj_socio?: string
}

export interface Cliente extends RecordModel {
  nome: string
  tipo: TipoCliente
  nome_socio?: string // Nome do sócio separado e independente da razão social da PJ
  cpf_cnpj?: string // Campo mantido para compatibilidade histórica com recibos/contas
  cpf?: string // Campo individual exclusivo de Pessoa Física
  cnpj?: string // Campo individual exclusivo de Pessoa Jurídica (Empresa)
  telefone?: string
  whatsapp?: string
  email?: string
  // Endereço da Empresa (Pessoa Jurídica)
  endereco?: string
  cidade?: string
  estado?: string
  cep?: string
  // Endereço Próprio do Sócio / Pessoa Física (completamente separado da empresa)
  endereco_socio?: string
  cidade_socio?: string
  estado_socio?: string
  cep_socio?: string
  observacao?: string
  // Dados enriquecidos via Receita Federal / Consulta de CNPJ
  nome_fantasia?: string
  situacao_cadastral?: string
  data_situacao_cadastral?: string
  cnae_principal_codigo?: string
  cnae_principal_descricao?: string
  natureza_juridica?: string
  porte?: string
  quadro_socios?: ClienteSocio[]
  data_abertura?: string
  capital_social?: number
}

export type TipoContaBancaria = 'banco' | 'caixa'

export interface ContaBancaria extends RecordModel {
  nome: string
  instituicao: string
  tipo?: TipoContaBancaria
  observacao?: string
}

export type TipoPagamentoReceber = 'pix' | 'cartao' | 'dinheiro' | 'boleto' | 'transferencia'

export type CursoEspecifico =
  | 'Curso de Inglês'
  | 'Curso de Informática'
  | 'Empreendedorismo e Negócios'
  | 'Assistente Administrativo'
  | 'Treinamentos'
  | 'Palestras'

export const CURSOS_OPCOES: CursoEspecifico[] = [
  'Curso de Inglês',
  'Curso de Informática',
  'Empreendedorismo e Negócios',
  'Assistente Administrativo',
  'Treinamentos',
  'Palestras',
]

export const TIPOS_PAGAMENTO: { id: TipoPagamentoReceber; nome: string }[] = [
  { id: 'pix', nome: 'PIX' },
  { id: 'cartao', nome: 'Cartão' },
  { id: 'dinheiro', nome: 'Dinheiro' },
  { id: 'boleto', nome: 'Boleto' },
  { id: 'transferencia', nome: 'Transferência' },
]

/**
 * Mapeia rótulos por extenso ou identificadores de pagamento para o valor do enum select
 * aceito na coleção contas_receber do PocketBase: 'pix' | 'cartao' | 'dinheiro' | 'boleto' | 'transferencia'
 */
export function mapearTipoPagamentoReceber(forma?: string | null): TipoPagamentoReceber {
  if (!forma) return 'pix'
  const f = forma
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

  if (f.includes('cartao') || f.includes('credito') || f.includes('debito')) return 'cartao'
  if (f.includes('boleto')) return 'boleto'
  if (f.includes('transferencia') || f.includes('ted') || f.includes('doc')) return 'transferencia'
  if (f.includes('dinheiro') || f.includes('especie')) return 'dinheiro'
  if (f.includes('pix')) return 'pix'

  return 'pix'
}

export type SetorColaborador =
  | 'Contábil'
  | 'Marketing'
  | 'Cursos e Treinamentos'
  | 'Certificado Digital'

export const SETORES_COLABORADOR: SetorColaborador[] = [
  'Contábil',
  'Marketing',
  'Cursos e Treinamentos',
  'Certificado Digital',
]

export interface Colaborador extends RecordModel {
  nome: string
  cargo: string
  setor: SetorColaborador
  observacao?: string
}

export type TipoComissao =
  | 'Venda de Curso'
  | 'Venda de Treinamento'
  | 'Indicação de Cliente'
  | 'Venda de Serviço Contábil'

export const TIPOS_COMISSAO: TipoComissao[] = [
  'Venda de Curso',
  'Venda de Treinamento',
  'Indicação de Cliente',
  'Venda de Serviço Contábil',
]

export type StatusComissao = 'Pendente' | 'Pago'

export interface Comissao extends RecordModel {
  colaborador: string
  tipo: TipoComissao
  valor_venda: number
  percentual?: number | null
  valor_comissao: number
  data: string
  status?: StatusComissao
  data_pagamento?: string
  observacao?: string
  expand?: {
    colaborador?: Colaborador
  }
}

export type StatusPLRDistribuicao = 'Pendente' | 'Pago'

export interface PLRPeriodo extends RecordModel {
  nome?: string
  data_inicio: string
  data_fim: string
  lucro_distribuivel?: number | null
}

export interface PLRDistribuicao extends RecordModel {
  periodo: string
  colaborador: string
  percentual?: number | null
  valor: number
  observacao?: string
  status: StatusPLRDistribuicao
  expand?: {
    colaborador?: Colaborador
    periodo?: PLRPeriodo
  }
}

// -------------------------------------------------------------
// Vales e Adiantamentos
// -------------------------------------------------------------
export type TipoValeAdiantamento = 'Vale' | 'Adiantamento'
export type StatusValeAdiantamento = 'Pendente' | 'Descontado'

export const TIPOS_VALE_ADIANTAMENTO: TipoValeAdiantamento[] = ['Vale', 'Adiantamento']
export const STATUS_VALE_ADIANTAMENTO: StatusValeAdiantamento[] = ['Pendente', 'Descontado']

export interface ValeAdiantamento extends RecordModel {
  colaborador: string
  tipo: TipoValeAdiantamento
  valor: number
  data: string
  observacao?: string
  status: StatusValeAdiantamento
  conta?: string
  expand?: {
    colaborador?: Colaborador
    conta?: ContaBancaria
  }
}

// -------------------------------------------------------------
// Sistema de Recibos
// -------------------------------------------------------------
export type TipoRecibo = 'Vinculado' | 'Avulso'
export type OrigemRecibo = 'Contas a Receber' | 'Comissão' | 'PLR' | 'Contas a Pagar' | 'Avulso'
export type NaturezaRecibo = 'Entrada' | 'Saída'

export const ORIGENS_RECIBO: OrigemRecibo[] = [
  'Contas a Receber',
  'Comissão',
  'PLR',
  'Contas a Pagar',
  'Avulso',
]

export interface Recibo extends RecordModel {
  numero: number
  tipo: TipoRecibo
  origem: OrigemRecibo
  natureza: NaturezaRecibo
  referencia_id?: string
  nome_pessoa: string
  documento?: string
  endereco?: string
  valor: number
  data: string
  descricao: string
  forma_pagamento?: string
  observacao?: string
}

export interface ItemHistoricoRecebimento {
  data: string
  valor: number
  valor_principal?: number
  juros?: number
  desconto?: number
  total_pago?: number
  forma_pagamento?: string
  observacao?: string
  usuario?: string
  tipo_baixa?: 'total' | 'parcial'
  saldo_anterior?: number
  saldo_restante?: number
}

export interface ContaReceberInput {
  descricao: string
  setor: string
  origem: string
  valor: number
  data_vencimento: string
  tipo_pessoa?: TipoPessoaConta
  cliente?: string | null
  curso?: string | null
  tipo_pagamento?: string | null
  conta?: string | null
  status?: string
  data_recebimento?: string | null
  valor_recebido?: number | null
  saldo_restante?: number | null
  total_recebido?: number | null
  historico_recebimentos?: ItemHistoricoRecebimento[] | unknown
  parcelamento_id?: string | null
  parcela_numero?: number | null
  parcela_total?: number | null
  valor_total_parcelamento?: number | null
  numero_documento?: string | null
  tipo_ajuste?: 'nenhum' | 'desconto' | 'juros' | null
  valor_ajuste?: number | null
  tipo_valor_ajuste?: 'reais' | 'percentual' | null
  ajuste_original_input?: number | null
  conciliado?: boolean
  data_conciliacao?: string | null
  origem_vale?: string | null
  tipo_lancamento?: string | null
  identificador_titulo?: string | null
  centro_custo?: string | null
  forma_pagamento?: string | null
  forma_quitacao?: string | null
  observacao?: string | null
  acordo_renegociacao?: string | null
  percentuais_parceiros?: Record<string, number> | null
}

export interface ContaReceber extends RecordModel {
  descricao: string
  setor: Setor
  origem: string
  valor: number
  data_vencimento: string
  tipo_pessoa?: TipoPessoaConta
  cliente?: string
  curso?: CursoEspecifico | string
  tipo_pagamento?: TipoPagamentoReceber
  conta?: string
  status?: StatusRecebimento
  data_recebimento?: string
  valor_recebido?: number
  saldo_restante?: number
  total_recebido?: number
  historico_recebimentos?: ItemHistoricoRecebimento[]
  parcelamento_id?: string
  parcela_numero?: number
  parcela_total?: number
  valor_total_parcelamento?: number
  numero_documento?: string
  tipo_ajuste?: 'nenhum' | 'desconto' | 'juros'
  valor_ajuste?: number
  tipo_valor_ajuste?: 'reais' | 'percentual'
  ajuste_original_input?: number
  conciliado?: boolean
  data_conciliacao?: string
  origem_vale?: string
  tipo_lancamento?: string
  identificador_titulo?: string
  centro_custo?: string
  forma_pagamento?: string
  forma_quitacao?: string | null
  observacao?: string
  acordo_renegociacao?: string
  renegociacao_id?: string | null
  renegociacao_papel?: 'origem' | 'parcela' | null
  renegociacao_origem_ids?: string[] | string | null
  percentuais_parceiros?: Record<string, number>
  expand?: {
    cliente?: Cliente
    conta?: ContaBancaria
    acordo_renegociacao?: AcordoRenegociacao
  }
}

export interface SetorInfo {
  id: string
  nome: string
  cor: string
  corBg: string
  corBadge: string
  subdivisoes: string[]
}

export interface SetorConfigRecord extends RecordModel {
  setor: Setor | string
  nome: string
  subdivisoes: string[]
  ordem?: number
  cor?: string
  cor_bg?: string
  cor_badge?: string
  ativo?: boolean
}

// -------------------------------------------------------------
// Transferências entre Caixas (PJ e PF)
// -------------------------------------------------------------
export interface TransferenciaCaixa extends RecordModel {
  origem: TipoPessoaConta // 'pj' | 'pf'
  destino: TipoPessoaConta // 'pj' | 'pf'
  valor: number
  data: string
  observacao?: string
  responsavel?: string
  responsavel_nome?: string
}

export interface TransferenciaCaixaInput {
  origem: TipoPessoaConta
  destino: TipoPessoaConta
  valor: number
  data: string
  observacao?: string
  responsavel?: string
  responsavel_nome?: string
}

export interface SaldoCaixasResumo {
  // Caixa PJ
  entradasPJ: number
  saidasPJ: number
  transferenciasRecebidasPJ: number // PF -> PJ
  transferenciasEnviadasPJ: number // PJ -> PF
  saldoPJ: number

  // Caixa PF
  entradasPF: number
  saidasPF: number
  transferenciasRecebidasPF: number // PJ -> PF
  transferenciasEnviadasPF: number // PF -> PJ
  saldoPF: number

  // Consolidado Geral (as transferências internas somam e subtraem exatamente o mesmo valor)
  saldoGeral: number
  totalEntradas: number
  totalSaidas: number
}

export const SETORES: Record<SetorPadrao, SetorInfo> & Record<string, SetorInfo> = {
  contabil: {
    id: 'contabil',
    nome: 'Contábil',
    cor: '#7DB8FF',
    corBg: 'bg-sky-400/10',
    corBadge: 'bg-sky-400/20 text-sky-300 border border-sky-400/30',
    subdivisoes: ['Honorários', 'Consultoria', 'Serviços Contábeis'],
  },
  marketing: {
    id: 'marketing',
    nome: 'Marketing',
    cor: '#7C3AED',
    corBg: 'bg-[#7C3AED]/10',
    corBadge: 'bg-[#7C3AED] text-white',
    subdivisoes: ['Serviços de Marketing'],
  },
  cursos_treinamentos: {
    id: 'cursos_treinamentos',
    nome: 'Cursos e Treinamentos',
    cor: '#EA580C',
    corBg: 'bg-[#EA580C]/10',
    corBadge: 'bg-[#EA580C] text-white',
    subdivisoes: [
      'Curso de Inglês',
      'Curso de Informática',
      'Empreendedorismo e Negócios',
      'Assistente Administrativo',
      'Treinamentos',
      'Palestras',
    ],
  },
  certificado_digital: {
    id: 'certificado_digital',
    nome: 'Certificado Digital',
    cor: '#059669',
    corBg: 'bg-[#059669]/10',
    corBadge: 'bg-[#059669] text-white',
    subdivisoes: ['Certificado Digital'],
  },
}

export function formatarMoeda(valor: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(valor || 0)
}

// -------------------------------------------------------------
// Classificações Aprendidas (Classificação Automática Inteligente)
// -------------------------------------------------------------
export interface ClassificacaoAprendida extends RecordModel {
  user?: string
  descricao: string
  termo_chave?: string
  setor: Setor
  curso?: string
  origem_lancamento?: 'pagar' | 'receber'
  vezes_usado?: number
}

// -------------------------------------------------------------
// Configurações do Emitente
// -------------------------------------------------------------
// -------------------------------------------------------------
// Módulo de Devedores e Inadimplência Geral (Base de Cobrança)
// -------------------------------------------------------------
export type TipoDevedor = 'Aluno' | 'Cliente PF' | 'Cliente PJ' | 'Fornecedor' | 'Outro'
export type SetorDevedor =
  | 'Contábil'
  | 'Marketing'
  | 'Cursos e Treinamentos'
  | 'Certificado Digital'
export type StatusDevedor = 'Em aberto' | 'Em atraso' | 'Negociando' | 'Pago/Quitado'

export const TIPOS_DEVEDOR: TipoDevedor[] = [
  'Aluno',
  'Cliente PF',
  'Cliente PJ',
  'Fornecedor',
  'Outro',
]

export const SETORES_DEVEDOR: SetorDevedor[] = [
  'Contábil',
  'Marketing',
  'Cursos e Treinamentos',
  'Certificado Digital',
]

export const STATUS_DEVEDOR: StatusDevedor[] = [
  'Em aberto',
  'Em atraso',
  'Negociando',
  'Pago/Quitado',
]

export interface Devedor extends RecordModel {
  nome: string
  tipo: TipoDevedor
  cpf_cnpj?: string
  telefone?: string
  whatsapp?: string
  email?: string
  setor: SetorDevedor
  centro_custo?: string
  descricao_divida?: string
  valor_total: number
  valor_em_aberto: number
  parcelas_em_aberto?: number
  data_vencimento?: string
  status: StatusDevedor
  observacao?: string
  origem_referencia_id?: string
  origem_tipo?: string
  consentimento_whatsapp?: boolean
}

export interface ConfiguracoesEmitente extends RecordModel {
  nome_fantasia: string
  razao_social: string
  cnpj: string
  endereco?: string
  telefone?: string
  telefone2?: string
  telefone_atendimento?: string
  telefone_financeiro?: string
  email?: string
  cidade_uf?: string
  cep?: string
  nomenclaturas_boletos_cursos?: string
  valor_minimo_caixa?: number | null
  prazo_conferencia_dias?: number | null
  prazo_documentos_dias?: number | null
}

// -------------------------------------------------------------
// Turmas e Alunos (Cursos e Treinamentos)
// -------------------------------------------------------------
export type TipoTurma = 'curso' | 'treinamento'
export type TipoItemCatalogo = 'Curso' | 'Treinamento'

export interface CursoTreinamentoCatalogo extends RecordModel {
  nome: string
  tipo: TipoItemCatalogo
  valor_padrao?: number
  ativo?: boolean
  descricao?: string
}

export type FormaPagamentoAluno = 'a_vista' | 'parcelado'
export type MeioPagamentoAluno = 'debito' | 'pix' | 'dinheiro' | 'cartao' | 'boleto'
export type StatusAluno = 'pendente' | 'matriculado'

export interface Turma extends RecordModel {
  nome: string
  tipo: TipoTurma
  curso: string
  ativa?: boolean
}

export type TipoDocumentoAssinatura = 'ficha' | 'contrato' | 'termo' | 'todos'
export type StatusAssinaturaDocumento = 'enviado' | 'pendente' | 'assinado_aprovado' | 'recusado'

export interface AssinaturaDocumento extends RecordModel {
  matricula_id?: string
  tipo_documento: TipoDocumentoAssinatura
  titulo_documento?: string
  token_unico: string
  pacote_token?: string
  pacote_ordem?: number
  status: StatusAssinaturaDocumento
  contratante_nome: string
  contratante_cpf?: string
  contratante_telefone?: string
  contratante_email?: string
  html_documento?: string
  assinatura_imagem?: string
  assinatura_nome?: string
  assinatura_modo?: 'digitar' | 'desenhar' | 'upload' | string
  assinatura_ip?: string
  assinatura_user_agent?: string
  assinado_em?: string
  recusado_motivo?: string
  recusado_em?: string
  enviado_em?: string
  expand?: {
    matricula_id?: Aluno
  }
}

/**
 * Item do histórico de mudanças de condição aluno/responsável da matrícula.
 * Persistido em alunos.historico_condicao (JSON), padrão historico_recebimentos.
 */
export interface ItemHistoricoCondicao {
  data: string // ISO
  de: 'menor_dependente' | 'maior_independente'
  para: 'menor_dependente' | 'maior_independente'
  contratante_anterior_nome?: string
  contratante_anterior_cpf?: string
  contratante_novo_nome?: string
  contratante_novo_cpf?: string
  motivo?: string
  usuario?: string
}

export function rotuloCondicao(condicao?: string): string {
  return condicao === 'menor_dependente'
    ? 'Menor de idade ou dependente financeiro'
    : 'Maior e independente'
}

export interface Aluno extends RecordModel {
  nome: string
  cpf?: string
  email?: string
  telefone?: string
  endereco?: string
  turma: string
  forma_pagamento: FormaPagamentoAluno
  meio_pagamento: MeioPagamentoAluno
  valor: number
  numero_parcelas?: number
  data_vencimento?: string
  data_primeira_parcela?: string
  status: StatusAluno
  // Campos cadastrais ampliados
  naturalidade?: string
  profissao?: string
  data_nascimento?: string
  estado_civil?: string
  data_ingresso?: string
  menor_ou_dependente?: boolean
  nome_responsavel?: string
  cpf_responsavel?: string
  rg_responsavel?: string
  orgao_expedidor_responsavel?: string
  uf_orgao_responsavel?: string
  telefone_responsavel?: string
  whatsapp_responsavel?: string
  email_responsavel?: string
  endereco_responsavel?: string
  historico_condicao?: ItemHistoricoCondicao[]
  // Pagamento da taxa/matrícula separado do parcelamento do curso
  valor_matricula?: number
  meio_pagamento_matricula?: MeioPagamentoAluno
  data_pagamento_matricula?: string
  matricula_paga?: boolean
  // Configuração personalizada do boleto
  numero_inicial_boleto?: string
  documentos_gerados?: boolean
  data_documentos_gerados?: string
  documentos_lista?: string
  doc_detalhes_gerados?: DetalheDocumentosAluno
  expand?: {
    turma?: Turma
  }
}

export type TipoDocumentoOficial = 'ficha_cadastral' | 'contrato' | 'termo_boletos'

export interface ItemStatusDocumento {
  gerado: boolean
  data?: string
}

export interface DetalheDocumentosAluno {
  ultima_geracao?: string
  ficha_cadastral?: ItemStatusDocumento
  contrato?: ItemStatusDocumento
  termo_boletos?: ItemStatusDocumento
}

export interface RegistroGeracaoDocumentosLote extends RecordModel {
  turma_id?: string
  turma_nome?: string
  turma?: string
  total_alunos: number
  total_documentos: number
  total_sucesso: number
  total_erros: number
  tipos_documentos: TipoDocumentoOficial[]
  detalhes: Array<{
    aluno_id: string
    aluno_nome: string
    documentos_gerados: TipoDocumentoOficial[]
    status: 'sucesso' | 'erro' | 'parcial'
    erro?: string
  }>
  usuario?: string
  status: 'concluido' | 'concluido_com_erros' | 'erro'
}

// -------------------------------------------------------------
// Histórico de Cobrança e Inteligência
// -------------------------------------------------------------
export type CanalCobranca = 'WhatsApp' | 'E-mail' | 'Ligação'
export type TomCobranca =
  | 'Leve e Amigável'
  | 'Formal e Direto'
  | 'Firme'
  | 'Notificação Extrajudicial'
export type ResultadoCobranca =
  | 'prometeu_pagar'
  | 'pediu_prazo'
  | 'negou'
  | 'sem_resposta'
  | 'pagou'
  | 'em_negociacao'
  | 'contato_agendado'

export interface CobrancaHistoricoItem extends RecordModel {
  devedor?: string
  nome_contato: string
  canal: CanalCobranca
  data_hora: string
  tom: TomCobranca
  teor_mensagem?: string
  resposta_devedor?: string
  resultado?: ResultadoCobranca
  proximos_passos?: string
  data_proximo_contato?: string
  valor_cobrado?: number
  sucesso?: boolean
  expand?: {
    devedor?: Devedor
  }
}

export function formatarData(dataStr: string): string {
  if (!dataStr) return '-'
  try {
    const d = new Date(dataStr)
    return d.toLocaleDateString('pt-BR', { timeZone: 'UTC' })
  } catch {
    return dataStr
  }
}

// -------------------------------------------------------------
// Acordos de Renegociação (Módulo RENEG)
// -------------------------------------------------------------
export type StatusAcordoRenegociacao = 'Ativo' | 'Em atraso' | 'Concluído' | 'Cancelado'
export type StatusParcelaRenegociacao = 'pendente' | 'paga' | 'atrasada' | 'cancelada'

export interface ContaOriginalDetalhe {
  id: string
  descricao: string
  valor: number
  cliente?: string
  data_vencimento?: string
  identificador_titulo?: string
  origem?: string
  setor?: string
}

export interface ParcelaAcordoResumo {
  numero: number
  identificador_titulo: string // RENEG-YYYY-XXXX
  conta_receber_id: string
  valor: number
  data_vencimento: string
  status: StatusParcelaRenegociacao
  data_pagamento?: string
  forma_pagamento?: string
  observacao?: string
}

export interface AcordoRenegociacao extends RecordModel {
  codigo: string // RENEG-YYYY-XXXX
  devedor?: string
  devedor_nome: string
  devedor_cpf_cnpj?: string
  devedor_telefone?: string
  devedor_email?: string
  contratante_nome?: string
  contratante_cpf_cnpj?: string
  contratante_telefone?: string
  contratante_email?: string
  aluno_beneficiario_id?: string
  aluno_beneficiario_nome?: string
  tipo_contratante?: 'responsavel' | 'proprio_aluno' | 'cliente_direto'
  contas_originais_ids?: string[]
  contas_originais_detalhes?: ContaOriginalDetalhe[]
  valor_total_original: number
  valor_entrada?: number
  valor_renegociado: number
  valor_juros?: number
  tipo_juros?: 'reais' | 'percentual'
  valor_desconto?: number
  tipo_desconto?: 'reais' | 'percentual'
  numero_parcelas: number
  parcelas_geradas?: ParcelaAcordoResumo[]
  status: StatusAcordoRenegociacao
  observacao?: string
  criado_por?: string
  criado_por_nome?: string
  data_acordo?: string
  expand?: {
    devedor?: Devedor
  }
}

export function formatarDataHora(dataStr: string): string {
  if (!dataStr) return '-'
  try {
    const d = new Date(dataStr)
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return dataStr
  }
}

// -------------------------------------------------------------
// Prestação de Contas (Repasse a Parceiros & Fechamento Mensal)
// -------------------------------------------------------------
export type BaseCalculoParceiro = 'lucro' | 'receita'
export type StatusFechamento = 'confirmado' | 'estornado'

export interface ParceiroPrestacaoContas extends RecordModel {
  nome: string
  percentual: number // Ex: 50 para 50%
  base_calculo: BaseCalculoParceiro
  setores?: Setor[] // Setores selecionados
  subsetores?: string[] // Subsetores/origens específicas (ex: "Curso de Inglês")
  ativo?: boolean
  observacao?: string
  chave_identificador?: string
}

export type CategoriaDespesaPrestacao = 'guia' | 'taxa' | 'certificado_digital' | 'outros'

export interface DespesaPrestacaoContas extends RecordModel {
  parceiro: string // ID do parceiro
  parceiro_identificador?: string // ex: "adao"
  mes_referencia: string // ex: "2026-09"
  descricao: string
  valor: number
  data: string
  categoria: CategoriaDespesaPrestacao
  observacao?: string
  expand?: {
    parceiro?: ParceiroPrestacaoContas
  }
}

export interface DetalhamentoParceiroCalculado {
  parceiroId: string
  parceiroNome: string
  percentual: number
  baseCalculo: BaseCalculoParceiro
  setores: Setor[]
  subsetores: string[]
  receitasTotal: number
  despesasTotal: number
  lucroCalculado: number
  baseAplicada: number
  valorRepasse: number
  lucroNegativo?: boolean
  quantidadeReceitas: number
  quantidadeDespesas: number
  contaPagarGeradaId?: string
  percentualPorReceitaUtilizado?: boolean
  itensDetalhados?: {
    contaId: string
    descricao: string
    setor: string
    origem: string
    valor: number
    percentualAplicado: number
    valorRepasseCalculado: number
  }[]
  despesasLancadas?: {
    id: string
    descricao: string
    valor: number
    data: string
    categoria: CategoriaDespesaPrestacao
    observacao?: string
  }[]
}

export interface FechamentoPrestacaoContas extends RecordModel {
  mes_referencia: string // ex: "2026-09"
  status: StatusFechamento
  data_fechamento: string
  data_vencimento_padrao?: string
  itens_detalhamento: DetalhamentoParceiroCalculado[]
  total_repasse: number
  total_receitas_apuradas: number
  total_despesas_apuradas: number
  total_lucro_apurado: number
  observacao?: string
  contas_pagar_geradas_ids?: string[]
  fechado_por?: string
  fechado_por_nome?: string
}
