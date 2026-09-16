import pb from '@/lib/pocketbase/client'
import type {
  UserInviteRecord,
  UserRole,
  PermissoesUsuario,
  ConvitePublicoInfo,
} from '@/types/usuarios'
import { auditService } from '@/services/audit'
import { getErrorMessage } from '@/lib/pocketbase/errors'

export interface CriarConviteInput {
  role: UserRole
  email?: string
  permissoes?: PermissoesUsuario
  diasValidade?: number // padrão 7 dias
}

export interface AceitarConviteInput {
  token: string
  name: string
  password: string
  email?: string
}

function gerarTokenSeguro(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint8Array(24)
    crypto.getRandomValues(arr)
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('')
  }
  return Math.random().toString(36).substring(2) + Date.now().toString(36)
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
   * Cria um novo convite com token criptográfico seguro e validade
   */
  async criar(dados: CriarConviteInput): Promise<UserInviteRecord> {
    const token = gerarTokenSeguro()
    const dias = dados.diasValidade && dados.diasValidade > 0 ? dados.diasValidade : 7
    const expiresDate = new Date(Date.now() + dias * 24 * 60 * 60 * 1000)

    const currentUser = pb.authStore.record

    // Montar payload limpo:
    // - token único criptográfico
    // - role ('Administrador' | 'Operador')
    // - permissoes como objeto JSON (ou null se Administrador / sem restrições)
    // - status inicial 'pendente'
    // - criado_por (relação válida apenas com ID presente; omitido ou null se ausente para evitar erro de relação vazia)
    // - criado_por_nome e criado_por_email
    // - expires_at com data ISO válida
    // - SEM exigir nem enviar e-mail desnecessário (fluxo intencional sem e-mail na geração)
    const payload: Record<string, unknown> = {
      token,
      role: dados.role,
      permissoes: dados.role === 'Administrador' ? null : dados.permissoes || null,
      status: 'pendente',
      criado_por_nome: currentUser?.name || 'Administrador',
      criado_por_email: currentUser?.email || '',
      expires_at: expiresDate.toISOString(),
    }

    if (currentUser?.id) {
      payload.criado_por = currentUser.id
    }

    if (dados.email && dados.email.trim()) {
      payload.email = dados.email.trim().toLowerCase()
    }

    const tokenHeader = pb.authStore.token
      ? pb.authStore.token.startsWith('Bearer ')
        ? pb.authStore.token
        : `Bearer ${pb.authStore.token}`
      : ''

    let novoConvite: UserInviteRecord
    try {
      // 1. Tentar criar via endpoint seguro dedicado no backend
      const res = await fetch(`${pb.baseUrl}/backend/v1/invites/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tokenHeader ? { Authorization: tokenHeader } : {}),
        },
        body: JSON.stringify({
          token,
          role: dados.role,
          diasValidade: dias,
          permissoes: dados.role === 'Administrador' ? null : dados.permissoes || null,
        }),
      })

      if (res.ok) {
        novoConvite = await res.json()
        return novoConvite
      }

      // Se o endpoint retornar erro, registrar e tentar fallback via SDK
      const errRes = await res.json().catch(() => ({}))
      console.warn('Endpoint /backend/v1/invites/create retornou erro:', res.status, errRes)

      // 2. Fallback via SDK PocketBase
      novoConvite = await pb.collection('user_invites').create<UserInviteRecord>(payload)
    } catch (err: unknown) {
      console.warn('Tentando fallback direto no SDK user_invites após falha...', err)
      try {
        novoConvite = await pb.collection('user_invites').create<UserInviteRecord>(payload)
      } catch (sdkErr: unknown) {
        console.error('Erro ao salvar convite no PocketBase:', sdkErr)
        const errorMsg = getErrorMessage(sdkErr)
        throw new Error(errorMsg || 'Falha ao salvar convite na base de dados.')
      }
    }

    // Registrar auditoria (não bloqueante)
    try {
      await auditService.registrar({
        acao: 'Geração de Link de Convite',
        area: 'Gestão de Usuários',
        detalhe: `Convite gerado (${token.substring(0, 8)}...) para perfil ${dados.role}. Validade: ${dias} dias.`,
      })
    } catch {
      /* intentionally ignored */
    }

    return novoConvite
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
      detalhe: `Convite (${invite.token.substring(0, 8)}...) para perfil ${invite.role} foi revogado pelo administrador.`,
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
   * Aceita o convite e cria a conta do usuário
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
    const res = await fetch(`${pb.baseUrl}/backend/v1/invites/accept`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(dados),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || 'Falha ao aceitar convite e criar conta.')
    }

    return await res.json()
  },

  /**
   * Helper para construir URL completa do convite
   */
  gerarUrlConvite(token: string): string {
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    return `${origin}/convite/${token}`
  },

  /**
   * Helper para montar link de WhatsApp com texto do convite
   */
  gerarLinkWhatsApp(token: string, role: UserRole, diasValidade = 7): string {
    const url = this.gerarUrlConvite(token)
    const texto = encodeURIComponent(
      `Olá! Aqui está o seu convite de acesso ao Sistema Financeiro Infolegis com perfil de ${role}:\n\n` +
        `${url}\n\n` +
        `Abra o link para cadastrar seu nome completo, e-mail e criar sua senha. Este convite é único e expira em ${diasValidade} dias.`,
    )
    return `https://api.whatsapp.com/send?text=${texto}`
  },
}
