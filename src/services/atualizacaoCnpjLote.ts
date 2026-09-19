/**
 * Serviço de Atualização em Lote de CNPJs de Clientes.
 *
 * Responsável por:
 * 1. Filtrar clientes que possuem CNPJ válido
 * 2. Consultar a Receita via BrasilAPI (com fallback seguro ReceitaWS) em lote
 * 3. Atualizar: razão social, situação cadastral, endereço, CNAE e capital social
 * 4. PRESERVAR rigorosamente os dados do sócio e PF (nome_socio, cpf, endereco_socio, cidade_socio, etc.)
 * 5. Respeitar o limite da BrasilAPI com throttle configurável (padrão: ~3 requisições por minuto = 20s entre chamadas,
 *    podendo ser cancelado a qualquer momento pelo usuário sem travar a interface)
 * 6. Reportar progresso contínuo e emitir resumo final: atualizados, sem mudança, erros
 */

import { clientesService } from '@/services/clientes'
import {
  consultarCnpjPublico,
  limparCnpj,
  validarCnpj,
  type DadosConsultaCnpj,
} from '@/services/cnpj'
import { auditService } from '@/services/audit'
import type { Cliente } from '@/types/financeiro'

export interface ItemResultadoAtualizacaoLote {
  clienteId: string
  nomeOriginal: string
  cnpj: string
  status: 'atualizado' | 'sem_mudanca' | 'erro'
  detalhe?: string
  razaoSocialNova?: string
  situacaoNova?: string
}

export interface ResumoAtualizacaoLote {
  total: number
  processados: number
  atualizados: number
  semMudanca: number
  erros: number
  cancelado: boolean
  itens: ItemResultadoAtualizacaoLote[]
  iniciadoEm: string
  finalizadoEm: string
}

export interface ProgressoAtualizacaoLote {
  total: number
  atual: number
  clienteAtualNome: string
  cnpjAtual: string
  percentual: number
  atualizados: number
  semMudanca: number
  erros: number
  tempoRestanteEstimadoSegundos?: number
}

export interface OpcoesAtualizacaoLote {
  /**
   * Intervalo em milissegundos entre consultas para respeitar o rate-limit da BrasilAPI (padrão 20.500 ms = ~3/min)
   */
  intervaloMs?: number
  /**
   * Callback emitido a cada passo do progresso
   */
  onProgresso?: (progresso: ProgressoAtualizacaoLote) => void
  /**
   * Signal para permitir cancelamento amigável pelo usuário
   */
  signal?: AbortSignal
  /**
   * Lista restrita de IDs ou clientes (se omitido, busca todos os clientes PJ/CNPJ)
   */
  clientesAlvo?: Cliente[]
}

const INTERVALO_PADRAO_THROTTLE_MS = 20500 // ~3 chamadas por minuto (60s / 3 = 20s + margem)

/**
 * Normaliza string para comparação de igualdade sem ruídos
 */
function normalizar(val?: string | null): string {
  return (val || '').trim().toUpperCase()
}

/**
 * Determina se houve mudança relevante entre os dados retornados pela Receita e o registro atual.
 */
