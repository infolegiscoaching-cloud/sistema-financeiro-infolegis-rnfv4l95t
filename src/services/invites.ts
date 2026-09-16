import pb from '@/lib/pocketbase/client'
import {
  authenticatedFetch,
  ensureFreshSession,
  refreshAuthSession,
} from '@/lib/pocketbase/authSession'
import type {
  UserInviteRecord,
  UserRole,
  PermissoesUsuario,
  ConvitePublicoInfo,
} from '@/types/usuarios'
import { auditService } from '@/services/audit'
import { getErrorMessage } from '@/lib/pocketbase/errors'

export interface CriarConviteInput {
  email: string
  role: UserRole
  permissoes?: PermissoesUsuario
  diasValidade?: number // padrão 7 dias
}

export interface AceitarConviteInput {
  token: string
  securityCode: string
  email: string
  name: string
  password: string
}

export interface CriarConviteResultado extends UserInviteRecord {
  email_enviado?: boolean
  email_erro?: string | null
  invite_url?: string
}

/** Formata data para o padrão do DateField do PocketBase: "YYYY-MM-DD HH:mm:ss.sssZ" */
export const formatPbDate = (d: Date): string => d.toISOString().replace('T', ' ')

function gerarTokenSeguro(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint8Array(24)
    crypto.getRandomValues(arr)
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('')
  }
  return Math.random().toString(36).substring(2) + Date.now().toString(36)
}

function gerarCodigoSegurancaLocal(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  let result = ''
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(6)
    crypto.getRandomValues(bytes)
    for (let i = 0; i < 6; i++) {
      result += chars[bytes[i] % chars.length]
    }
    return result
  }
  for (let i = 0; i < 6; i++) {
    result += chars[Math.floor(Math.random() * chars.length)]
  }
  return result
}

