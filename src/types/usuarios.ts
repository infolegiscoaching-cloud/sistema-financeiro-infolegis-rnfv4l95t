import type { RecordModel } from 'pocketbase'

export type UserRole = 'Administrador' | 'Operador'

export type AcaoPermissao = 'consultar' | 'cadastrar' | 'editar' | 'excluir'

export interface AreaPermissoes {
  consultar: boolean
  cadastrar: boolean
  editar: boolean
  excluir: boolean
}

// Chave da área (identificador único da rota/módulo)
export type AreaSistemaId =
  | 'dashboard'
  | 'painel'
  | 'contas-pagar'
  | 'contas-receber'
  | 'cobrancas'
  | 'devedores'
  | 'renegociacoes'
  | 'relatorio-turma'
  | 'relatorio-conferencia'
  | 'turmas'
  | 'alunos'
  | 'contas'
  | 'conciliacao'
  | 'clientes'
  | 'fornecedores'
  | 'colaboradores'
  | 'vales'
  | 'comissoes'
  | 'relatorio-comissoes'
  | 'plr'
  | 'recibos'
  | 'relatorios'
  | 'importar-dados'
  | 'gestao-operadores'
  | 'prestacao-contas'
  | 'cobrancas-contratante'
  | 'configuracoes'

export interface DefinicaoArea {
  id: AreaSistemaId
  nome: string
  path: string
  descricao: string
  acoesDisponiveis: AcaoPermissao[]
  apenasAdmin?: boolean // Ex: configuracoes
}

export const AREAS_SISTEMA: DefinicaoArea[] = [
  {
    id: 'dashboard',
    nome: 'Dashboard Executivo',
    path: '/',
    descricao: 'Visão executiva com indicadores consolidados e gráficos financeiros.',
    acoesDisponiveis: ['consultar'],
  },
  {
    id: 'painel',
    nome: 'Painel Financeiro',
    path: '/painel',
    descricao: 'Resumo operacional de entradas, saídas, saldos e movimentações.',
    acoesDisponiveis: ['consultar'],
  },
  {
    id: 'contas-pagar',
    nome: 'Contas a Pagar',
    path: '/contas-pagar',
    descricao: 'Gestão de despesas, contas de fornecedores, pagamentos e conciliação.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'contas-receber',
    nome: 'Contas a Receber',
    path: '/contas-receber',
    descricao: 'Gestão de receitas, mensalidades de cursos, honorários e baixa de títulos.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'devedores',
    nome: 'Devedores e Cobranças',
    path: '/devedores',
    descricao:
      'Painel unificado de devedores, faixas de vencimento, acionamento por WhatsApp/E-mail e histórico de cobrança.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'renegociacoes',
    nome: 'Acordos de Renegociação',
    path: '/renegociacoes',
    descricao: 'Parcelamento de dívidas em atraso com identificador RENEG e controle de títulos.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'cobrancas-contratante',
    nome: 'Cobranças por Contratante',
    path: '/cobrancas-contratante',
    descricao:
      'Visão consolidada de cobranças agrupadas por responsável financeiro e beneficiários.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'relatorio-turma',
    nome: 'Relat. por Turma',
    path: '/relatorio-turma',
    descricao: 'Acompanhamento do status financeiro e pagamentos por turma.',
    acoesDisponiveis: ['consultar'],
  },
  {
    id: 'relatorio-conferencia',
    nome: 'Relat. Conferência',
    path: '/relatorio-conferencia',
    descricao:
      'Conferência cadastral e contratual das matrículas: documentos gerados/pendentes e inconsistências.',
    acoesDisponiveis: ['consultar'],
  },
  {
    id: 'turmas',
    nome: 'Turmas (Cursos)',
    path: '/turmas',
    descricao: 'Cadastro e gerenciamento de turmas e cursos ativos.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'alunos',
    nome: 'Alunos & Matrículas',
    path: '/alunos',
    descricao: 'Matrícula individual, lote, parcelamentos, ficha e contrato com assinatura.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'contas',
    nome: 'Contas & Caixa',
    path: '/contas',
    descricao: 'Gerenciamento de contas bancárias e caixas da empresa.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'conciliacao',
    nome: 'Conciliação Bancária',
    path: '/conciliacao',
    descricao: 'Conferência de extrato e conciliação de lançamentos.',
    acoesDisponiveis: ['consultar', 'editar'],
  },
  {
    id: 'clientes',
    nome: 'Clientes e Empresas',
    path: '/clientes',
    descricao: 'Cadastro de pessoas físicas e jurídicas clientes da Infolegis.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'fornecedores',
    nome: 'Fornecedores',
    path: '/fornecedores',
    descricao: 'Cadastro e contatos de fornecedores e prestadores de serviço.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'colaboradores',
    nome: 'Colaboradores',
    path: '/colaboradores',
    descricao: 'Registro da equipe, funções, setores e dados para comissões/vales.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'vales',
    nome: 'Vales & Adiantamentos',
    path: '/vales',
    descricao: 'Controle de saídas de caixa e vales concedidos aos colaboradores.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'comissoes',
    nome: 'Comissões',
    path: '/comissoes',
    descricao: 'Cálculo e pagamento de comissões por vendas e indicações.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'relatorio-comissoes',
    nome: 'Relat. Comissões',
    path: '/relatorio-comissoes',
    descricao: 'Demonstrativo consolidado de comissões por período e colaborador.',
    acoesDisponiveis: ['consultar'],
  },
  {
    id: 'plr',
    nome: 'PLR',
    path: '/plr',
    descricao: 'Participação nos Lucros e Resultados: períodos e rateios.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'recibos',
    nome: 'Recibos',
    path: '/recibos',
    descricao: 'Emissão, numeração automática e impressão de recibos oficiais.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'relatorios',
    nome: 'Relatórios Financeiros',
    path: '/relatorios',
    descricao: 'DRE, fluxo de caixa e exportação para Excel e PDF.',
    acoesDisponiveis: ['consultar'],
  },
  {
    id: 'importar-dados',
    nome: 'Importar Dados',
    path: '/importar-dados',
    descricao: 'Carga em lote de clientes, fornecedores e lançamentos financeiros.',
    acoesDisponiveis: ['consultar', 'cadastrar'],
  },
  {
    id: 'prestacao-contas',
    nome: 'Prestação de Contas',
    path: '/prestacao-contas',
    descricao:
      'Configuração de parceiros, apuração mensal de repasses sobre lucro ou receita e fechamento de contas a pagar.',
    acoesDisponiveis: ['consultar', 'cadastrar', 'editar', 'excluir'],
  },
  {
    id: 'gestao-operadores',
    nome: 'Gestão por Operador',
    path: '/gestao-operadores',
    descricao: 'Ranking e indicadores de eficiência e desempenho da equipe de operadores.',
    acoesDisponiveis: ['consultar'],
    apenasAdmin: true,
  },
  {
    id: 'configuracoes',
    nome: 'Configurações',
    path: '/configuracoes',
    descricao: 'Dados do emitente, gestão de usuários do sistema e auditoria.',
    acoesDisponiveis: ['consultar', 'editar'],
    apenasAdmin: true,
  },
]