export function verificarDiferencaCnpj(
  cliente: Cliente,
  dados: DadosConsultaCnpj,
): { temMudanca: boolean; camposAlterados: string[]; payload: Partial<Cliente> } {
  const camposAlterados: string[] = []
  const payload: Partial<Cliente> = {}

  // 1. Razão Social (nome do cliente PJ)
  if (dados.razaoSocial && normalizar(cliente.nome) !== normalizar(dados.razaoSocial)) {
    payload.nome = dados.razaoSocial
    camposAlterados.push('razão social')
  }

  // 2. Situação Cadastral
  if (
    dados.situacaoCadastral &&
    normalizar(cliente.situacao_cadastral) !== normalizar(dados.situacaoCadastral)
  ) {
    payload.situacao_cadastral = dados.situacaoCadastral
    camposAlterados.push('situação cadastral')
  }

  if (
    dados.dataSituacaoCadastral &&
    cliente.data_situacao_cadastral !== dados.dataSituacaoCadastral
  ) {
    payload.data_situacao_cadastral = dados.dataSituacaoCadastral
  }

  // 3. Nome Fantasia (se houver e for diferente)
  if (dados.nomeFantasia && normalizar(cliente.nome_fantasia) !== normalizar(dados.nomeFantasia)) {
    payload.nome_fantasia = dados.nomeFantasia
    camposAlterados.push('nome fantasia')
  }

  // 4. Endereço (logradouro comercial, número, complemento, bairro)
  if (
    dados.enderecoCompleto &&
    normalizar(cliente.endereco) !== normalizar(dados.enderecoCompleto)
  ) {
    payload.endereco = dados.enderecoCompleto
    camposAlterados.push('logradouro comercial')
  }

  // Cidade
  if (dados.municipio && normalizar(cliente.cidade) !== normalizar(dados.municipio)) {
    payload.cidade = dados.municipio
    camposAlterados.push('cidade')
  }

  // UF / Estado
  if (dados.uf && normalizar(cliente.estado) !== normalizar(dados.uf)) {
    payload.estado = dados.uf.toUpperCase()
    camposAlterados.push('UF')
  }

  // CEP
  const cepLimpoNovo = (dados.cep || '').replace(/\D/g, '')
  const cepLimpoAtual = (cliente.cep || '').replace(/\D/g, '')
  if (cepLimpoNovo && cepLimpoAtual !== cepLimpoNovo) {
    payload.cep = dados.cep
    camposAlterados.push('CEP')
  }

  // 5. CNAE Principal
  if (
    dados.cnaePrincipalCodigo &&
    normalizar(cliente.cnae_principal_codigo) !== normalizar(dados.cnaePrincipalCodigo)
  ) {
    payload.cnae_principal_codigo = dados.cnaePrincipalCodigo
    camposAlterados.push('código CNAE')
  }

  if (
    dados.cnaePrincipalDescricao &&
    normalizar(cliente.cnae_principal_descricao) !== normalizar(dados.cnaePrincipalDescricao)
  ) {
    payload.cnae_principal_descricao = dados.cnaePrincipalDescricao
    if (!camposAlterados.includes('código CNAE')) {
      camposAlterados.push('descrição CNAE')
    }
  }

  // 6. Natureza Jurídica e Porte
  if (
    dados.naturezaJuridica &&
    normalizar(cliente.natureza_juridica) !== normalizar(dados.naturezaJuridica)
  ) {
    payload.natureza_juridica = dados.naturezaJuridica
  }

  if (dados.porte && normalizar(cliente.porte) !== normalizar(dados.porte)) {
    payload.porte = dados.porte
  }

  // 7. Data de Abertura
  if (dados.dataAbertura && cliente.data_abertura !== dados.dataAbertura) {
    payload.data_abertura = dados.dataAbertura
  }

  // 8. Capital Social
  if (
    dados.capitalSocial !== undefined &&
    !isNaN(dados.capitalSocial) &&
    (cliente.capital_social === undefined ||
      Math.abs((cliente.capital_social || 0) - dados.capitalSocial) > 0.01)
  ) {
    payload.capital_social = dados.capitalSocial
    camposAlterados.push('capital social')
  }

  // PRESERVAÇÃO MANDATÓRIA:
  // Nunca inclui nem sobrescreve campos de pessoa física/sócio:
  // nome_socio, cpf, endereco_socio, cidade_socio, estado_socio, cep_socio NUNCA entram no payload
  delete (payload as Record<string, unknown>).nome_socio
  delete (payload as Record<string, unknown>).cpf
  delete (payload as Record<string, unknown>).endereco_socio
  delete (payload as Record<string, unknown>).cidade_socio
  delete (payload as Record<string, unknown>).estado_socio
  delete (payload as Record<string, unknown>).cep_socio

  return {
    temMudanca: camposAlterados.length > 0,
    camposAlterados,
    payload,
  }
}

/**
 * Executa a atualização de CNPJs em lote de forma sequencial com throttle
 */
