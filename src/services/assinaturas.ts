import pb from '@/lib/pocketbase/client'
import type {
  AssinaturaDocumento,
  TipoDocumentoAssinatura,
  StatusAssinaturaDocumento,
} from '@/types/financeiro'
import { formatarMensagemErroPt } from '@/lib/pocketbase/errors'

export interface CriarAssinaturaInput {
  matricula_id?: string
  tipo_documento: TipoDocumentoAssinatura
  titulo_documento: string
  contratante_nome: string
  contratante_cpf?: string
  contratante_telefone?: string
  contratante_email?: string
  html_documento: string
  pacote_token?: string
  pacote_ordem?: number
}

export interface AssinarDocumentoInput {
  token: string
  assinatura_nome: string
  assinatura_imagem: string
  assinatura_modo?: 'desenhar' | string
}

export interface RecusarDocumentoInput {
  token: string
  motivo: string
}

export interface InfoDocumentoPublico {
  id: string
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
  assinatura_modo?: string
  assinado_em?: string
  recusado_motivo?: string
  recusado_em?: string
  enviado_em?: string
  created: string
  updated: string
  // Dados extras quando consultado como pacote
  is_pacote?: boolean
  total_documentos?: number
  todos_assinados?: boolean
  algum_recusado?: boolean
  documentos?: InfoDocumentoPublico[]
}

export function gerarTokenSeguro(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let token = ''
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const array = new Uint8Array(36)
    crypto.getRandomValues(array)
    for (let i = 0; i < array.length; i++) {
      token += chars[array[i] % chars.length]
    }
  } else {
    for (let i = 0; i < 36; i++) {
      token += chars.charAt(Math.floor(Math.random() * chars.length))
    }
  }
  return token
}

export function limparTelefoneWhatsApp(telefone?: string): string {
  if (!telefone) return ''
  const apenasNumeros = telefone.replace(/\D/g, '')
  if (!apenasNumeros) return ''
  // Se começar sem DDI 55 mas tiver DDD de 2 dígitos + número (10 ou 11 dígitos), adiciona 55
  if (apenasNumeros.length === 10 || apenasNumeros.length === 11) {
    return `55${apenasNumeros}`
  }
  return apenasNumeros
}

export interface ItemDocAssinaturaPacote {
  tipo: TipoDocumentoAssinatura
  titulo: string
  linkLeitura?: string
  linkAprovacaoRapida?: string
}

export function gerarTextoMensagemWhatsApp(params: {
  contratanteNome: string
  tituloDocumento: string
  linkLeitura: string
  linkAprovacaoRapida: string
  linkPacoteUnico?: string
  itensPacote?: ItemDocAssinaturaPacote[]
}): string {
  const {
    contratanteNome,
    tituloDocumento,
    linkLeitura,
    linkAprovacaoRapida,
    linkPacoteUnico,
    itensPacote,
  } = params
  const primeiroNome = (contratanteNome || 'Prezado(a)').trim().split(' ')[0]

  // Se for um pacote com múltiplos documentos: mensagem amigável com LINK ÚNICO
  if (linkPacoteUnico || (itensPacote && itensPacote.length > 1)) {
    const totalDocs = itensPacote ? itensPacote.length : 3
    const linkFinal = linkPacoteUnico || linkLeitura

    const nomesDosDocs =
      itensPacote && itensPacote.length > 0
        ? itensPacote.map((doc, idx) => `  ${idx + 1}. ${doc.titulo}`).join('\n')
        : '  1. Ficha Cadastral\n  2. Contrato de Prestação de Serviços'

    return `Olá, ${primeiroNome}! Aqui é da *Infolegis Cursos* 🎓

Seu pacote de matrícula com *${totalDocs} documentos oficiais* está pronto para leitura e assinatura digital:

${nomesDosDocs}

👉 *Acesse pelo link único abaixo para ler e assinar todos os documentos em sequência numa só tela:*
${linkFinal}

O procedimento é simples, rápido e 100% digital pelo celular ou computador. Qualquer dúvida estamos à disposição!`
  }

  return `Olá, ${primeiroNome}! Aqui é da *Infolegis Cursos* 🎓

Seu documento (*${tituloDocumento}*) está pronto para leitura e assinatura digital.

📄 *Acesse e leia o documento na íntegra:*
${linkLeitura}

⚡ *Aprovação rápida direta:*
${linkAprovacaoRapida}

O procedimento é simples, rápido e 100% digital. Qualquer dúvida estamos à disposição!`
}