export type PermissoesUsuario = Partial<Record<AreaSistemaId, AreaPermissoes>>

export interface UserSystemRecord extends RecordModel {
  email: string
  name: string
  avatar?: string
  role?: UserRole
  ativo?: boolean
  permissoes?: PermissoesUsuario | string
  aprovacao_pendente?: boolean
  convite_origem_token?: string
  convite_origem_data?: string
  data_solicitacao?: string
  created: string
  updated: string
}

export interface AuditLogItem extends RecordModel {
  usuario?: string
  usuario_email?: string
  usuario_nome?: string
  acao: string
  area: string
  detalhe?: string
  created: string
  updated: string
}

export type StatusConvite = 'pendente' | 'aceito' | 'revogado' | 'vencido'

export interface UserInviteRecord extends RecordModel {
  token: string
  email?: string
  security_code?: string
  role: UserRole
  permissoes?: PermissoesUsuario | string
  status: 'pendente' | 'aceito' | 'revogado'
  criado_por?: string
  criado_por_nome?: string
  criado_por_email?: string
  expires_at: string
  used_at?: string
  used_by?: string
  created: string
  updated: string
}

export interface ConvitePublicoInfo {
  id: string
  role: UserRole
  status: StatusConvite
  email?: string
  criado_por_nome?: string
  created?: string
  expires_at: string
  permissoes?: PermissoesUsuario
  is_valid: boolean
}

// Helpers de permissão padrão
export function getPermissoesPadrao(role: UserRole): PermissoesUsuario {
  const result: PermissoesUsuario = {}
  AREAS_SISTEMA.forEach((area) => {
    if (role === 'Administrador') {
      result[area.id] = {
        consultar: true,
        cadastrar: true,
        editar: true,
        excluir: true,
      }
    } else {
      // Operador: todas as áreas operacionais com acesso total exceto Configurações
      if (area.apenasAdmin) {
        result[area.id] = {
          consultar: false,
          cadastrar: false,
          editar: false,
          excluir: false,
        }
      } else {
        result[area.id] = {
          consultar: true,
          cadastrar: true,
          editar: true,
          excluir: false, // Por padrão Operador não tem excluir habilitado, mas pode ser marcado individualmente
        }
      }
    }
  })
  return result
}
