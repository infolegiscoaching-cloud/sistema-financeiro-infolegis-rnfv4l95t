import pb from '@/lib/pocketbase/client'
import type { Cliente, Fornecedor, Aluno } from '@/types/financeiro'

export type OrigemSugestaoCadastro = 'cliente' | 'fornecedor' | 'aluno'

export interface SugestaoCadastroPessoa {
  id: string
  origem: OrigemSugestaoCadastro
  nome: string
  nomeExibicao: string
  documento?: string // CPF ou CNPJ formatado ou limpo
  tipoPessoa?: 'pf' | 'pj'
  enderecoFormatado?: string // rua, número, bairro, cidade/UF, CEP
  cidadeUf?: string
  telefone?: string
  email?: string
}

/**
 * Monta um endereço formatado amigável a partir de partes avulsas
 */
export function formatarEnderecoCadastro(partes: {
  endereco?: string
  cidade?: string
  estado?: string
  cep?: string
}): string {
  const segmentos: string[] = []
  const end = (partes.endereco || '').trim()
  const cid = (partes.cidade || '').trim()
  const est = (partes.estado || '').trim()
  const cep = (partes.cep || '').trim()

  if (end) {
    segmentos.push(end)
  }

  let cidadeEstado = ''
  if (cid && est) {
    cidadeEstado = `${cid}/${est}`
  } else if (cid) {
    cidadeEstado = cid
  } else if (est) {
    cidadeEstado = est
  }

  // Verifica se a cidade/estado já não está inclusa no endereço
  if (cidadeEstado) {
    const cidLower = cidadeEstado.toLowerCase()
    if (!end.toLowerCase().includes(cidLower)) {
      segmentos.push(cidadeEstado)
    }
  }

  if (cep) {
    const cepLimpo = cep.replace(/\D/g, '')
    const cepFmt = cepLimpo.length === 8 ? `${cepLimpo.slice(0, 5)}-${cepLimpo.slice(5)}` : cep
    if (!end.includes(cepFmt) && !end.includes(cep)) {
      segmentos.push(`CEP ${cepFmt}`)
    }
  }

  return segmentos.join(' — ')
}

/**
 * Escapa strings para uso seguro em queries de filtro do PocketBase
 */
function escapePbFilterValue(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

/**
 * Busca cadastros de clientes, fornecedores e alunos por nome (parcial, case-insensitive)
 */
export async function buscarCadastrosPorNome(
  termo: string,
  limitePorColecao = 6,
): Promise<SugestaoCadastroPessoa[]> {
  const limpo = termo.trim()
  if (!limpo || limpo.length < 2) return []

  const termoEscapado = escapePbFilterValue(limpo)
  const filtroNome = `nome ~ '${termoEscapado}'`

  try {
    const [clientesRes, fornecedoresRes, alunosRes] = await Promise.allSettled([
      pb.collection('clientes').getList<Cliente>(1, limitePorColecao, {
        filter: filtroNome,
        sort: 'nome',
      }),
      pb.collection('fornecedores').getList<Fornecedor>(1, limitePorColecao, {
        filter: filtroNome,
        sort: 'nome',
      }),
      pb.collection('alunos').getList<Aluno>(1, limitePorColecao, {
        filter: filtroNome,
        sort: 'nome',
      }),
    ])

    const sugestoes: SugestaoCadastroPessoa[] = []

    // 1. Clientes
    if (clientesRes.status === 'fulfilled') {
      for (const c of clientesRes.value.items) {
        const doc = c.cpf_cnpj || c.cnpj || c.cpf || undefined
        const endFmt = formatarEnderecoCadastro({
          endereco: c.endereco,
          cidade: c.cidade,
          estado: c.estado,
          cep: c.cep,
        })
        const cidUf =
          c.cidade && c.estado ? `${c.cidade}/${c.estado}` : c.cidade || c.estado || undefined

        sugestoes.push({
          id: `cliente-${c.id}`,
          origem: 'cliente',
          nome: c.nome,
          nomeExibicao: c.nome_fantasia ? `${c.nome} (${c.nome_fantasia})` : c.nome,
          documento: doc,
          tipoPessoa: c.tipo === 'pj' ? 'pj' : 'pf',
          enderecoFormatado: endFmt || undefined,
          cidadeUf: cidUf,
          telefone: c.telefone || c.whatsapp || undefined,
          email: c.email || undefined,
        })
      }
    }

    // 2. Fornecedores
    if (fornecedoresRes.status === 'fulfilled') {
      for (const f of fornecedoresRes.value.items) {
        const endFmt = formatarEnderecoCadastro({
          endereco: f.endereco,
          cidade: f.cidade,
          estado: f.estado,
          cep: f.cep,
        })
        const cidUf =
          f.cidade && f.estado ? `${f.cidade}/${f.estado}` : f.cidade || f.estado || undefined

        sugestoes.push({
          id: `fornecedor-${f.id}`,
          origem: 'fornecedor',
          nome: f.nome,
          nomeExibicao: f.nome,
          documento: f.cpf_cnpj || undefined,
          tipoPessoa: f.tipo === 'pj' ? 'pj' : 'pf',
          enderecoFormatado: endFmt || undefined,
          cidadeUf: cidUf,
          telefone: f.telefone || f.whatsapp || undefined,
          email: f.email || undefined,
        })
      }
    }

    // 3. Alunos
    if (alunosRes.status === 'fulfilled') {
      for (const a of alunosRes.value.items) {
        const endFmt = formatarEnderecoCadastro({
          endereco: a.endereco,
        })

        sugestoes.push({
          id: `aluno-${a.id}`,
          origem: 'aluno',
          nome: a.nome,
          nomeExibicao: a.nome,
          documento: a.cpf || undefined,
          tipoPessoa: 'pf',
          enderecoFormatado: endFmt || undefined,
          telefone: a.telefone || undefined,
          email: a.email || undefined,
        })
      }
    }

    // Remove duplicados de nome se houver coincidência e prioriza por proximidade com o termo digitado
    const vistos = new Set<string>()
    const resultado: SugestaoCadastroPessoa[] = []

    for (const sug of sugestoes) {
      const chave = `${sug.nome.toLowerCase()}_${sug.documento || ''}`
      if (!vistos.has(chave)) {
        vistos.add(chave)
        resultado.push(sug)
      }
    }

    return resultado
  } catch (err) {
    console.error('Erro ao buscar cadastros para recibo:', err)
    return []
  }
}
