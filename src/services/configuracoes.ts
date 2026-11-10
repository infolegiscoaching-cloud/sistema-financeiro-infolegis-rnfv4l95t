import pb from '@/lib/pocketbase/client'
import type { ConfiguracoesEmitente } from '@/types/financeiro'

export const TELEFONE_PADRAO_ATENDIMENTO = '6798554802'
export const TELEFONE_PADRAO_FINANCEIRO = '67999329516'
export const TELEFONE_PADRAO_FINANCEIRO_FIXO = '6732725750'

export interface ConfiguracoesEmitenteInput {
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

export const DADOS_EMITENTE_PADRAO: ConfiguracoesEmitenteInput = {
  nome_fantasia: 'INFOLEGIS',
  razao_social: 'Cleiton da Silva Frutuoso',
  cnpj: '22.587.394/0001-69',
  endereco: 'Rua Mato Grosso, 199, Loteamento Porto Seguro, Sidrolândia - MS, CEP 79.170-000',
  telefone: '67999329516',
  telefone2: '6798554802',
  telefone_atendimento: TELEFONE_PADRAO_ATENDIMENTO,
  telefone_financeiro: TELEFONE_PADRAO_FINANCEIRO,
  email: 'infolegis.contabil@gmail.com',
  cidade_uf: 'Sidrolândia - MS',
  cep: '79.170-000',
  valor_minimo_caixa: 0,
  nomenclaturas_boletos_cursos: JSON.stringify({
    'Curso de Inglês': 'INGLES',
    'Curso de Informática': 'INFO',
    'Assistente Administrativo': 'ADM',
    'Serviços Contábeis': 'CONT',
    Marketing: 'MKT',
    Negociação: 'RENEG',
    'Empreendedorismo e Negócios': 'CEN',
    Treinamentos: 'TREIN',
    Palestras: 'PALEST',
  }),
}

export const configuracoesService = {
  /**
   * Obtém as configurações do emitente (padrão singleton: primeiro registro).
   * Se ainda não existir registro na base, cria um com os dados padrão e retorna.
   */
  async obter(): Promise<ConfiguracoesEmitente> {
    const records = await pb
      .collection('configuracoes_emitente')
      .getList<ConfiguracoesEmitente>(1, 1)
    if (records.items.length > 0) {
      return records.items[0]
    }

    // Se não existir registro, cria o primeiro com os dados padrão
    const novo = await pb
      .collection('configuracoes_emitente')
      .create<ConfiguracoesEmitente>(DADOS_EMITENTE_PADRAO)
    return novo
  },

  /**
   * Salva ou atualiza as configurações do emitente.
   */
  async salvar(dados: ConfiguracoesEmitenteInput, id?: string): Promise<ConfiguracoesEmitente> {
    if (id) {
      return await pb.collection('configuracoes_emitente').update<ConfiguracoesEmitente>(id, dados)
    }

    // Verifica se já existe um registro para atualizar
    const records = await pb
      .collection('configuracoes_emitente')
      .getList<ConfiguracoesEmitente>(1, 1)
    if (records.items.length > 0) {
      return await pb
        .collection('configuracoes_emitente')
        .update<ConfiguracoesEmitente>(records.items[0].id, dados)
    }

    return await pb.collection('configuracoes_emitente').create<ConfiguracoesEmitente>(dados)
  },
}
