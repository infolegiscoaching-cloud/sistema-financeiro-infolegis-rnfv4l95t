import pb from '@/lib/pocketbase/client'
import type {
  Aluno,
  TipoDocumentoOficial,
  RegistroGeracaoDocumentosLote,
  DetalheDocumentosAluno,
} from '@/types/financeiro'
import type { DadosEmitenteFormatados } from '@/contexts/ConfiguracoesContext'
import type { NomenclaturasConfigMap } from '@/lib/nomenclaturaBoletos'
import {
  gerarHtmlFichaCadastral,
  gerarHtmlContrato,
  gerarHtmlTermoBoletos,
  renderizarPaginasEmPdf,
} from '@/lib/documentosMatricula'

export interface ProgressoGeracaoLote {
  atual: number
  total: number
  alunoAtualNome: string
  documentoAtual: string
  percentual: number
}

export interface ResultadoItemLote {
  alunoId: string
  alunoNome: string
  documentosSolicitados: TipoDocumentoOficial[]
  documentosConcluidos: TipoDocumentoOficial[]
  status: 'sucesso' | 'erro' | 'parcial'
  erro?: string
}

export interface ResultadoLote {
  totalAlunos: number
  totalDocumentosGerados: number
  totalSucesso: number
  totalErros: number
  itens: ResultadoItemLote[]
  dataHora: string
}

export interface ExecutarGeracaoLoteParams {
  alunos: Aluno[]
  tiposDocumentos: TipoDocumentoOficial[] // ex: ['ficha_cadastral', 'contrato', 'termo_boletos']
  turmaId?: string
  turmaNome?: string
  emitente: DadosEmitenteFormatados
  nomenclaturasConfig?: NomenclaturasConfigMap
  usuarioNome?: string
  onProgresso?: (progresso: ProgressoGeracaoLote) => void
}

/**
 * Utilitário para determinar o estado de geração dos documentos de um aluno:
 * - Quais foram gerados
 * - Quais estão pendentes
 * - Data da última geração
 */
export function obterStatusDocumentosAluno(
  aluno: Aluno,
  tiposEsperados: TipoDocumentoOficial[] = ['ficha_cadastral', 'contrato', 'termo_boletos'],
): {
  gerados: TipoDocumentoOficial[]
  pendentes: TipoDocumentoOficial[]
  todosGerados: boolean
  temPendente: boolean
  dataUltimaGeracao?: string
} {
  const detalhes = aluno.doc_detalhes_gerados

  // Se já temos detalhe estruturado
  if (detalhes) {
    const gerados: TipoDocumentoOficial[] = []
    const pendentes: TipoDocumentoOficial[] = []

    for (const tipo of tiposEsperados) {
      // Se não for boleto e o tipo for termo_boletos, não consideramos pendente
      if (tipo === 'termo_boletos' && aluno.meio_pagamento !== 'boleto') {
        continue
      }

      if (detalhes[tipo]?.gerado) {
        gerados.push(tipo)
      } else {
        pendentes.push(tipo)
      }
    }

    const dataUltimaGeracao =
      detalhes.ultima_geracao ||
      detalhes.ficha_cadastral?.data ||
      detalhes.contrato?.data ||
      detalhes.termo_boletos?.data ||
      aluno.data_documentos_gerados

    return {
      gerados,
      pendentes,
      todosGerados: pendentes.length === 0,
      temPendente: pendentes.length > 0,
      dataUltimaGeracao,
    }
  }

  // Compatibilidade com matrículas legadas que possuem apenas documentos_gerados = true
  if (aluno.documentos_gerados) {
    const gerados: TipoDocumentoOficial[] = ['ficha_cadastral', 'contrato']
    if (aluno.meio_pagamento === 'boleto') {
      gerados.push('termo_boletos')
    }

    const pendentes = tiposEsperados.filter((t) => {
      if (t === 'termo_boletos' && aluno.meio_pagamento !== 'boleto') return false
      return !gerados.includes(t)
    })

    return {
      gerados,
      pendentes,
      todosGerados: pendentes.length === 0,
      temPendente: pendentes.length > 0,
      dataUltimaGeracao: aluno.data_documentos_gerados,
    }
  }

  // Nenhuma geração ainda
  const pendentes = tiposEsperados.filter((t) => {
    if (t === 'termo_boletos' && aluno.meio_pagamento !== 'boleto') return false
    return true
  })

  return {
    gerados: [],
    pendentes,
    todosGerados: false,
    temPendente: pendentes.length > 0,
    dataUltimaGeracao: undefined,
  }
}

