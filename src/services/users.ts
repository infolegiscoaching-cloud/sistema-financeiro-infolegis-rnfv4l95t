import pb from '@/lib/pocketbase/client'
import type { UserSystemRecord, UserRole, PermissoesUsuario } from '@/types/usuarios'
import { auditService } from '@/services/audit'

export interface CriarUsuarioInput {
  name: string
  email: string
  password: string
  role: UserRole
  ativo: boolean
  permissoes?: PermissoesUsuario
}

export interface EditarUsuarioInput {
  name?: string
  email?: string
  role?: UserRole
  ativo?: boolean
  permissoes?: PermissoesUsuario
}

export const usersService = {
  /**
   * Lista todos os usuários cadastrados no sistema
   */
  async listar(): Promise<UserSystemRecord[]> {
    const list = await pb.collection('users').getFullList<UserSystemRecord>({
      sort: '-created',
    })
    return list.map((u) => {
      let parsedPerms: PermissoesUsuario | undefined = undefined
      if (u.permissoes) {
        if (typeof u.permissoes === 'string') {
          try {
            parsedPerms = JSON.parse(u.permissoes)
          } catch {
            parsedPerms = undefined
          }
        } else {
          parsedPerms = u.permissoes as PermissoesUsuario
        }
      }
      return {
        ...u,
        role: (u.role as UserRole) || 'Operador',
        ativo: u.ativo !== undefined ? Boolean(u.ativo) : true,
        permissoes: parsedPerms,
      }
    })
  },

  /**
   * Cria novo usuário chamando o endpoint administrativo protegido
   */
  async criar(data: CriarUsuarioInput): Promise<UserSystemRecord> {
    const tokenHeader = pb.authStore.token
      ? pb.authStore.token.startsWith('Bearer ')
        ? pb.authStore.token
        : `Bearer ${pb.authStore.token}`
      : ''

    const res = await fetch(`${pb.baseUrl}/backend/v1/users/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(tokenHeader ? { Authorization: tokenHeader } : {}),
      },
      body: JSON.stringify(data),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || 'Falha ao criar usuário')
    }

    const created = await res.json()
    return created
  },

  /**
   * Atualiza dados de um usuário (nome, perfil, status ativo/inativo, permissões)
   */
  async atualizar(id: string, dados: EditarUsuarioInput): Promise<UserSystemRecord> {
    const payload: Record<string, unknown> = {}
    if (dados.name !== undefined) payload.name = dados.name.trim()
    if (dados.email !== undefined) payload.email = dados.email.trim().toLowerCase()
    if (dados.role !== undefined) payload.role = dados.role
    if (dados.ativo !== undefined) payload.ativo = dados.ativo
    if (dados.permissoes !== undefined) payload.permissoes = dados.permissoes

    const updated = await pb.collection('users').update<UserSystemRecord>(id, payload)

    // Auditoria de atualização
    await auditService.registrar({
      acao: 'Edição de Usuário',
      area: 'Gestão de Usuários',
      detalhe: `Usuário ${updated.email} (${updated.name}) atualizado. Perfil: ${updated.role}, Ativo: ${updated.ativo ? 'Sim' : 'Não'}.`,
    })

    return updated
  },

  /**
   * Redefine a senha de um usuário via endpoint administrativo
   */
  async redefinirSenha(userId: string, novaSenha: string): Promise<void> {
    const tokenHeader = pb.authStore.token
      ? pb.authStore.token.startsWith('Bearer ')
        ? pb.authStore.token
        : `Bearer ${pb.authStore.token}`
      : ''

    const res = await fetch(`${pb.baseUrl}/backend/v1/users/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(tokenHeader ? { Authorization: tokenHeader } : {}),
      },
      body: JSON.stringify({ userId, newPassword: novaSenha }),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || 'Falha ao redefinir senha do usuário')
    }
  },

  /**
   * Libera o acesso de um usuário pendente de aprovação
   */
  async liberarAcesso(userId: string): Promise<UserSystemRecord> {
    const tokenHeader = pb.authStore.token
      ? pb.authStore.token.startsWith('Bearer ')
        ? pb.authStore.token
        : `Bearer ${pb.authStore.token}`
      : ''

    const res = await fetch(`${pb.baseUrl}/backend/v1/users/approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(tokenHeader ? { Authorization: tokenHeader } : {}),
      },
      body: JSON.stringify({ userId }),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || 'Falha ao liberar acesso do usuário')
    }

    return await res.json()
  },

  /**
   * Recusa e remove uma solicitação de acesso pendente
   */
  async recusarSolicitacao(userId: string): Promise<void> {
    const tokenHeader = pb.authStore.token
      ? pb.authStore.token.startsWith('Bearer ')
        ? pb.authStore.token
        : `Bearer ${pb.authStore.token}`
      : ''

    const res = await fetch(`${pb.baseUrl}/backend/v1/users/reject`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(tokenHeader ? { Authorization: tokenHeader } : {}),
      },
      body: JSON.stringify({ userId }),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || 'Falha ao recusar solicitação de acesso')
    }
  },

  /**
   * Exclui um usuário do sistema
   */
  async excluir(id: string): Promise<void> {
    await pb.collection('users').delete(id)
  },
}
