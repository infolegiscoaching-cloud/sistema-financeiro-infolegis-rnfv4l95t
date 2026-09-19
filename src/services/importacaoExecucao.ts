import pb from '@/lib/pocketbase/client'
import type { TipoImportacao } from './importacaoModelos'
import type {
  LinhaImportacao,
  ClienteFornecedorMapeado,
  ContaFinanceiraMapeada,
} from './importacaoParser'
import { limparDocumento } from './importacaoParser'
import { clientesService } from './clientes'
import { fornecedoresService } from './fornecedores'
import { contasPagarService, contasReceberService } from './financeiro'
import type { Cliente, Fornecedor } from '@/types/financeiro'

export interface ItemResumoExecucao {
  numeroLinha: number
  descricao: string
  status: 'importado' | 'atualizado' | 'ignorado_duplicado' | 'ignorado_erro'
  detalhe?: string
}

export interface ResumoImportacaoFinal {
  tipo: TipoImportacao
  totalLidas: number
  totalImportadas: number
  totalAtualizadas: number
  totalIgnoradasErros: number
  totalIgnoradasDuplicadas: number
  itens: ItemResumoExecucao[]
}

interface ItemBatchPayload {
  numeroLinha: number
  operacao: 'criar' | 'atualizar' | 'pular'
  id?: string
  detalhe?: string
  dados: Record<string, unknown>
}

interface RespostaBatchHook {
  success: boolean
  tipo: string
  totalEnviados: number
  resultados: Array<{
    numeroLinha: number
    descricao: string
    status: 'importado' | 'atualizado' | 'ignorado_duplicado' | 'ignorado_erro'
    id?: string
    detalhe?: string
  }>
  error?: string
}

/**
 * Espera assíncrona para implementar backoff exponencial.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Executa uma chamada HTTP com tentativas automáticas e backoff exponencial
 * para resiliência total contra limites temporários de requisição (HTTP 429) ou instabilidades de rede.
 */
async function executarComRetry<T>(
  fn: () => Promise<T>,
  maxTentativas = 4,
  delayInicialMs = 600,
): Promise<T> {
  let tentativa = 0
  let delay = delayInicialMs

  while (tentativa < maxTentativas) {
    try {
      return await fn()
    } catch (err: unknown) {
      tentativa++
      const errorObj = err as { status?: number; statusCode?: number; message?: string }
      const statusHttp = errorObj?.status || errorObj?.statusCode
      const ehRateLimitOuRede =
        statusHttp === 429 ||
        statusHttp === 503 ||
        statusHttp === 502 ||
        (errorObj?.message &&
          (errorObj.message.toLowerCase().includes('too many requests') ||
            errorObj.message.toLowerCase().includes('rate limit') ||
            errorObj.message.toLowerCase().includes('failed to fetch') ||
            errorObj.message.toLowerCase().includes('networkerror')))

      if (tentativa >= maxTentativas || !ehRateLimitOuRede) {
        throw err
      }

      console.warn(
        `[IMPORTACAO_RETRY] Tentativa ${tentativa}/${maxTentativas} falhou com status ${statusHttp || 'rede'}. Aguardando ${delay}ms para tentar novamente...`,
      )
      await sleep(delay)
      delay *= 2 // Backoff exponencial: 600ms -> 1200ms -> 2400ms
    }
  }

  throw new Error('Número máximo de tentativas atingido.')
}

/**
 * Envia um chunk de itens ao endpoint server-side /backend/v1/importacao/batch com retry automático.
 */
async function enviarChunkServerSide(
  tipo: TipoImportacao,
  itens: ItemBatchPayload[],
): Promise<RespostaBatchHook> {
  return await executarComRetry(async () => {
    return await pb.send<RespostaBatchHook>('/backend/v1/importacao/batch', {
      method: 'POST',
      body: {
        tipo,
        itens,
      },
    })
  })
}

/**
 * Normaliza tipo de pagamento para o enum suportado em contas_receber:
 * 'pix' | 'cartao' | 'dinheiro' | 'boleto' | 'transferencia'
 */
function normalizarTipoPagamentoReceber(
  forma?: string,
): 'pix' | 'cartao' | 'dinheiro' | 'boleto' | 'transferencia' {
  if (!forma) return 'pix'
  const f = forma.toLowerCase()
  if (f.includes('cart') || f.includes('credito') || f.includes('debito')) return 'cartao'
  if (f.includes('bole')) return 'boleto'
  if (f.includes('transf') || f.includes('ted') || f.includes('doc')) return 'transferencia'
  if (f.includes('dinh') || f.includes('especie')) return 'dinheiro'
  return 'pix'
}

/**
 * Executa a gravação efetiva dos registros válidos.
 * Utiliza o endpoint server-side em lote em chunks (ex: 50 a 100 registros por chamada)
 * com tentativa automática de repetição (retry com backoff exponencial), evitando estouro de rate limit (HTTP 429).
 * Se o endpoint customizado falhar por qualquer razão imprevista, realiza fallback gracioso item a item com retry individual.
 */