/**
 * Sanitiza o nome do arquivo para downloads em lote
 */
function sanitizarNome(texto: string): string {
  return (
    texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .trim() || 'Documento'
  )
}

/**
 * Renderiza um HTML em um container temporário e salva em PDF
 */
async function exportarHtmlParaPdf(htmlConteudo: string, nomeArquivo: string): Promise<void> {
  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '0'
  container.style.width = '210mm'
  container.style.backgroundColor = '#ffffff'
  container.style.zIndex = '-9999'
  container.style.fontFamily =
    'Arial, Helvetica, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  container.style.color = '#000000'

  container.innerHTML = htmlConteudo
  document.body.appendChild(container)

  try {
    const paginas = Array.from(container.querySelectorAll<HTMLElement>('.doc-page'))
    if (paginas.length === 0) {
      await renderizarPaginasEmPdf([container], nomeArquivo)
    } else {
      await renderizarPaginasEmPdf(paginas, nomeArquivo)
    }
  } finally {
    if (document.body.contains(container)) {
      document.body.removeChild(container)
    }
  }
}

/**
 * Serviço de geração de documentos em lote por turma
 */
export const documentosLoteService = {
  /**
   * Executa a geração em lote dos documentos selecionados para a lista de alunos
   */
  async gerarEmLote(params: ExecutarGeracaoLoteParams): Promise<ResultadoLote> {
    const {
      alunos,
      tiposDocumentos,
      turmaId,
      turmaNome,
      emitente,
      nomenclaturasConfig,
      usuarioNome = 'Sistema',
      onProgresso,
    } = params

    const agoraIso = new Date().toISOString()
    const resultadosItens: ResultadoItemLote[] = []
    let totalDocumentosGerados = 0

    // Calcula total de operações esperadas para barra de progresso
    let totalOperacoes = 0
    alunos.forEach((a) => {
      tiposDocumentos.forEach((t) => {
        if (t === 'termo_boletos' && a.meio_pagamento !== 'boleto') return
        totalOperacoes++
      })
    })

    let operacaoAtual = 0

    for (let i = 0; i < alunos.length; i++) {
      const aluno = alunos[i]
      const docsSolicitadosParaAluno = tiposDocumentos.filter((t) => {
        if (t === 'termo_boletos' && aluno.meio_pagamento !== 'boleto') return false
        return true
      })

      const docsConcluidos: TipoDocumentoOficial[] = []
      let erroAluno: string | undefined

      const nomeAlunoSanitizado = sanitizarNome(aluno.nome)

      for (const tipo of docsSolicitadosParaAluno) {
        operacaoAtual++
        const rotuloTipo =
          tipo === 'ficha_cadastral'
            ? 'Ficha Cadastral'
            : tipo === 'contrato'
              ? 'Contrato de Prestação'
              : 'Termo de Boletos'

        if (onProgresso) {
          onProgresso({
            atual: operacaoAtual,
            total: Math.max(1, totalOperacoes),
            alunoAtualNome: aluno.nome,
            documentoAtual: rotuloTipo,
            percentual: Math.min(
              100,
              Math.round((operacaoAtual / Math.max(1, totalOperacoes)) * 100),
            ),
          })
        }

        try {
          if (tipo === 'ficha_cadastral') {
            const html = await gerarHtmlFichaCadastral({ aluno, emitente })
            await exportarHtmlParaPdf(html, `FichaCadastral_${nomeAlunoSanitizado}.pdf`)
            docsConcluidos.push(tipo)
            totalDocumentosGerados++
          } else if (tipo === 'contrato') {
            const html = await gerarHtmlContrato({ aluno, emitente })
            await exportarHtmlParaPdf(html, `Contrato_${nomeAlunoSanitizado}.pdf`)
            docsConcluidos.push(tipo)
            totalDocumentosGerados++
          } else if (tipo === 'termo_boletos') {
            const html = await gerarHtmlTermoBoletos({
              aluno,
              emitente,
              nomenclaturasConfig,
            })
            await exportarHtmlParaPdf(html, `TermoBoletos_${nomeAlunoSanitizado}.pdf`)
            docsConcluidos.push(tipo)
            totalDocumentosGerados++
          }

          // Breve respiro para o DOM/navegador liberar memória e gerenciar downloads
          await new Promise((r) => setTimeout(r, 250))
        } catch (err: unknown) {
          console.error(`Erro ao gerar ${tipo} para aluno ${aluno.nome}:`, err)
          erroAluno = err instanceof Error ? err.message : String(err)
        }
      }

      // Atualiza o registro do aluno no banco de dados com o detalhe de documentos gerados
      const statusAluno: 'sucesso' | 'erro' | 'parcial' =
        docsConcluidos.length === docsSolicitadosParaAluno.length &&
        docsSolicitadosParaAluno.length > 0
          ? 'sucesso'
          : docsConcluidos.length > 0
            ? 'parcial'
            : 'erro'

      resultadosItens.push({
        alunoId: aluno.id,
        alunoNome: aluno.nome,
        documentosSolicitados: docsSolicitadosParaAluno,
        documentosConcluidos: docsConcluidos,
        status: statusAluno,
        erro: erroAluno,
      })

      // Se gerou pelo menos um documento, atualiza o aluno
      if (docsConcluidos.length > 0) {
        try {
          const detalheAnterior: DetalheDocumentosAluno = aluno.doc_detalhes_gerados || {}
          const novoDetalhe: DetalheDocumentosAluno = {
            ...detalheAnterior,
            ultima_geracao: agoraIso,
          }

          if (docsConcluidos.includes('ficha_cadastral')) {
            novoDetalhe.ficha_cadastral = { gerado: true, data: agoraIso }
          }
          if (docsConcluidos.includes('contrato')) {
            novoDetalhe.contrato = { gerado: true, data: agoraIso }
          }
          if (docsConcluidos.includes('termo_boletos')) {
            novoDetalhe.termo_boletos = { gerado: true, data: agoraIso }
          }

          const docListaDesc = [
            novoDetalhe.ficha_cadastral?.gerado ? 'Ficha Cadastral' : null,
            novoDetalhe.termo_boletos?.gerado ? 'Termo de Boletos Bancários' : null,
            novoDetalhe.contrato?.gerado ? 'Contrato de Prestação de Serviços' : null,
          ]
            .filter(Boolean)
            .join(', ')

          await pb.collection('alunos').update(aluno.id, {
            documentos_gerados: true,
            data_documentos_gerados: agoraIso,
            documentos_lista: docListaDesc || aluno.documentos_lista,
            doc_detalhes_gerados: novoDetalhe,
          })
        } catch (updateErr) {
          console.error(`Erro ao salvar status de documentos do aluno ${aluno.id}:`, updateErr)
        }
      }
    }

    const totalSucesso = resultadosItens.filter((it) => it.status === 'sucesso').length
    const totalErros = resultadosItens.filter((it) => it.status === 'erro').length
    const statusGeral: 'concluido' | 'concluido_com_erros' | 'erro' =
      totalErros === 0 ? 'concluido' : totalSucesso === 0 ? 'erro' : 'concluido_com_erros'

    // Salva o registro de auditoria da geração em lote na coleção geracoes_documentos_lote
    try {
      await pb.collection('geracoes_documentos_lote').create({
        turma_id: turmaId || undefined,
        turma_nome: turmaNome || undefined,
        turma: turmaId || undefined,
        total_alunos: alunos.length,
        total_documentos: totalDocumentosGerados,
        total_sucesso: totalSucesso,
        total_erros: totalErros,
        tipos_documentos: tiposDocumentos,
        detalhes: resultadosItens.map((it) => ({
          aluno_id: it.alunoId,
          aluno_nome: it.alunoNome,
          documentos_gerados: it.documentosConcluidos,
          status: it.status,
          erro: it.erro,
        })),
        usuario: usuarioNome,
        status: statusGeral,
      })
    } catch (saveErr) {
      console.warn('Aviso: Falha ao salvar histórico na coleção geracoes_documentos_lote:', saveErr)
    }

    return {
      totalAlunos: alunos.length,
      totalDocumentosGerados,
      totalSucesso,
      totalErros,
      itens: resultadosItens,
      dataHora: agoraIso,
    }
  },

  /**
   * Lista o histórico de gerações em lote
   */
  async listarHistorico(turmaId?: string): Promise<RegistroGeracaoDocumentosLote[]> {
    try {
      const filter = turmaId ? `turma_id = "${turmaId}" || turma = "${turmaId}"` : undefined
      const records = await pb
        .collection('geracoes_documentos_lote')
        .getList<RegistroGeracaoDocumentosLote>(1, 50, {
          filter,
          sort: '-created',
        })
      return records.items
    } catch (err) {
      console.warn('Aviso ao consultar histórico de gerações:', err)
      return []
    }
  },
}
