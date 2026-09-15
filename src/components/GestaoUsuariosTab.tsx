import { useState, useEffect, useMemo } from 'react'
import {
  Users,
  UserPlus,
  KeyRound,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Shield,
  ShieldCheck,
  Search,
  Loader2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import { usersService } from '@/services/users'
import type { UserSystemRecord } from '@/types/usuarios'
import { NovoUsuarioModal } from '@/components/NovoUsuarioModal'
import { EditarUsuarioModal } from '@/components/EditarUsuarioModal'
import { formatarDataHora } from '@/types/financeiro'

export function GestaoUsuariosTab() {
  const { toast } = useToast()
  const { user: currentUser } = useAuth()
  const [usuarios, setUsuarios] = useState<UserSystemRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')

  // Modais
  const [modalNovoOpen, setModalNovoOpen] = useState(false)
  const [usuarioEditando, setUsuarioEditando] = useState<UserSystemRecord | null>(null)
  const [modalEditarOpen, setModalEditarOpen] = useState(false)

  // Confirmação de exclusão
  const [usuarioExcluindo, setUsuarioExcluindo] = useState<UserSystemRecord | null>(null)
  const [modalExcluirOpen, setModalExcluirOpen] = useState(false)
  const [excluindo, setExcluindo] = useState(false)

  // Status toggle rápido
  const [atualizandoStatusId, setAtualizandoStatusId] = useState<string | null>(null)

  const carregarUsuarios = async () => {
    setLoading(true)
    try {
      const list = await usersService.listar()
      setUsuarios(list)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao carregar usuários',
        description: error?.message || 'Falha ao buscar usuários no banco.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    carregarUsuarios()
  }, [])

  // Total de administradores ativos
  const totalAdminsAtivos = useMemo(() => {
    return usuarios.filter((u) => u.role === 'Administrador' && u.ativo !== false).length
  }, [usuarios])

  // Filtro de pesquisa
  const usuariosFiltrados = useMemo(() => {
    const termo = busca.toLowerCase().trim()
    if (!termo) return usuarios
    return usuarios.filter(
      (u) =>
        u.name?.toLowerCase().includes(termo) ||
        u.email?.toLowerCase().includes(termo) ||
        u.role?.toLowerCase().includes(termo),
    )
  }, [usuarios, busca])

  // Ação rápida de alternar Ativo / Inativo
  const handleToggleStatus = async (usuario: UserSystemRecord) => {
    const isUltimoAdmin =
      usuario.role === 'Administrador' && usuario.ativo !== false && totalAdminsAtivos <= 1

    if (isUltimoAdmin && usuario.ativo !== false) {
      toast({
        title: 'Operação não permitida',
        description:
          'O sistema deve manter ao menos um administrador ativo. Não é possível desativar o único administrador.',
        variant: 'destructive',
      })
      return
    }

    setAtualizandoStatusId(usuario.id)
    try {
      const novoStatus = !(usuario.ativo !== false)
      await usersService.atualizar(usuario.id, {
        ativo: novoStatus,
      })
      toast({
        title: novoStatus ? 'Usuário ativado' : 'Usuário desativado',
        description: `${usuario.name} foi ${novoStatus ? 'ativado' : 'desativado'} com sucesso.`,
      })
      await carregarUsuarios()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao alterar status',
        description: error?.message || 'Falha ao atualizar status.',
        variant: 'destructive',
      })
    } finally {
      setAtualizandoStatusId(null)
    }
  }

  // Confirmar exclusão
  const handleConfirmarExclusao = async () => {
    if (!usuarioExcluindo) return

    const isUltimoAdmin =
      usuarioExcluindo.role === 'Administrador' &&
      usuarioExcluindo.ativo !== false &&
      totalAdminsAtivos <= 1

    if (isUltimoAdmin) {
      toast({
        title: 'Exclusão impedida',
        description:
          'Não é permitido excluir o único administrador ativo do sistema. Crie outro administrador ativo antes de prosseguir.',
        variant: 'destructive',
      })
      setModalExcluirOpen(false)
      return
    }

    setExcluindo(true)
    try {
      await usersService.excluir(usuarioExcluindo.id)
      toast({
        title: 'Usuário excluído',
        description: `O acesso de ${usuarioExcluindo.name} foi removido do sistema.`,
      })
      setModalExcluirOpen(false)
      setUsuarioExcluindo(null)
      await carregarUsuarios()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir usuário',
        description: error?.message || 'Falha ao remover usuário.',
        variant: 'destructive',
      })
    } finally {
      setExcluindo(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Barra de Ações: Busca + Contadores + Botão Novo Usuário */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-[#E5E9F0]">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Pesquisar por nome, e-mail ou perfil..."
            className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0]"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={carregarUsuarios}
            disabled={loading}
            className="text-xs h-9 text-slate-600 border-[#E5E9F0]"
          >
            <RotateCcw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>

          <Button
            size="sm"
            onClick={() => setModalNovoOpen(true)}
            className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9 font-semibold"
          >
            <UserPlus className="h-3.5 w-3.5 mr-1.5" />
            Cadastrar Usuário
          </Button>
        </div>
      </div>

      {/* Regra de Ouro em Destaque */}
      <div className="p-3.5 bg-blue-50/80 border border-blue-200/80 rounded-xl text-xs text-blue-900 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-[#0F4C81] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold text-[#0F4C81]">
            Garantia de Continuidade do Acesso Administrativo
          </p>
          <p className="text-slate-600 leading-relaxed text-[11.5px]">
            O sistema monitora e impede automaticamente que o último administrador seja desativado
            ou excluído. Há atualmente{' '}
            <strong>{totalAdminsAtivos} administrador(es) ativo(s)</strong> no sistema. Cada usuário
            entra com seu próprio e-mail e senha cadastrados.
          </p>
        </div>
      </div>

      {/* Tabela de Usuários */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs overflow-hidden">
        <CardHeader className="pb-3 border-b border-slate-100">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-bold text-[#1F3864] flex items-center gap-2">
                <Users className="h-4 w-4 text-[#0F4C81]" />
                Usuários Cadastrados ({usuariosFiltrados.length})
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Lista de todos os operadores e administradores com acesso ao Infolegis
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="flex flex-col items-center justify-center p-12">
              <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
              <p className="text-xs text-slate-500">Carregando lista de usuários...</p>
            </div>
          ) : usuariosFiltrados.length === 0 ? (
            <div className="p-8 text-center">
              <Users className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600">Nenhum usuário encontrado</p>
              <p className="text-xs text-slate-400 mt-1">
                Tente ajustar a busca ou cadastre um novo usuário.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">Usuário</th>
                    <th className="py-3 px-4">E-mail</th>
                    <th className="py-3 px-4">Perfil</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Cadastrado em</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usuariosFiltrados.map((u) => {
                    const isCurrentUser = currentUser?.id === u.id
                    const isAdmin = u.role === 'Administrador'
                    const isAtivo = u.ativo !== false
                    const isUltimoAdmin = isAdmin && isAtivo && totalAdminsAtivos <= 1

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="h-8 w-8 rounded-full bg-[#0F4C81] text-white flex items-center justify-center font-bold text-xs shrink-0">
                              {u.name ? u.name.charAt(0).toUpperCase() : 'U'}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-slate-800">{u.name}</span>
                                {isCurrentUser && (
                                  <Badge className="bg-slate-100 text-slate-600 border border-slate-200 text-[9px] px-1.5 py-0 h-4">
                                    Você
                                  </Badge>
                                )}
                              </div>
                              <span className="text-[10px] text-slate-400 font-mono">
                                ID: {u.id}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 font-mono text-slate-600">{u.email}</td>

                        <td className="py-3 px-4">
                          <Badge
                            variant="outline"
                            className={
                              isAdmin
                                ? 'bg-blue-50 text-[#0F4C81] border-blue-200 font-semibold'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }
                          >
                            {isAdmin ? (
                              <ShieldCheck className="h-3 w-3 mr-1 text-[#0F4C81]" />
                            ) : (
                              <Shield className="h-3 w-3 mr-1 text-slate-400" />
                            )}
                            {u.role || 'Operador'}
                          </Badge>
                        </td>

                        <td className="py-3 px-4">
                          {isAtivo ? (
                            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold flex items-center w-fit gap-1 text-[11px]">
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                              Ativo
                            </Badge>
                          ) : (
                            <Badge className="bg-rose-50 text-rose-700 border border-rose-200 font-semibold flex items-center w-fit gap-1 text-[11px]">
                              <XCircle className="h-3 w-3 text-rose-600" />
                              Inativo
                            </Badge>
                          )}
                        </td>

                        <td className="py-3 px-4 text-slate-500">{formatarDataHora(u.created)}</td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Botão de Toggle Ativo/Inativo */}
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={atualizandoStatusId === u.id || isUltimoAdmin}
                              onClick={() => handleToggleStatus(u)}
                              title={
                                isUltimoAdmin
                                  ? 'Não é permitido desativar o único administrador'
                                  : isAtivo
                                    ? 'Desativar acesso do usuário'
                                    : 'Ativar acesso do usuário'
                              }
                              className={`h-7 px-2 text-xs ${
                                isAtivo
                                  ? 'text-amber-600 hover:text-amber-700 hover:bg-amber-50'
                                  : 'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {atualizandoStatusId === u.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : isAtivo ? (
                                'Desativar'
                              ) : (
                                'Ativar'
                              )}
                            </Button>

                            {/* Botão Editar / Permissões */}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setUsuarioEditando(u)
                                setModalEditarOpen(true)
                              }}
                              title="Editar dados, permissões ou redefinir senha"
                              className="h-7 w-7 text-slate-600 hover:text-[#0F4C81] hover:bg-slate-100"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>

                            {/* Botão Excluir */}
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={isUltimoAdmin}
                              onClick={() => {
                                setUsuarioExcluindo(u)
                                setModalExcluirOpen(true)
                              }}
                              title={
                                isUltimoAdmin
                                  ? 'Não é permitido excluir o único administrador ativo'
                                  : 'Excluir usuário'
                              }
                              className="h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modais */}
      <NovoUsuarioModal
        open={modalNovoOpen}
        onOpenChange={setModalNovoOpen}
        onSuccess={carregarUsuarios}
      />

      <EditarUsuarioModal
        usuario={usuarioEditando}
        open={modalEditarOpen}
        onOpenChange={setModalEditarOpen}
        onSuccess={carregarUsuarios}
        totalAdminsAtivos={totalAdminsAtivos}
      />

      {/* Confirmação de Exclusão */}
      <AlertDialog open={modalExcluirOpen} onOpenChange={setModalExcluirOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-rose-600 mb-1">
              <AlertTriangle className="h-5 w-5" />
              <AlertDialogTitle className="text-base font-bold">Excluir Usuário?</AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-500 leading-relaxed">
              Tem certeza de que deseja excluir o usuário{' '}
              <strong className="text-slate-800">{usuarioExcluindo?.name}</strong> (
              <span className="font-mono text-slate-700">{usuarioExcluindo?.email}</span>)? O
              histórico de ações passadas realizadas por ele permanecerá gravado no log de
              auditoria.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={excluindo} className="text-xs h-9">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={excluindo}
              onClick={(e) => {
                e.preventDefault()
                handleConfirmarExclusao()
              }}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs h-9 font-semibold"
            >
              {excluindo ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Excluindo...
                </>
              ) : (
                'Sim, excluir usuário'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
