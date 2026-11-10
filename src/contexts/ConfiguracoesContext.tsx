import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import type { ConfiguracoesEmitente, Setor, SetorInfo, SetorConfigRecord } from '@/types/financeiro'
import { SETORES } from '@/types/financeiro'
import { configuracoesService, DADOS_EMITENTE_PADRAO } from '@/services/configuracoes'
import { parseNomenclaturasConfig, parseNomenclaturasMultiConfig } from '@/lib/nomenclaturaBoletos'
import {
  setoresService,
  mesclarSetoresComFallback,
  PALETA_CORES_PADRAO,
  normalizarCorSetor,
  normalizarClasseCorLegada,
} from '@/services/setores'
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
  telefoneAtendimento: string
  telefoneFinanceiro: string
  telefones: string
  email: string
}

interface ConfiguracoesContextType {
  emitente: DadosEmitenteFormatados
  rawConfig: ConfiguracoesEmitente | null
  loading: boolean
  recarregar: () => Promise<void>
  nomenclaturasBoletos: Record<string, string>
  nomenclaturasMultiBoletos: Record<string, string[]>
  valorMinimoCaixa: number
  prazoPendenteConferenciaDias: number
  salvarEmitente: (dados: {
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
  }) => Promise<ConfiguracoesEmitente>
  // Setores e subdivisões dinâmicos com fallback
  setores: Record<string, SetorInfo>
  setoresLista: SetorInfo[]
  setoresRecords: SetorConfigRecord[]
  loadingSetores: boolean
  recarregarSetores: () => Promise<void>
  criarSetor: (input: { nome: string; chave?: string; subdivisoes?: string[] }) => Promise<void>
  renomearSetor: (setorKey: string, novoNome: string) => Promise<void>
  removerSetor: (setorKey: string) => Promise<void>
  adicionarSubdivisao: (setorKey: string, novaSubdivisao: string) => Promise<string[]>
  renomearSubdivisao: (setorKey: string, nomeAntigo: string, novoNome: string) => Promise<string[]>
  removerSubdivisao: (setorKey: string, nomeParaRemover: string) => Promise<string[]>
  restaurarPadraoSetores: (setorKey?: string) => Promise<void>
  obterSubdivisoesDoSetor: (setorKey: string) => string[]
  obterNomeSetor: (setorKey: string) => string
  obterCorSetor: (setorKey: string) => { cor: string; corBg: string; corBadge: string }
  verificarImpactoRemocao: (setorKey: string) => Promise<{
    contasReceber: number
    contasPagar: number
    devedores: number
    classificacoes: number
    podeExcluirDireto: boolean
  }>
}

// Fallback formatado padrão caso a requisição esteja em andamento ou offline
export const EMITENTE_FALLBACK: DadosEmitenteFormatados = {
  nomeFantasia: DADOS_EMITENTE_PADRAO.nome_fantasia,
  razaoSocial: DADOS_EMITENTE_PADRAO.razao_social,
  cnpj: DADOS_EMITENTE_PADRAO.cnpj,
  endereco: DADOS_EMITENTE_PADRAO.endereco || '',
  cidadeUf: DADOS_EMITENTE_PADRAO.cidade_uf || 'Sidrolândia - MS',
  cep: DADOS_EMITENTE_PADRAO.cep || '79.170-000',
  telefone1: '(67) 3272-5750',
  telefone2: '(67) 99932-9516',
  telefoneAtendimento: DADOS_EMITENTE_PADRAO.telefone_atendimento || '6798554802',
  telefoneFinanceiro: DADOS_EMITENTE_PADRAO.telefone_financeiro || '67999329516',
  telefones: `(67) 3272-5750 e (67) 99932-9516`,
  email: DADOS_EMITENTE_PADRAO.email || 'infolegis.contabil@gmail.com',
}

function formatarTelefoneLocal(val?: string): string {
  if (!val) return ''
  const digits = val.replace(/\D/g, '')
  if (digits.length === 11) {
    return digits.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3')
  }
  if (digits.length === 10) {
    return digits.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3')
  }
  return val
}

function formatarDados(config: ConfiguracoesEmitente | null): DadosEmitenteFormatados {
  if (!config) return EMITENTE_FALLBACK

  const telFin =
    config.telefone_financeiro ||
    config.telefone ||
    DADOS_EMITENTE_PADRAO.telefone_financeiro ||
    '67999329516'
  const telAten =
    config.telefone_atendimento ||
    config.telefone2 ||
    DADOS_EMITENTE_PADRAO.telefone_atendimento ||
    '6798554802'

  const fmtFin = formatarTelefoneLocal(telFin)
  const fmtAten = formatarTelefoneLocal(telAten)

  let tels = fmtFin
  if (fmtFin && fmtAten && fmtFin !== fmtAten) {
    tels = `${fmtFin} e ${fmtAten}`
  } else if (fmtAten) {
    tels = fmtAten
  }

  return {
    nomeFantasia: config.nome_fantasia || EMITENTE_FALLBACK.nomeFantasia,
    razaoSocial: config.razao_social || EMITENTE_FALLBACK.razaoSocial,
    cnpj: config.cnpj || EMITENTE_FALLBACK.cnpj,
    endereco: config.endereco || EMITENTE_FALLBACK.endereco,
    cidadeUf: config.cidade_uf || EMITENTE_FALLBACK.cidadeUf,
    cep: config.cep || EMITENTE_FALLBACK.cep,
    telefone1: fmtFin,
    telefone2: fmtAten,
    telefoneAtendimento: telAten,
    telefoneFinanceiro: telFin,
    telefones: tels || EMITENTE_FALLBACK.telefones,
    email: config.email || EMITENTE_FALLBACK.email,
  }
}

