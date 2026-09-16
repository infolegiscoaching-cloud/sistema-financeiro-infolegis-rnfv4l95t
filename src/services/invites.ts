import pb from '@/lib/pocketbase/client'
import type {
  UserInviteRecord,
  UserRole,
  PermissoesUsuario,
  ConvitePublicoInfo,
} from '@/types/usuarios'
import { auditService } from '@/services/audit'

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

    const novoConvite = await pb.collection('user_invites').create<UserInviteRecord>({
      token,
      email: dados.email?.trim().toLowerCase() || '',
      role: dados.role,
      permissoes: dados.role === 'Administrador' ? null : dados.permissoes || null,
      status: 'pendente',
      criado_por: currentUser?.id || '',
      criado_por_nome: currentUser?.name || 'Administrador',
      criado_por_email: currentUser?.email || '',
      expires_at: expiresDate.toISOString(),
    })

    // Registrar auditoria
    await auditService.registrar({
      acao: 'Geração de Link de Convite',
      area: 'Gestão de Usuários',
      detalhe: `Convite gerado (${token.substring(0, 8)}...) para perfil ${dados.role}${dados.email ? ` direcionado para ${dados.email}` : ''}. Validade: ${dias} dias.`,
    })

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
  gerarLinkWhatsApp(token: string, role: UserRole, _emailDestino?: string): string {
    const url = this.gerarUrlConvite(token)
    const texto = encodeURIComponent(
      `Olá! Aqui está o seu convite de acesso ao Sistema Financeiro Infolegis com perfil de ${role}:\n\n` +
        `${url}\n\n` +
        `Abra o link para cadastrar seu nome completo e criar sua senha. Este convite é único e expira em 7 dias.`,
    )
    return `https://api.whatsapp.com/send?text=${texto}`
  },
}