export async function executarGravacaoImportacao(
  tipo: TipoImportacao,
  linhas: LinhaImportacao[],
  clientesExistentes: Cliente[],
  fornecedoresExistentes: Fornecedor[],
  onProgresso?: (atual: number, total: number) => void,
): Promise<ResumoImportacaoFinal> {
  const resumo: ResumoImportacaoFinal = {
    tipo,
    totalLidas: linhas.length,
    totalImportadas: 0,
    totalAtualizadas: 0,
    totalIgnoradasErros: 0,
    totalIgnoradasDuplicadas: 0,
    itens: [],
  }

  // Mapas locais em memória para buscar ou associar clientes e fornecedores
  const mapClientesPorDoc = new Map<string, Cliente>()
  const mapClientesPorNome = new Map<string, Cliente>()
  for (const c of clientesExistentes) {
    const docPrincipal = c.cpf || c.cnpj || c.cpf_cnpj
    if (docPrincipal) {
      const doc = limparDocumento(docPrincipal)
      if (doc) mapClientesPorDoc.set(doc, c)
    }
    if (c.cpf) {
      const docCpf = limparDocumento(c.cpf)
      if (docCpf) mapClientesPorDoc.set(docCpf, c)
    }
    if (c.cnpj) {
      const docCnpj = limparDocumento(c.cnpj)
      if (docCnpj) mapClientesPorDoc.set(docCnpj, c)
    }
    mapClientesPorNome.set(c.nome.trim().toLowerCase(), c)
  }

  const mapFornecedoresPorDoc = new Map<string, Fornecedor>()
  const mapFornecedoresPorNome = new Map<string, Fornecedor>()
  for (const f of fornecedoresExistentes) {
    if (f.cpf_cnpj) {
      const doc = limparDocumento(f.cpf_cnpj)
      if (doc) mapFornecedoresPorDoc.set(doc, f)
    }
    mapFornecedoresPorNome.set(f.nome.trim().toLowerCase(), f)
  }

  // 1. Separar linhas com erro de validação prévia
  const itensParaProcessarNoServidor: ItemBatchPayload[] = []

  for (const linha of linhas) {
    if (!linha.valida) {
      resumo.totalIgnoradasErros++
      resumo.itens.push({
        numeroLinha: linha.numeroLinha,
        descricao:
          String(
            (linha.dadosMapeados as Record<string, unknown>)?.nome ||
              (linha.dadosMapeados as Record<string, unknown>)?.descricao ||
              'Registro',
          ) || `Linha ${linha.numeroLinha}`,
        status: 'ignorado_erro',
        detalhe: linha.problemas.map((p) => `${p.coluna}: ${p.motivo}`).join('; '),
      })
      continue
    }

    // Preparar payload conforme o tipo
    if (tipo === 'clientes' || tipo === 'fornecedores') {
      const dados = linha.dadosMapeados as unknown as ClienteFornecedorMapeado
      if (linha.ehDuplicado && linha.registroExistenteId) {
        if (linha.acaoDuplicidade === 'pular') {
          itensParaProcessarNoServidor.push({
            numeroLinha: linha.numeroLinha,
            operacao: 'pular',
            detalhe: `CPF/CNPJ já cadastrado (${linha.registroExistenteNome || dados.cpf_cnpj}). Usuário optou por pular.`,
            dados: {
              nome: dados.nome,
              tipo: dados.tipo,
              cpf_cnpj: dados.cpf_cnpj,
            },
          })
        } else {
          itensParaProcessarNoServidor.push({
            numeroLinha: linha.numeroLinha,
            operacao: 'atualizar',
            id: linha.registroExistenteId,
            dados: {
              nome: dados.nome,
              tipo: dados.tipo,
              cpf_cnpj: dados.cpf_cnpj,
              email: dados.email,
              telefone: dados.telefone,
              whatsapp: dados.whatsapp,
              endereco: dados.endereco,
              cidade: dados.cidade,
              estado: dados.estado,
              cep: dados.cep,
            },
          })
        }
      } else {
        itensParaProcessarNoServidor.push({
          numeroLinha: linha.numeroLinha,
          operacao: 'criar',
          dados: {
            nome: dados.nome,
            tipo: dados.tipo,
            cpf_cnpj: dados.cpf_cnpj,
            email: dados.email,
            telefone: dados.telefone,
            whatsapp: dados.whatsapp,
            endereco: dados.endereco,
            cidade: dados.cidade,
            estado: dados.estado,
            cep: dados.cep,
          },
        })
      }
    } else if (tipo === 'contas_pagar' || tipo === 'contas_pagas') {
      const dados = linha.dadosMapeados as unknown as ContaFinanceiraMapeada
      let fornecedorId: string | undefined = undefined
      if (dados.nomePessoa) {
        const achado = mapFornecedoresPorNome.get(dados.nomePessoa.trim().toLowerCase())
        if (achado) fornecedorId = achado.id
      }
      itensParaProcessarNoServidor.push({
        numeroLinha: linha.numeroLinha,
        operacao: 'criar',
        dados: {
          nomePessoa: dados.nomePessoa,
          fornecedorId,
          descricao: dados.descricao,
          categoria: dados.categoria,
          valor: dados.valor,
          dataVencimentoIso: dados.dataVencimentoIso,
          dataPagamentoRecebimentoIso: dados.dataPagamentoRecebimentoIso,
          formaPagamentoRecebimento: dados.formaPagamentoRecebimento,
          centroCusto: dados.centroCusto,
          observacoes: dados.observacoes,
        },
      })
    } else if (tipo === 'contas_receber' || tipo === 'contas_recebidas') {
      const dados = linha.dadosMapeados as unknown as ContaFinanceiraMapeada
      let clienteId: string | undefined = undefined
      if (dados.nomePessoa) {
        const achado = mapClientesPorNome.get(dados.nomePessoa.trim().toLowerCase())
        if (achado) clienteId = achado.id
      }
      itensParaProcessarNoServidor.push({
        numeroLinha: linha.numeroLinha,
        operacao: 'criar',
        dados: {
          nomePessoa: dados.nomePessoa,
          clienteId,
          descricao: dados.descricao,
          categoria: dados.categoria,
          valor: dados.valor,
          dataVencimentoIso: dados.dataVencimentoIso,
          dataPagamentoRecebimentoIso: dados.dataPagamentoRecebimentoIso,
          formaPagamentoRecebimento: dados.formaPagamentoRecebimento,
          centroCusto: dados.centroCusto,
          observacoes: dados.observacoes,
        },
      })
    }
  }

  // 2. Processar em blocos (chunks) server-side com retry automático
  // Tamanho do chunk: 60 itens por requisição HTTP para processamento rápido e seguro
  const TAMANHO_CHUNK = 60
  let processadasAteAgora = linhas.length - itensParaProcessarNoServidor.length

  for (let i = 0; i < itensParaProcessarNoServidor.length; i += TAMANHO_CHUNK) {
    const chunk = itensParaProcessarNoServidor.slice(i, i + TAMANHO_CHUNK)

    try {
      // Gravação em lote no servidor em operação única
      const resposta = await enviarChunkServerSide(tipo, chunk)

      if (resposta && Array.isArray(resposta.resultados)) {
        for (const resItem of resposta.resultados) {
          if (resItem.status === 'importado') {
            resumo.totalImportadas++
          } else if (resItem.status === 'atualizado') {
            resumo.totalAtualizadas++
          } else if (resItem.status === 'ignorado_duplicado') {
            resumo.totalIgnoradasDuplicadas++
          } else {
            resumo.totalIgnoradasErros++
          }

          resumo.itens.push({
            numeroLinha: resItem.numeroLinha,
            descricao: resItem.descricao,
            status: resItem.status,
            detalhe: resItem.detalhe,
          })
        }
      } else {
        throw new Error(resposta?.error || 'Resposta inválida do servidor de importação.')
      }
    } catch (errChunk) {
      console.warn(
        `[IMPORTACAO_CHUNK_FALLBACK] Erro no chunk ${Math.floor(i / TAMANHO_CHUNK) + 1}. Executando gravação individual com retry...`,
        errChunk,
      )

      // Fallback gracioso com retry e backoff por item para garantir que nenhuma linha se perca
      for (const item of chunk) {
        try {
          await executarComRetry(
            async () => {
              const respostaSingle = await pb.send<RespostaBatchHook>(
                '/backend/v1/importacao/batch',
                {
                  method: 'POST',
                  body: {
                    tipo,
                    itens: [item],
                  },
                },
              )
              if (respostaSingle && respostaSingle.resultados && respostaSingle.resultados[0]) {
                const resSingle = respostaSingle.resultados[0]
                if (resSingle.status === 'importado') resumo.totalImportadas++
                else if (resSingle.status === 'atualizado') resumo.totalAtualizadas++
                else if (resSingle.status === 'ignorado_duplicado')
                  resumo.totalIgnoradasDuplicadas++
                else resumo.totalIgnoradasErros++

                resumo.itens.push(resSingle)
              } else {
                throw new Error('Falha ao gravar item individual.')
              }
            },
            3,
            500,
          )
        } catch (errItem: unknown) {
          const errItemObj = errItem as { message?: string }
          resumo.totalIgnoradasErros++
          resumo.itens.push({
            numeroLinha: item.numeroLinha,
            descricao: String(
              item.dados?.nome || item.dados?.descricao || `Linha ${item.numeroLinha}`,
            ),
            status: 'ignorado_erro',
            detalhe: `Erro ao gravar no PocketBase: ${errItemObj?.message || 'Falha de comunicação.'}`,
          })
        }
        // Micro-pausa de 30ms para evitar qualquer pico
        await sleep(30)
      }
    }

    processadasAteAgora += chunk.length
    if (onProgresso) {
      onProgresso(Math.min(processadasAteAgora, linhas.length), linhas.length)
    }

    // Pequena pausa amigável de 50ms entre chunks
    if (i + TAMANHO_CHUNK < itensParaProcessarNoServidor.length) {
      await sleep(50)
    }
  }

  // Ordena os itens do resumo pelo número da linha original
  resumo.itens.sort((a, b) => a.numeroLinha - b.numeroLinha)

  return resumo
}