const ConfiguracoesContext = createContext<ConfiguracoesContextType | undefined>(undefined)

export function ConfiguracoesProvider({ children }: { children: ReactNode }) {
  const [rawConfig, setRawConfig] = useState<ConfiguracoesEmitente | null>(null)
  const [loading, setLoading] = useState(true)

  // Estado dos setores e subdivisões dinâmicos
  const [setoresRecords, setSetoresRecords] = useState<SetorConfigRecord[]>([])
  const [loadingSetores, setLoadingSetores] = useState(true)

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

  const carregarSetores = useCallback(async () => {
    try {
      const records = await setoresService.listar()
      setSetoresRecords(records)
    } catch (err) {
      console.warn('Não foi possível carregar setores do banco, usando fallback:', err)
    } finally {
      setLoadingSetores(false)
    }
  }, [])

  useEffect(() => {
    carregar()
    carregarSetores()
  }, [carregar, carregarSetores])

  // Assinatura em tempo real para refletir alterações instantaneamente em todas as telas
  useRealtime<ConfiguracoesEmitente>('configuracoes_emitente', (data) => {
    if (data.action === 'delete') {
      setRawConfig(null)
    } else {
      setRawConfig(data.record)
    }
  })

  useRealtime<SetorConfigRecord>('setores_subdivisoes', () => {
    carregarSetores()
  })

  const salvarEmitente = async (dados: {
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
  }) => {
    const salvo = await configuracoesService.salvar(dados, rawConfig?.id)
    setRawConfig(salvo)
    return salvo
  }

  const emitente = formatarDados(rawConfig)
  const valorMinimoCaixa =
    typeof rawConfig?.valor_minimo_caixa === 'number'
      ? rawConfig.valor_minimo_caixa
      : (DADOS_EMITENTE_PADRAO.valor_minimo_caixa ?? 0)
  // Prazo (em dias) para considerar documento de matrícula pendente além do prazo no
  // Relatório de Conferência. Padrão de 30 dias quando não configurado.
  const prazoPendenteConferenciaDias =
    typeof rawConfig?.prazo_conferencia_dias === 'number' && rawConfig.prazo_conferencia_dias > 0
      ? Math.floor(rawConfig.prazo_conferencia_dias)
      : typeof rawConfig?.prazo_documentos_dias === 'number' && rawConfig.prazo_documentos_dias > 0
        ? Math.floor(rawConfig.prazo_documentos_dias)
        : 30
  const nomenclaturasBoletos = parseNomenclaturasConfig(rawConfig?.nomenclaturas_boletos_cursos)
  const nomenclaturasMultiBoletos = parseNomenclaturasMultiConfig(
    rawConfig?.nomenclaturas_boletos_cursos,
  )

  // Dicionário mesclado com fallback garantido
  const setores = mesclarSetoresComFallback(setoresRecords)

  // Lista ordenada de setores (para dropdowns, selects, abas)
  const setoresLista: SetorInfo[] = Object.values(setores)

  const criarSetor = async (input: { nome: string; chave?: string; subdivisoes?: string[] }) => {
    await setoresService.criarSetor({
      nome: input.nome,
      setor: input.chave,
      subdivisoes: input.subdivisoes,
    })
    await carregarSetores()
  }

  const renomearSetor = async (setorKey: string, novoNome: string) => {
    await setoresService.renomearSetor(setorKey, novoNome)
    await carregarSetores()
  }

  const removerSetor = async (setorKey: string) => {
    await setoresService.removerSetor(setorKey)
    await carregarSetores()
  }

  const adicionarSubdivisao = async (setorKey: string, novaSubdivisao: string) => {
    const res = await setoresService.adicionarSubdivisao(setorKey, novaSubdivisao)
    await carregarSetores()
    return res
  }

  const renomearSubdivisao = async (setorKey: string, nomeAntigo: string, novoNome: string) => {
    const res = await setoresService.editarSubdivisao(setorKey, nomeAntigo, novoNome)
    await carregarSetores()
    return res
  }

  const removerSubdivisao = async (setorKey: string, nomeParaRemover: string) => {
    const res = await setoresService.removerSubdivisao(setorKey, nomeParaRemover)
    await carregarSetores()
    return res
  }

  const restaurarPadraoSetores = async (setorKey?: string) => {
    await setoresService.restaurarPadrao(setorKey)
    await carregarSetores()
  }

  const obterSubdivisoesDoSetor = (setorKey: string): string[] => {
    if (setores[setorKey]?.subdivisoes) {
      return setores[setorKey].subdivisoes
    }
    return (SETORES as Record<string, SetorInfo>)[setorKey]?.subdivisoes || []
  }

  const obterNomeSetor = (setorKey: string): string => {
    if (!setorKey) return ''
    if (setores[setorKey]?.nome) return setores[setorKey].nome
    const fallback = (SETORES as Record<string, SetorInfo>)[setorKey]
    if (fallback?.nome) return fallback.nome
    return setorKey.replace(/_/g, ' ')
  }

  const obterCorSetor = (setorKey: string) => {
    if (setores[setorKey]) {
      return {
        cor: normalizarCorSetor(setores[setorKey].cor),
        corBg: normalizarClasseCorLegada(setores[setorKey].corBg),
        corBadge: normalizarClasseCorLegada(setores[setorKey].corBadge),
      }
    }
    const fallback = (SETORES as Record<string, SetorInfo>)[setorKey]
    if (fallback) {
      return {
        cor: normalizarCorSetor(fallback.cor),
        corBg: normalizarClasseCorLegada(fallback.corBg),
        corBadge: normalizarClasseCorLegada(fallback.corBadge),
      }
    }
    // Atribuição estável baseada no hash do setorKey caso não esteja no mapa
    let hash = 0
    const str = String(setorKey || '')
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i)
      hash |= 0
    }
    const idx = Math.abs(hash) % PALETA_CORES_PADRAO.length
    const paleta = PALETA_CORES_PADRAO[idx]
    return {
      cor: normalizarCorSetor(paleta.cor),
      corBg: normalizarClasseCorLegada(paleta.bg),
      corBadge: normalizarClasseCorLegada(paleta.badge),
    }
  }

  return (
    <ConfiguracoesContext.Provider
      value={{
        emitente,
        rawConfig,
        valorMinimoCaixa,
        prazoPendenteConferenciaDias,
        nomenclaturasBoletos,
        nomenclaturasMultiBoletos,
        loading,
        recarregar: carregar,
        salvarEmitente,
        setores,
        setoresLista,
        setoresRecords,
        loadingSetores,
        recarregarSetores: carregarSetores,
        criarSetor,
        renomearSetor,
        removerSetor,
        adicionarSubdivisao,
        renomearSubdivisao,
        removerSubdivisao,
        restaurarPadraoSetores,
        obterSubdivisoesDoSetor,
        obterNomeSetor,
        obterCorSetor,
        verificarImpactoRemocao: (key) => setoresService.verificarImpactoRemocao(key),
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
      valorMinimoCaixa: 0,
      prazoPendenteConferenciaDias: 30,
      nomenclaturasBoletos: parseNomenclaturasConfig(null),
      nomenclaturasMultiBoletos: parseNomenclaturasMultiConfig(null),
      loading: false,
      recarregar: async () => {},
      salvarEmitente: async (dados) => {
        return await configuracoesService.salvar(dados as any)
      },
      setores: SETORES,
      setoresLista: Object.values(SETORES),
      setoresRecords: [],
      loadingSetores: false,
      recarregarSetores: async () => {},
      criarSetor: async () => {},
      renomearSetor: async () => {},
      removerSetor: async () => {},
      adicionarSubdivisao: async () => [],
      renomearSubdivisao: async () => [],
      removerSubdivisao: async () => [],
      restaurarPadraoSetores: async () => {},
      obterSubdivisoesDoSetor: (key) =>
        (SETORES as Record<string, SetorInfo>)[key]?.subdivisoes || [],
      obterNomeSetor: (key) => (SETORES as Record<string, SetorInfo>)[key]?.nome || key,
      obterCorSetor: (key) => {
        const f = (SETORES as Record<string, SetorInfo>)[key]
        if (f) {
          return {
            cor: normalizarCorSetor(f.cor),
            corBg: normalizarClasseCorLegada(f.corBg),
            corBadge: normalizarClasseCorLegada(f.corBadge),
          }
        }
        let hash = 0
        const str = String(key || '')
        for (let i = 0; i < str.length; i++) {
          hash = (hash << 5) - hash + str.charCodeAt(i)
          hash |= 0
        }
        const idx = Math.abs(hash) % PALETA_CORES_PADRAO.length
        const paleta = PALETA_CORES_PADRAO[idx]
        return {
          cor: normalizarCorSetor(paleta.cor),
          corBg: normalizarClasseCorLegada(paleta.bg),
          corBadge: normalizarClasseCorLegada(paleta.badge),
        }
      },
      verificarImpactoRemocao: async () => ({
        contasReceber: 0,
        contasPagar: 0,
        devedores: 0,
        classificacoes: 0,
        podeExcluirDireto: true,
      }),
    }
  }
  return ctx
}
