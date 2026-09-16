import { createContext, useContext, useEffect, useState, useMemo, type ReactNode } from 'react'
import type { RecordModel } from 'pocketbase'
import pb from '@/lib/pocketbase/client'
import { setupPocketBaseAutoRefresh } from '@/lib/pocketbase/authSession'
import type { UserRole, PermissoesUsuario, AreaSistemaId, AcaoPermissao } from '@/types/usuarios'
import { auditService } from '@/services/audit'

interface AuthContextType {
  user: RecordModel | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  role: UserRole
  isAdmin: boolean
  isOperador: boolean
  permissoes: PermissoesUsuario | null
  canAccessArea: (areaId: AreaSistemaId) => boolean
  canPerformAction: (areaId: AreaSistemaId, acao: AcaoPermissao) => boolean
  login: (email: string, pass: string) => Promise<void>
  signup: (email: string, pass: string, name: string) => Promise<void>
  logout: () => void
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<RecordModel | null>(pb.authStore.record)
  const [token, setToken] = useState<string | null>(pb.authStore.token)
  const [isLoading, setIsLoading] = useState(true)

  const refreshUser = async () => {
    if (!pb.authStore.record?.id) return
    try {
      const refreshed = await pb.collection('users').getOne(pb.authStore.record.id)
      setUser(refreshed)
    } catch {
      // Ignora erro se não conseguir atualizar em background
    }
  }

  useEffect(() => {
    // Configura interceptor proativo/reativo e timer de renovação automática
    const cleanupRefresh = setupPocketBaseAutoRefresh()

    setUser(pb.authStore.record)
    setToken(pb.authStore.token)
    setIsLoading(false)

    const unsubscribe = pb.authStore.onChange((newToken, newRecord) => {
      setToken(newToken)
      setUser(newRecord)
    })

    return () => {
      unsubscribe()
      cleanupRefresh?.()
    }
  }, [])

  const login = async (email: string, pass: string) => {
    const authData = await pb.collection('users').authWithPassword(email.trim().toLowerCase(), pass)

    // Verificar se o usuário está inativo/desativado ou aguardando aprovação
    if (authData.record.ativo === false) {
      const isAprovacaoPendente = Boolean(authData.record.aprovacao_pendente)
      pb.authStore.clear()
      setUser(null)
      setToken(null)
      if (isAprovacaoPendente) {
        throw new Error('Seu acesso está aguardando aprovação do administrador.')
      }
      throw new Error(
        'Este usuário foi desativado pelo administrador. Entre em contato com a equipe de gestão.',
      )
    }

    setUser(authData.record)
    setToken(authData.token)

    // Registrar auditoria de login
    await auditService.registrar({
      acao: 'Login no Sistema',
      area: 'Autenticação',
      detalhe: `Usuário ${authData.record.email} autenticou-se com sucesso. Perfil: ${authData.record.role || 'Administrador'}.`,
    })
  }

  const signup = async (email: string, pass: string, name: string) => {
    await pb.collection('users').create({
      email: email.trim().toLowerCase(),
      password: pass,
      passwordConfirm: pass,
      name,
      role: 'Operador',
      ativo: true,
    })
    const authData = await pb.collection('users').authWithPassword(email.trim().toLowerCase(), pass)
    setUser(authData.record)
    setToken(authData.token)

    await auditService.registrar({
      acao: 'Auto-cadastro de Conta',
      area: 'Autenticação',
      detalhe: `Usuário ${authData.record.email} criou uma nova conta no sistema.`,
    })
  }

  const logout = () => {
    if (user) {
      auditService.registrar({
        acao: 'Logout do Sistema',
        area: 'Autenticação',
        detalhe: `Usuário ${user.email} encerrou a sessão.`,
      })
    }
    pb.authStore.clear()
    setUser(null)
    setToken(null)
  }

  // Perfil do usuário logado (Admin vs Operador)
  const role: UserRole = useMemo(() => {
    if (!user) return 'Operador'
    // Se for infolegis.coaching@gmail.com, é sempre Administrador
    if (user.email === 'infolegis.coaching@gmail.com') return 'Administrador'
    return (user.role as UserRole) || 'Operador'
  }, [user])

  const isAdmin = role === 'Administrador'
  const isOperador = role === 'Operador'

  // Permissões estruturadas
  const permissoes: PermissoesUsuario | null = useMemo(() => {
    if (!user || !user.permissoes) return null
    if (typeof user.permissoes === 'string') {
      try {
        return JSON.parse(user.permissoes) as PermissoesUsuario
      } catch {
        return null
      }
    }
    return user.permissoes as PermissoesUsuario
  }, [user])

  /**
   * Verifica se o usuário tem permissão de visualizar/acessar uma determinada área
   */
  const canAccessArea = (areaId: AreaSistemaId): boolean => {
    if (!user) return false

    // Administrador tem acesso total a tudo
    if (isAdmin) return true

    // Operador NUNCA acessa Configurações nem Gestão de Usuários
    if (areaId === 'configuracoes') return false

    // Se houver permissões granulares configuradas para este usuário
    if (permissoes && permissoes[areaId]) {
      return Boolean(permissoes[areaId]?.consultar)
    }

    // Por padrão, Operador acessa todas as áreas operacionais do dia a dia
    return true
  }

  /**
   * Verifica se o usuário pode executar uma ação específica (consultar, cadastrar, editar, excluir) em uma área
   */
  const canPerformAction = (areaId: AreaSistemaId, acao: AcaoPermissao): boolean => {
    if (!user) return false

    // Administrador tem permissão total
    if (isAdmin) return true

    // Operador NUNCA mexe em configurações
    if (areaId === 'configuracoes') return false

    // Se houver permissões granulares
    if (permissoes && permissoes[areaId]) {
      const areaPerm = permissoes[areaId]
      return Boolean(areaPerm?.[acao])
    }

    // Por padrão, Operador pode consultar, cadastrar e editar na maioria das áreas, mas não excluir
    if (acao === 'excluir') return false
    return true
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && !!user,
        isLoading,
        role,
        isAdmin,
        isOperador,
        permissoes,
        canAccessArea,
        canPerformAction,
        login,
        signup,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider')
  }
  return context
}