export function gerarTextoEmail(params: {
  contratanteNome: string
  tituloDocumento: string
  linkLeitura: string
  linkAprovacaoRapida: string
  linkPacoteUnico?: string
  itensPacote?: ItemDocAssinaturaPacote[]
}): string {
  const {
    contratanteNome,
    tituloDocumento,
    linkLeitura,
    linkAprovacaoRapida,
    linkPacoteUnico,
    itensPacote,
  } = params

  if (linkPacoteUnico || (itensPacote && itensPacote.length > 1)) {
    const totalDocs = itensPacote ? itensPacote.length : 3
    const linkFinal = linkPacoteUnico || linkLeitura
    const nomesDosDocs =
      itensPacote && itensPacote.length > 0
        ? itensPacote.map((doc, idx) => `   ${idx + 1}. ${doc.titulo}`).join('\n')
        : '   1. Ficha Cadastral\n   2. Contrato de Prestação de Serviços'

    return `Prezado(a) ${contratanteNome},

Esperamos que este e-mail o(a) encontre bem!

Consta em nosso sistema a emissão dos ${totalDocs} documentos oficiais referentes à sua matrícula junto à Infolegis Cursos:

${nomesDosDocs}

Para sua comodidade e segurança, disponibilizamos um LINK ÚNICO onde você poderá ler e assinar os documentos em sequência em uma única tela:

🔗 Acesse para ler e assinar o pacote completo:
${linkFinal}

A assinatura é efetuada em poucos segundos pelo seu smartphone, tablet ou computador, com plena validade jurídica.

Atenciosamente,
Equipe Infolegis Cursos
Sidrolândia - MS`
  }

  return `Prezado(a) ${contratanteNome},

Esperamos que este e-mail o(a) encontre bem!

Consta em nosso sistema a emissão do documento: "${tituloDocumento}" referente à sua matrícula junto à Infolegis Cursos.

Para sua comodidade e segurança, o documento foi disponibilizado em ambiente digital para leitura e assinatura:

1. Visualizar e ler o documento completo:
${linkLeitura}

2. Aprovar e assinar diretamente (aprovação rápida):
${linkAprovacaoRapida}

A assinatura pode ser efetuada em poucos segundos pelo seu smartphone, tablet ou computador.

Atenciosamente,
Equipe Infolegis Cursos
Sidrolândia - MS`
}

export function gerarTextoConfirmacaoAssinado(params: {
  contratanteNome: string
  tituloDocumento: string
  linkDocumento: string
  isPacote?: boolean
}): string {
  const { contratanteNome, tituloDocumento, linkDocumento, isPacote } = params
  const primeiroNome = (contratanteNome || 'Prezado(a)').trim().split(' ')[0]

  if (isPacote) {
    return `Olá, ${primeiroNome}! Parabéns, todos os seus documentos de matrícula foram *assinados e aprovados com sucesso* no sistema da Infolegis! 📄✅

Você pode visualizar ou guardar suas vias assinadas pelo link único abaixo:
${linkDocumento}

Obrigado pela confiança e bons estudos! 🎓`
  }

  return `Olá, ${primeiroNome}! Parabéns, seu documento (*${tituloDocumento}*) foi *assinado e aprovado com sucesso* no sistema da Infolegis! 📄✅

Você pode visualizar ou guardar sua via assinada no link abaixo:
${linkDocumento}

Obrigado pela confiança e bons estudos! 🎓`
}

export interface ResultadoCriacaoPacote {
  pacote_token: string
  linkPacote: string
  documentos: AssinaturaDocumento[]
}