export async function executarAtualizacaoLoteCnpjs(
  opcoes: OpcoesAtualizacaoLote = {},
): Promise<ResumoAtualizacaoLote> {
  const { intervaloMs = INTERVALO_PADRAO_THROTTLE_MS, onProgresso, signal, clientesAlvo } = opcoes

  const iniciadoEm = new Date().toISOString()

  // 1. Obter clientes com CNPJ válido
  let baseClientes: Cliente[]
  if (clientesAlvo && clientesAlvo.length > 0) {
    baseClientes = clientesAlvo
  } else {
    baseClientes = await clientesService.listar()
  }

  const clientesComCnpj = baseClientes.filter((c) => {
    const raw = c.cnpj || (c.tipo === 'pj' ? c.cpf_cnpj : '')
    const digits = limparCnpj(raw || '')
    return digits.length === 14 && validarCnpj(digits)
  })

  const total = clientesComCnpj.length
  const itens: ItemResultadoAtualizacaoLote[] = []
  let atualizados = 0
  let semMudanca = 0
  let erros = 0
  let cancelado = false

  // Se não houver clientes com CNPJ
  if (total === 0) {
    const finalizadoEm = new Date().toISOString()
    return {
      total: 0,
      processados: 0,
      atualizados: 0,
      semMudanca: 0,
      erros: 0,
      cancelado: false,
      itens: [],
      iniciadoEm,
      finalizadoEm,
    }
  }

  // Notificação inicial
  onProgresso?.({
    total,
    atual: 0,
    clienteAtualNome: 'Iniciando verificação...',
    cnpjAtual: '',
    percentual: 0,
    atualizados: 0,
    semMudanca: 0,
    erros: 0,
    tempoRestanteEstimadoSegundos: Math.round((total * intervaloMs) / 1000),
  })

  for (let i = 0; i < total; i++) {
    if (signal?.aborted) {
      cancelado = true
      break
    }

    const cliente = clientesComCnpj[i]
    const cnpjDigits = limparCnpj(cliente.cnpj || cliente.cpf_cnpj || '')
    const percentual = Math.round(((i + 1) / total) * 100)
    const restante = total - (i + 1)
    const tempoEstimadoSeg = Math.round((restante * intervaloMs) / 1000)

    onProgresso?.({
      total,
      atual: i + 1,
      clienteAtualNome: cliente.nome,
      cnpjAtual: cliente.cnpj || cliente.cpf_cnpj || cnpjDigits,
      percentual,
      atualizados,
      semMudanca,
      erros,
      tempoRestanteEstimadoSegundos: tempoEstimadoSeg,
    })

    try {
      const res = await consultarCnpjPublico(cnpjDigits)

      if (res.sucesso && res.dados) {
        const { temMudanca, camposAlterados, payload } = verificarDiferencaCnpj(cliente, res.dados)

        if (temMudanca && Object.keys(payload).length > 0) {
          // Atualiza no banco PocketBase
          await clientesService.atualizar(cliente.id, payload as any)
          atualizados++
          itens.push({
            clienteId: cliente.id,
            nomeOriginal: cliente.nome,
            cnpj: cnpjDigits,
            status: 'atualizado',
            detalhe: `Atualizado: ${camposAlterados.join(', ')}`,
            razaoSocialNova: payload.nome || cliente.nome,
            situacaoNova: payload.situacao_cadastral || cliente.situacao_cadastral,
          })
        } else {
          semMudanca++
          itens.push({
            clienteId: cliente.id,
            nomeOriginal: cliente.nome,
            cnpj: cnpjDigits,
            status: 'sem_mudanca',
            detalhe: 'Dados na Receita já coincidem com o cadastro.',
          })
        }
      } else {
        erros++
        itens.push({
          clienteId: cliente.id,
          nomeOriginal: cliente.nome,
          cnpj: cnpjDigits,
          status: 'erro',
          detalhe: res.erro || 'Falha ao consultar CNPJ na Receita Federal.',
        })
      }
    } catch (err: unknown) {
      erros++
      const msg = err instanceof Error ? err.message : String(err)
      itens.push({
        clienteId: cliente.id,
        nomeOriginal: cliente.nome,
        cnpj: cnpjDigits,
        status: 'erro',
        detalhe: `Exceção: ${msg}`,
      })
    }

    // Se ainda há próximos clientes e não foi cancelado, aguarda o intervalo do throttle
    if (i < total - 1 && !signal?.aborted) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, intervaloMs)
        if (signal) {
          const onAbort = () => {
            clearTimeout(timer)
            resolve()
          }
          signal.addEventListener('abort', onAbort, { once: true })
        }
      })
    }
  }

  const finalizadoEm = new Date().toISOString()

  // Registrar auditoria da operação
  try {
    await auditService.registrar({
      acao: 'Atualização de CNPJs em Lote',
      area: 'Clientes',
      detalhe: `Processados ${itens.length}/${total} CNPJs. Atualizados: ${atualizados}, Sem mudança: ${semMudanca}, Erros: ${erros}${
        cancelado ? ' (Cancelado pelo usuário)' : ''
      }.`,
    })
  } catch (err) {
    console.warn('Erro ao gravar log de auditoria do lote:', err)
  }

  return {
    total,
    processados: itens.length,
    atualizados,
    semMudanca,
    erros,
    cancelado,
    itens,
    iniciadoEm,
    finalizadoEm,
  }
}
