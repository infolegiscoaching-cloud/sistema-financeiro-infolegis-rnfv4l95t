import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import type { ConfiguracoesEmitente } from '@/types/financeiro'
import { configuracoesService, DADOS_EMITENTE_PADRAO } from '@/services/configuracoes'
import { useRealtime } from '@/hooks/use-realtime'

export interface DadosEmitenteFormatados {
  nomeFantasia: string
  razaoSocial: string
  cnpj: string
  endereco: string
  cidadeUf: string
  cep: string
  telefone1: string
  telefone2: string
  telefones: string
  email: string
}

interface ConfiguracoesContextType {
  emitente: DadosEmitenteFormatados
  rawConfig: ConfiguracoesEmitente | null
  loading: boolean
  recarregar: () => Promise<void>
  nomenclaturasBoletos: Record<string, string>
  salvarEmitente: (dados: {
    nome_fantasia: string
    razao_social: string
    cnpj: string
    endereco?: string
    telefone?: string
    telefone2?: string
    email?: string
    cidade_uf?: string
    cep?: string
    nomenclaturas_boletos_cursos?: string
  }) => Promise<ConfiguracoesEmitente>
}

// Fallback formatado padrão caso a requisição esteja em andamento ou offline
export const EMITENTE_FALLBACK: DadosEmitenteFormatados = {
  nomeFantasia: DADOS_EMITENTE_PADRAO.nome_fantasia,
  razaoSocial: DADOS_EMITENTE_PADRAO.razao_social,
  cnpj: DADOS_EMITENTE_PADRAO.cnpj,
  endereco: DADOS_EMITENTE_PADRAO.endereco || '',
  cidadeUf: DADOS_EMITENTE_PADRAO.cidade_uf || 'Sidrolândia - MS',
  cep: DADOS_EMITENTE_PADRAO.cep || '79.170-000',
  telefone1: DADOS_EMITENTE_PADRAO.telefone || '',
  telefone2: DADOS_EMITENTE_PADRAO.telefone2 || '',
  telefones: `${DADOS_EMITENTE_PADRAO.telefone}${DADOS_EMITENTE_PADRAO.telefone2 ? ` e ${DADOS_EMITENTE_PADRAO.telefone2}` : ''}`,
  email: DADOS_EMITENTE_PADRAO.email || '',
}

function formatarDados(config: ConfiguracoesEmitente | null): DadosEmitenteFormatados {
  if (!config) return EMITENTE_FALLBACK

  const tel1 = config.telefone || ''
  const tel2 = config.telefone2 || ''
  let tels = tel1
  if (tel1 && tel2) {
    tels = `${tel1} e ${tel2}`
  } else if (tel2) {
    tels = tel2
  }

  return {
    nomeFantasia: config.nome_fantasia || EMITENTE_FALLBACK.nomeFantasia,
    razaoSocial: config.razao_social || EMITENTE_FALLBACK.razaoSocial,
    cnpj: config.cnpj || EMITENTE_FALLBACK.cnpj,
    endereco: config.endereco || EMITENTE_FALLBACK.endereco,
    cidadeUf: config.cidade_uf || EMITENTE_FALLBACK.cidadeUf,
    cep: config.cep || EMITENTE_FALLBACK.cep,
    telefone1: tel1,
    telefone2: tel2,
    telefones: tels || EMITENTE_FALLBACK.telefones,
    email: config.email || EMITENTE_FALLBACK.email,
  }
}

const ConfiguracoesContext = createContext<ConfiguracoesContextType | undefined>(undefined)

export function ConfiguracoesProvider({ children }: { children: ReactNode }) {
  const [rawConfig, setRawConfig] = useState<ConfiguracoesEmitente | null>(null)
  const [loading, setLoading] = useState(true)

  const carregar = useCallback(async () => {
    try {
      const record = await configuracoesService.obter()
      setRawConfig(record)
    } catch (err) {
      console.warn('Não foi possível carregar configurações do emitente, usando fallback:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  // Assinatura em tempo real para refletir alterações instantaneamente em todas as telas
  useRealtime<ConfiguracoesEmitente>('configuracoes_emitente', (data) => {
    if (data.action === 'delete') {
      setRawConfig(null)
    } else {
      setRawConfig(data.record)
    }
  })

  const salvarEmitente = async (dados: {
    nome_fantasia: string
    razao_social: string
    cnpj: string
    endereco?: string
    telefone?: string
    telefone2?: string
    email?: string
    cidade_uf?: string
    cep?: string
    nomenclaturas_boletos_cursos?: string
  }) => {
    const salvo = await configuracoesService.salvar(dados, rawConfig?.id)
    setRawConfig(salvo)
    return salvo
  }

  const emitente = formatarDados(rawConfig)
  let nomenclaturasBoletos: Record<string, string> = {}
  try {
    if (rawConfig?.nomenclaturas_boletos_cursos) {
      nomenclaturasBoletos = JSON.parse(rawConfig.nomenclaturas_boletos_cursos)
    }
  } catch {
    nomenclaturasBoletos = {}
  }

  return (
    <ConfiguracoesContext.Provider
      value={{
        emitente,
        rawConfig,
        nomenclaturasBoletos,
        loading,
        recarregar: carregar,
        salvarEmitente,
      }}
    >
      {children}
    </ConfiguracoesContext.Provider>
  )
}

export function useConfiguracoes(): ConfiguracoesContextType {
  const ctx = useContext(ConfiguracoesContext)
  if (!ctx) {
    // Caso usado fora do provider, retorna o fallback com funções seguras
    return {
      emitente: EMITENTE_FALLBACK,
      rawConfig: null,
      nomenclaturasBoletos: {},
      loading: false,
      recarregar: async () => {},
      salvarEmitente: async (dados) => {
        return await configuracoesService.salvar(dados as any)
      },
    }
  }
  return ctx
}
