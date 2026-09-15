import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Loader2, ShieldAlert } from 'lucide-react'
import type { AreaSistemaId } from '@/types/usuarios'
import { Button } from '@/components/ui/button'

interface ProtectedRouteProps {
  requiredArea?: AreaSistemaId
  adminOnly?: boolean
}

export default function ProtectedRoute({ requiredArea, adminOnly = false }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, isAdmin, canAccessArea } = useAuth()

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F5F7FB] flex flex-col items-center justify-center">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-xs text-slate-500 font-medium">Validando sessão...</p>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  if (adminOnly && !isAdmin) {
    return (
      <div className="min-h-[500px] flex flex-col items-center justify-center p-6 text-center animate-fade-in">
        <div className="h-16 w-16 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mb-4 border border-rose-200">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Acesso Restrito</h2>
        <p className="text-sm text-slate-500 max-w-md mb-6 leading-relaxed">
          Esta área é restrita a <strong>Administradores</strong> do sistema Infolegis. Seu perfil
          atual de Operador não possui permissão para visualizar este módulo.
        </p>
        <Button
          onClick={() => window.history.back()}
          className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9"
        >
          Voltar à tela anterior
        </Button>
      </div>
    )
  }

  if (requiredArea && !canAccessArea(requiredArea)) {
    return (
      <div className="min-h-[500px] flex flex-col items-center justify-center p-6 text-center animate-fade-in">
        <div className="h-16 w-16 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-4 border border-amber-200">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Permissão Insuficiente</h2>
        <p className="text-sm text-slate-500 max-w-md mb-6 leading-relaxed">
          Você não possui permissão para acessar o módulo solicitado. Solicite a liberação ao
          administrador do sistema.
        </p>
        <Button
          onClick={() => window.history.back()}
          className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9"
        >
          Voltar à tela anterior
        </Button>
      </div>
    )
  }

  return <Outlet />
}