export const invitesService = {
  /**
   * Lista todos os convites registrados (mais recentes primeiro)
   */
  async listar(): Promise<UserInviteRecord[]> {
    return await pb.collection('user_invites').getFullList<UserInviteRecord>({
      sort: '-created',
    })
  },

  /**
   * Cria um novo convite com token criptográfico seguro, código de segurança e validade.
   * Dispara o envio de e-mail automaticamente pelo backend.
   */
  async criar(dados: CriarConviteInput): Promise<CriarConviteResultado> {
    // 1. Proativo: assegura que o token atual esteja fresco antes de montar e enviar o convite
    await ensureFreshSession()

    const token = gerarTokenSeguro()
    const securityCode = gerarCodigoSegurancaLocal()
    const dias = dados.diasValidade && dados.diasValidade > 0 ? dados.diasValidade : 7
    const expiresDate = new Date(Date.now() + dias * 24 * 60 * 60 * 1000)
    const emailLimpo = dados.email.trim().toLowerCase()
    const permissoesObj =
      dados.role === 'Administrador' ? {} : (dados.permissoes as Record<string, unknown>) || {}

    const currentUser = pb.authStore.record
    const appOrigin = typeof window !== 'undefined' ? window.location.origin : ''

    const payload: Record<string, unknown> = {
      token,
      email: emailLimpo,
      security_code: securityCode,
      role: dados.role,
      permissoes: permissoesObj,
      status: 'pendente',
      criado_por_nome: currentUser?.name || 'Administrador',
      criado_por_email: currentUser?.email || '',
      expires_at: expiresDate.toISOString(),
    }

    if (currentUser?.id) {
      payload.criado_por = currentUser.id
    }

    let resultado: CriarConviteResultado
    try {
      // 1. Tentar criar via endpoint seguro dedicado no backend usando authenticatedFetch (com refresh automático e retry transparente)
      const res = await authenticatedFetch(`${pb.baseUrl}/backend/v1/invites/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token,
          email: emailLimpo,
          role: dados.role,
          diasValidade: dias,
          permissoes: permissoesObj,
          appOrigin,
        }),
      })

      if (res.ok) {
        resultado = await res.json()
        return resultado
      }

      // Se o endpoint retornar erro de validação (ex: e-mail duplicado), lançar com a mensagem do servidor
      const errRes = await res.json().catch(() => ({}))
      if (errRes.error) {
        throw new Error(errRes.error)
      }

      // Fallback via SDK PocketBase se endpoint falhar com outro status
      resultado = await pb.collection('user_invites').create<CriarConviteResultado>(payload)
      resultado.email_enviado = false
      resultado.email_erro = 'E-mail não disparado pelo fallback direto'
    } catch (err: unknown) {
      const errorMsg = getErrorMessage(err)
      // Se for mensagem de negócio (ex.: "Já existe um usuário", etc), não mascarar com fallback genérico
      if (
        errorMsg &&
        (errorMsg.includes('Já existe um usuário') ||
          errorMsg.includes('e-mail') ||
          errorMsg.includes('obrigatório'))
      ) {
        throw new Error(errorMsg)
      }

      console.warn('Tentando fallback direto no SDK user_invites após falha de rede...', err)
      try {
        resultado = await pb.collection('user_invites').create<CriarConviteResultado>(payload)
        resultado.email_enviado = false
      } catch (sdkErr: unknown) {
        console.error('Erro ao salvar convite no PocketBase:', sdkErr)
        // Se o erro do SDK for Failed to create record (400), tentar renovar o token e tentar mais 1 vez
        const isAuthOrFailedRecord =
          String(sdkErr).includes('Failed to create record') ||
          String(sdkErr).includes('400') ||
          String(sdkErr).includes('401')

        if (isAuthOrFailedRecord) {
          const refreshed = await refreshAuthSession()
          if (refreshed) {
            try {
              resultado = await pb.collection('user_invites').create<CriarConviteResultado>(payload)
              resultado.email_enviado = false
              return resultado
            } catch (retryErr) {
              const retryMsg = getErrorMessage(retryErr)
              throw new Error(retryMsg || 'Falha ao salvar convite na base de dados.')
            }
          }
        }

        const sdkErrorMsg = getErrorMessage(sdkErr)
        throw new Error(sdkErrorMsg || 'Falha ao salvar convite na base de dados.')
      }
    }

    // Registrar auditoria
    try {
      await auditService.registrar({
        acao: 'Geração de Link de Convite',
        area: 'Gestão de Usuários',
        detalhe: `Convite gerado para ${emailLimpo} (código ${securityCode}) para perfil ${dados.role}. Validade: ${dias} dias.`,
      })
    } catch {
      /* intentionally ignored */
    }

    return resultado
  },

  /**
   * Reenvia o e-mail de convite com o link e o código de segurança
   */
  async reenviarEmail(inviteId: string): Promise<{ success: boolean; message: string }> {
    const appOrigin = typeof window !== 'undefined' ? window.location.origin : ''

    const res = await authenticatedFetch(`${pb.baseUrl}/backend/v1/invites/resend-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        id: inviteId,
        appOrigin,
      }),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || 'Falha ao reenviar e-mail de convite.')
    }

    return await res.json()
  },

  /**
   * Revoga um convite pendente
   */
  async revogar(id: string): Promise<UserInviteRecord> {
    const invite = await pb.collection('user_invites').getOne<UserInviteRecord>(id)
    if (invite.status !== 'pendente') {
      throw new Error('Apenas convites com status pendente podem ser revogados.')
    }

    const updated = await pb.collection('user_invites').update<UserInviteRecord>(id, {
      status: 'revogado',
    })

    await auditService.registrar({
      acao: 'Revogação de Convite',
      area: 'Gestão de Usuários',
      detalhe: `Convite (${invite.token.substring(0, 8)}...) para ${invite.email || 'destinatário'} com perfil ${invite.role} foi revogado pelo administrador.`,
    })

    return updated
  },

  /**
   * Consulta pública das informações de um convite a partir de seu token
   */
  async obterInfoPublica(token: string): Promise<ConvitePublicoInfo> {
    const res = await fetch(
      `${pb.baseUrl}/backend/v1/invites/info?token=${encodeURIComponent(token.trim())}`,
    )
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || 'Convite não encontrado ou inválido.')
    }
    return await res.json()
  },

  /**
   * Aceita o convite conferindo o código de segurança e o e-mail, criando a conta diretamente
   */
  async aceitar(dados: AceitarConviteInput): Promise<{
    success: boolean
    userId: string
    email?: string
    name: string
    role: string
    aprovacao_pendente?: boolean
    ativo?: boolean
  }> {
    let res: Response
    try {
      res = await fetch(`${pb.baseUrl}/backend/v1/invites/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token: dados.token,
          security_code: dados.securityCode,
          email: dados.email,
          name: dados.name,
          password: dados.password,
        }),
      })
    } catch (networkErr: unknown) {
      console.error('Erro de conexão ao ativar conta:', networkErr)
      throw new Error(
        'Não foi possível conectar ao servidor. Verifique sua conexão com a internet.',
      )
    }

    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      let rawMsg = json?.error || json?.message || 'Falha ao aceitar convite e criar conta.'
      if (typeof rawMsg !== 'string') {
        rawMsg = 'Falha ao aceitar convite e criar conta.'
      }

      // Tratar mensagens técnicas para linguagem clara e amigável em português
      if (
        rawMsg.includes('Cannot read property') ||
        rawMsg.includes('undefined') ||
        rawMsg.includes('null')
      ) {
        throw new Error(
          'Ocorreu uma instabilidade temporária no servidor ao ativar sua conta. Por favor, tente novamente em alguns instantes.',
        )
      }
      if (rawMsg.includes('Código de segurança inválido')) {
        throw new Error(
          'O Código de Segurança informado está incorreto. Verifique o código de 6 dígitos que você recebeu.',
        )
      }
      if (rawMsg.includes('Este e-mail não corresponde ao convite')) {
        throw new Error(
          'O e-mail digitado não corresponde ao e-mail para o qual o convite foi emitido.',
        )
      }
      if (rawMsg.includes('Convite já utilizado')) {
        throw new Error(
          'Este convite já foi utilizado anteriormente. Convites de acesso são de uso único.',
        )
      }
      if (rawMsg.includes('Convite expirado')) {
        throw new Error(
          'O prazo de validade deste convite expirou. Solicite um novo link ao administrador.',
        )
      }
      if (rawMsg.includes('Já existe um usuário cadastrado')) {
        throw new Error(
          'Já existe um usuário cadastrado com este e-mail no sistema. Tente fazer login ou redefinir sua senha.',
        )
      }
      if (rawMsg.includes('Convite não encontrado')) {
        throw new Error(
          'Link de convite inválido ou inexistente. Solicite um novo link ao administrador.',
        )
      }

      throw new Error(rawMsg)
    }

    return json
  },

  /**
   * Helper para construir URL completa do convite
   */
  gerarUrlConvite(token: string): string {
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    return `${origin}/convite/${token}`
  },

  /**
   * Helper para montar link de WhatsApp com texto do convite e código
   */
  gerarLinkWhatsApp(
    token: string,
    role: UserRole,
    securityCode?: string,
    diasValidade = 7,
  ): string {
    const url = this.gerarUrlConvite(token)
    const codigoTexto = securityCode ? `\nCódigo de segurança: *${securityCode}*\n` : ''
    const texto = encodeURIComponent(
      `Olá! Aqui está o seu convite de acesso ao Sistema Financeiro Infolegis com perfil de ${role}:${codigoTexto}\n` +
        `Link de acesso: ${url}\n\n` +
        `Abra o link, confirme seu e-mail e informe o código de segurança recebido, seu nome completo e sua senha para ativar seu acesso. Este convite é único e expira em ${diasValidade} dias.`,
    )
    return `https://api.whatsapp.com/send?text=${texto}`
  },
}