export const assinaturasService = {
  // Criação do registro de assinatura individual
  async criarParaEnvio(input: CriarAssinaturaInput): Promise<AssinaturaDocumento> {
    try {
      const token = gerarTokenSeguro()
      const nowIso = new Date().toISOString()

      const record = await pb.collection('assinaturas_documentos').create<AssinaturaDocumento>({
        matricula_id: input.matricula_id || null,
        tipo_documento: input.tipo_documento,
        titulo_documento: input.titulo_documento,
        token_unico: token,
        pacote_token: input.pacote_token || '',
        pacote_ordem: input.pacote_ordem ?? 0,
        status: 'enviado',
        contratante_nome: input.contratante_nome,
        contratante_cpf: input.contratante_cpf || '',
        contratante_telefone: input.contratante_telefone || '',
        contratante_email: input.contratante_email || '',
        html_documento: input.html_documento,
        enviado_em: nowIso,
      })

      return record
    } catch (err) {
      console.error('Erro ao criar registro de assinatura:', err)
      throw new Error(formatarMensagemErroPt(err, 'gerar o link de assinatura digital'))
    }
  },

  // Consulta pública (usada pela página /assinar/:token sem login) — suporta token individual ou pacote_token
  async obterPublicoPorToken(token: string): Promise<InfoDocumentoPublico> {
    try {
      const url = `${pb.baseUrl}/backend/v1/assinaturas/info?token=${encodeURIComponent(token)}`
      const res = await fetch(url)
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data?.error || 'Documento não encontrado ou link expirado.')
      }

      return data as InfoDocumentoPublico
    } catch (err) {
      console.error('Erro ao buscar documento para assinatura:', err)
      throw new Error(formatarMensagemErroPt(err, 'carregar o documento para assinatura'))
    }
  },

  // Submissão da assinatura pelo contratante (sem login)
  async assinarPublico(
    input: AssinarDocumentoInput,
  ): Promise<{ success: boolean; message: string; id?: string }> {
    try {
      const url = `${pb.baseUrl}/backend/v1/assinaturas/assinar`
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível registrar a assinatura.')
      }

      return data
    } catch (err) {
      console.error('Erro ao assinar documento:', err)
      throw new Error(formatarMensagemErroPt(err, 'concluir a assinatura digital'))
    }
  },

  // Recusa pública com justificativa
  async recusarPublico(
    input: RecusarDocumentoInput,
  ): Promise<{ success: boolean; message: string; id?: string }> {
    try {
      const url = `${pb.baseUrl}/backend/v1/assinaturas/recusar`
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível recusar o documento.')
      }

      return data
    } catch (err) {
      console.error('Erro ao recusar documento:', err)
      throw new Error(formatarMensagemErroPt(err, 'recusar o documento'))
    }
  },

  // Listagem de assinaturas de uma matrícula (para o painel do sistema)
  async listarPorMatricula(matriculaId: string): Promise<AssinaturaDocumento[]> {
    try {
      const records = await pb
        .collection('assinaturas_documentos')
        .getFullList<AssinaturaDocumento>({
          filter: `matricula_id = "${matriculaId}"`,
          sort: '-created',
        })
      return records
    } catch (err) {
      console.error('Erro ao listar assinaturas da matrícula:', err)
      return []
    }
  },

  // Listagem geral de assinaturas recentes (para o painel geral de acompanhamento)
  async listarTodas(limite = 100): Promise<AssinaturaDocumento[]> {
    try {
      const records = await pb
        .collection('assinaturas_documentos')
        .getList<AssinaturaDocumento>(1, limite, {
          sort: '-created',
          expand: 'matricula_id',
        })
      return records.items
    } catch (err) {
      console.error('Erro ao listar assinaturas:', err)
      return []
    }
  },

  // Criação em lote com LINK ÚNICO DE PACOTE (compartilham pacote_token)
  // Cada documento continua gerando seu registro individual com token_unico próprio e status independente
  async criarPacoteParaEnvio(inputs: CriarAssinaturaInput[]): Promise<ResultadoCriacaoPacote> {
    try {
      const pacoteToken = gerarTokenSeguro()
      const nowIso = new Date().toISOString()
      const records: AssinaturaDocumento[] = []

      for (let i = 0; i < inputs.length; i++) {
        const input = inputs[i]
        const tokenIndividual = gerarTokenSeguro()
        const record = await pb.collection('assinaturas_documentos').create<AssinaturaDocumento>({
          matricula_id: input.matricula_id || null,
          tipo_documento: input.tipo_documento,
          titulo_documento: input.titulo_documento,
          token_unico: tokenIndividual,
          pacote_token: pacoteToken,
          pacote_ordem: i + 1,
          status: 'enviado',
          contratante_nome: input.contratante_nome,
          contratante_cpf: input.contratante_cpf || '',
          contratante_telefone: input.contratante_telefone || '',
          contratante_email: input.contratante_email || '',
          html_documento: input.html_documento,
          enviado_em: nowIso,
        })
        records.push(record)
      }

      const baseUrl = typeof window !== 'undefined' ? window.location.origin : ''
      return {
        pacote_token: pacoteToken,
        linkPacote: `${baseUrl}/assinar/${pacoteToken}`,
        documentos: records,
      }
    } catch (err) {
      console.error('Erro ao criar pacote de assinaturas digitais:', err)
      throw new Error(formatarMensagemErroPt(err, 'gerar o pacote de assinaturas digitais'))
    }
  },

  // Mantém retrocompatibilidade com chamadas antigas de criarLoteParaEnvio
  async criarLoteParaEnvio(inputs: CriarAssinaturaInput[]): Promise<AssinaturaDocumento[]> {
    const res = await this.criarPacoteParaEnvio(inputs)
    return res.documentos
  },

  // Cancelar ou excluir envio antigo
  async excluir(id: string): Promise<void> {
    try {
      await pb.collection('assinaturas_documentos').delete(id)
    } catch (err) {
      console.error('Erro ao excluir assinatura:', err)
      throw new Error(formatarMensagemErroPt(err, 'remover o registro de assinatura'))
    }
  },
}
