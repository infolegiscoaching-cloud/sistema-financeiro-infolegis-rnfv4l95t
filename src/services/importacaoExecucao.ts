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
 * Executa a gravação efetiva dos registros válidos nas coleções do PocketBase.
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

  let index = 0
  for (const linha of linhas) {
    index++
    if (onProgresso) onProgresso(index, linhas.length)

    // Se linha tiver erro de validação, ignorar e registrar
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

    try {
      // 1. IMPORTAÇÃO DE CLIENTES
      if (tipo === 'clientes') {
        const dados = linha.dadosMapeados as unknown as ClienteFornecedorMapeado

        if (linha.ehDuplicado && linha.registroExistenteId) {
          if (linha.acaoDuplicidade === 'pular') {
            resumo.totalIgnoradasDuplicadas++
            resumo.itens.push({
              numeroLinha: linha.numeroLinha,
              descricao: dados.nome,
              status: 'ignorado_duplicado',
              detalhe: `CPF/CNPJ já cadastrado (${linha.registroExistenteNome || dados.cpf_cnpj}). Usuário optou por pular.`,
            })
            continue
          }

          // Ação: Atualizar
          const ehPj = dados.tipo === 'pj'
          await clientesService.atualizar(linha.registroExistenteId, {
            nome: dados.nome,
            tipo: dados.tipo,
            cpf: ehPj ? '' : dados.cpf_cnpj,
            cnpj: ehPj ? dados.cpf_cnpj : '',
            cpf_cnpj: dados.cpf_cnpj,
            email: dados.email,
            telefone: dados.telefone,
            whatsapp: dados.whatsapp,
            endereco: dados.endereco,
            cidade: dados.cidade,
            estado: dados.estado,
            cep: dados.cep,
          })
          resumo.totalAtualizadas++
          resumo.itens.push({
            numeroLinha: linha.numeroLinha,
            descricao: dados.nome,
            status: 'atualizado',
            detalhe: `Registro existente atualizado com sucesso.`,
          })
          continue
        }

        // Criar novo cliente
        const ehPj = dados.tipo === 'pj'
        const novo = await clientesService.criar({
          nome: dados.nome,
          tipo: dados.tipo,
          cpf: ehPj ? '' : dados.cpf_cnpj,
          cnpj: ehPj ? dados.cpf_cnpj : '',
          cpf_cnpj: dados.cpf_cnpj,
          email: dados.email,
          telefone: dados.telefone,
          whatsapp: dados.whatsapp,
          endereco: dados.endereco,
          cidade: dados.cidade,
          estado: dados.estado,
          cep: dados.cep,
        })
        if (novo.cpf_cnpj) mapClientesPorDoc.set(limparDocumento(novo.cpf_cnpj), novo)
        if (novo.cpf) mapClientesPorDoc.set(limparDocumento(novo.cpf), novo)
        if (novo.cnpj) mapClientesPorDoc.set(limparDocumento(novo.cnpj), novo)
        mapClientesPorNome.set(novo.nome.trim().toLowerCase(), novo)

        resumo.totalImportadas++
        resumo.itens.push({
          numeroLinha: linha.numeroLinha,
          descricao: dados.nome,
          status: 'importado',
          detalhe: `Novo cliente cadastrado com sucesso.`,
        })
      }

      // 2. IMPORTAÇÃO DE FORNECEDORES
      else if (tipo === 'fornecedores') {
        const dados = linha.dadosMapeados as unknown as ClienteFornecedorMapeado

        if (linha.ehDuplicado && linha.registroExistenteId) {
          if (linha.acaoDuplicidade === 'pular') {
            resumo.totalIgnoradasDuplicadas++
            resumo.itens.push({
              numeroLinha: linha.numeroLinha,
              descricao: dados.nome,
              status: 'ignorado_duplicado',
              detalhe: `CPF/CNPJ já cadastrado (${linha.registroExistenteNome || dados.cpf_cnpj}). Usuário optou por pular.`,
            })
            continue
          }

          // Ação: Atualizar
          await fornecedoresService.atualizar(linha.registroExistenteId, {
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
          })
          resumo.totalAtualizadas++
          resumo.itens.push({
            numeroLinha: linha.numeroLinha,
            descricao: dados.nome,
            status: 'atualizado',
            detalhe: `Registro de fornecedor atualizado com sucesso.`,
          })
          continue
        }

        // Criar novo fornecedor
        const novo = await fornecedoresService.criar({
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
        })
        if (novo.cpf_cnpj) mapFornecedoresPorDoc.set(limparDocumento(novo.cpf_cnpj), novo)
        mapFornecedoresPorNome.set(novo.nome.trim().toLowerCase(), novo)

        resumo.totalImportadas++
        resumo.itens.push({
          numeroLinha: linha.numeroLinha,
          descricao: dados.nome,
          status: 'importado',
          detalhe: `Novo fornecedor cadastrado com sucesso.`,
        })
      }

      // 3. CONTAS A PAGAR OU CONTAS PAGAS
      else if (tipo === 'contas_pagar' || tipo === 'contas_pagas') {
        const dados = linha.dadosMapeados as unknown as ContaFinanceiraMapeada

        // Vincular ou criar fornecedor se nome informado
        let fornecedorId: string | undefined = undefined
        if (dados.nomePessoa) {
          const nomeNorm = dados.nomePessoa.trim().toLowerCase()
          let achado = mapFornecedoresPorNome.get(nomeNorm)
          if (!achado) {
            // Criar automaticamente o fornecedor
            try {
              achado = await fornecedoresService.criar({
                nome: dados.nomePessoa.trim(),
                tipo: 'pj',
                observacao: 'Criado automaticamente na importação de contas a pagar.',
              })
              mapFornecedoresPorNome.set(nomeNorm, achado)
            } catch {
              // não bloqueia a criação da conta
            }
          }
          if (achado) fornecedorId = achado.id
        }

        const ehPaga = tipo === 'contas_pagas'
        const payload = {
          descricao: dados.descricao,
          setor: dados.categoria,
          valor: dados.valor,
          data_vencimento: `${dados.dataVencimentoIso} 12:00:00.000Z`,
          status: ehPaga ? 'pago' : 'pendente',
          fornecedor: fornecedorId,
          tipo_saida: ehPaga ? 'pagamento' : undefined,
          data_pagamento: ehPaga
            ? `${dados.dataPagamentoRecebimentoIso || dados.dataVencimentoIso} 12:00:00.000Z`
            : undefined,
          centro_custo: dados.centroCusto || undefined,
          forma_pagamento: ehPaga ? dados.formaPagamentoRecebimento || 'PIX' : undefined,
          observacao: dados.observacoes || undefined,
        }

        await contasPagarService.criar(payload)
        resumo.totalImportadas++
        resumo.itens.push({
          numeroLinha: linha.numeroLinha,
          descricao: dados.descricao,
          status: 'importado',
          detalhe: ehPaga
            ? `Conta paga registrada com sucesso (${dados.formaPagamentoRecebimento || 'PIX'}).`
            : `Conta a pagar pendente cadastrada.`,
        })
      }

      // 4. CONTAS A RECEBER OU CONTAS RECEBIDAS
      else if (tipo === 'contas_receber' || tipo === 'contas_recebidas') {
        const dados = linha.dadosMapeados as unknown as ContaFinanceiraMapeada

        // Vincular ou criar cliente se nome informado
        let clienteId: string | undefined = undefined
        if (dados.nomePessoa) {
          const nomeNorm = dados.nomePessoa.trim().toLowerCase()
          let achado = mapClientesPorNome.get(nomeNorm)
          if (!achado) {
            try {
              achado = await clientesService.criar({
                nome: dados.nomePessoa.trim(),
                tipo: 'pf',
                observacao: 'Criado automaticamente na importação de contas a receber.',
              })
              mapClientesPorNome.set(nomeNorm, achado)
            } catch {
              // não bloqueia
            }
          }
          if (achado) clienteId = achado.id
        }

        const ehRecebida = tipo === 'contas_recebidas'
        const tipoPag = normalizarTipoPagamentoReceber(dados.formaPagamentoRecebimento)

        const payload = {
          descricao: dados.descricao,
          setor: dados.categoria,
          origem: dados.centroCusto || 'Receitas Operacionais',
          valor: dados.valor,
          data_vencimento: `${dados.dataVencimentoIso} 12:00:00.000Z`,
          cliente: clienteId,
          tipo_pagamento: tipoPag,
          status: ehRecebida ? 'recebido' : 'pendente',
          data_recebimento: ehRecebida
            ? `${dados.dataPagamentoRecebimentoIso || dados.dataVencimentoIso} 12:00:00.000Z`
            : undefined,
          centro_custo: dados.centroCusto || undefined,
          forma_pagamento: ehRecebida ? dados.formaPagamentoRecebimento || 'PIX' : undefined,
          observacao: dados.observacoes || undefined,
        }

        await contasReceberService.criar(payload)
        resumo.totalImportadas++
        resumo.itens.push({
          numeroLinha: linha.numeroLinha,
          descricao: dados.descricao,
          status: 'importado',
          detalhe: ehRecebida
            ? `Receita quitada registrada com sucesso (${tipoPag.toUpperCase()}).`
            : `Conta a receber pendente cadastrada.`,
        })
      }
    } catch (err: unknown) {
      const error = err as { message?: string }
      resumo.totalIgnoradasErros++
      resumo.itens.push({
        numeroLinha: linha.numeroLinha,
        descricao: `Linha ${linha.numeroLinha}`,
        status: 'ignorado_erro',
        detalhe: `Erro ao gravar no PocketBase: ${error?.message || 'Falha de comunicação.'}`,
      })
    }
  }

  return resumo
}
