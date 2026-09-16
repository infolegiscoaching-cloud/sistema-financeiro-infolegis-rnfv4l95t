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
  Link as LinkIcon,
  Copy,
  Send,
  Ban,
  Clock,
  Sparkles,
  ExternalLink,
  Mail,
  Calendar,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import { invitesService } from '@/services/invites'
import type { UserSystemRecord, UserInviteRecord } from '@/types/usuarios'
import { NovoUsuarioModal } from '@/components/NovoUsuarioModal'
import { EditarUsuarioModal } from '@/components/EditarUsuarioModal'
import { GerarConviteModal } from '@/components/GerarConviteModal'
import { formatarDataHora } from '@/types/financeiro'

export function GestaoUsuariosTab() {
  const { toast } = useToast()
  const { user: currentUser } = useAuth()
  const [usuarios, setUsuarios] = useState<UserSystemRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')

  // Sub-aba: "usuarios" ou "convites"
  const [subAba, setSubAba] = useState<'usuarios' | 'convites'>('usuarios')

  // Convites
  const [convites, setConvites] = useState<UserInviteRecord[]>([])
  const [loadingConvites, setLoadingConvites] = useState(false)
  const [buscaConvites, setBuscaConvites] = useState('')
  const [modalGerarConviteOpen, setModalGerarConviteOpen] = useState(false)
  const [conviteRevogando, setConviteRevogando] = useState<UserInviteRecord | null>(null)
  const [modalRevogarOpen, setModalRevogarOpen] = useState(false)
  const [revogando, setRevogando] = useState(false)
  const [copiandoId, setCopiandoId] = useState<string | null>(null)

  // Modais de Usuários
  const [modalNovoOpen, setModalNovoOpen] = useState(false)
  const [usuarioEditando, setUsuarioEditando] = useState<UserSystemRecord | null>(null)
  const [modalEditarOpen, setModalEditarOpen] = useState(false)

  // Confirmação de exclusão
  const [usuarioExcluindo, setUsuarioExcluindo] = useState<UserSystemRecord | null>(null)
  const [modalExcluirOpen, setModalExcluirOpen] = useState(false)
  const [excluindo, setExcluindo] = useState(false)

  // Liberação / rejeição de solicitações pendentes
  const [liberandoId, setLiberandoId] = useState<string | null>(null)
  const [recusandoId, setRecusandoId] = useState<string | null>(null)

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

  const carregarConvites = async () => {
    setLoadingConvites(true)
    try {
      const list = await invitesService.listar()
      setConvites(list)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao carregar convites',
        description: error?.message || 'Falha ao buscar convites no banco.',
        variant: 'destructive',
      })
    } finally {
      setLoadingConvites(false)
    }
  }

  const carregarTudo = async () => {
    await Promise.all([carregarUsuarios(), carregarConvites()])
  }

  useEffect(() => {
    carregarTudo()
  }, [])

  // Total de administradores ativos
  const totalAdminsAtivos = useMemo(() => {
    return usuarios.filter((u) => u.role === 'Administrador' && u.ativo !== false).length
  }, [usuarios])

  // Usuários com solicitação de acesso pendente (criados via link de convite)
  const solicitacoesPendentes = useMemo(() => {
    return usuarios.filter((u) => Boolean(u.aprovacao_pendente))
  }, [usuarios])

  // Usuários regulares (não pendentes de aprovação)
  const usuariosEfetivos = useMemo(() => {
    return usuarios.filter((u) => !u.aprovacao_pendente)
  }, [usuarios])

  // Filtro de pesquisa de usuários regulares
  const usuariosFiltrados = useMemo(() => {
    const termo = busca.toLowerCase().trim()
    if (!termo) return usuariosEfetivos
    return usuariosEfetivos.filter(
      (u) =>
        u.name?.toLowerCase().includes(termo) ||
        u.email?.toLowerCase().includes(termo) ||
        u.role?.toLowerCase().includes(termo),
    )
  }, [usuariosEfetivos, busca])

  // Processamento e filtro de convites (incluindo cálculo de vencimento)
  const convitesProcessados = useMemo(() => {
    return convites.map((c) => {
      let statusCalculado: 'pendente' | 'aceito' | 'revogado' | 'vencido' = c.status
      if (c.status === 'pendente' && c.expires_at) {
        const expTime = new Date(c.expires_at.replace(' ', 'T') + 'Z').getTime()
        if (expTime < Date.now()) {
          statusCalculado = 'vencido'
        }
      }
      return {
        ...c,
        statusCalculado,
      }
    })
  }, [convites])

  const convitesFiltrados = useMemo(() => {
    const termo = buscaConvites.toLowerCase().trim()
    if (!termo) return convitesProcessados
    return convitesProcessados.filter(
      (c) =>
        c.role?.toLowerCase().includes(termo) ||
        c.email?.toLowerCase().includes(termo) ||
        c.criado_por_nome?.toLowerCase().includes(termo) ||
        c.statusCalculado?.toLowerCase().includes(termo) ||
        c.token?.toLowerCase().includes(termo),
    )
  }, [convitesProcessados, buscaConvites])

  // Contadores de convites
  const totalConvitesPendentes = useMemo(() => {
    return convitesProcessados.filter((c) => c.statusCalculado === 'pendente').length
  }, [convitesProcessados])

  // Copiar link de convite
  const handleCopiarLinkConvite = async (convite: UserInviteRecord) => {
    const link = invitesService.gerarUrlConvite(convite.token)
    try {
      await navigator.clipboard.writeText(link)
      setCopiandoId(convite.id)
      toast({
        title: 'Link copiado!',
        description: 'Link de convite copiado para a área de transferência.',
      })
      setTimeout(() => setCopiandoId(null), 2000)
    } catch {
      toast({
        title: 'Erro ao copiar',
        description: 'Não foi possível copiar o link automaticamente.',
        variant: 'destructive',
      })
    }
  }

  // Abrir WhatsApp com link
  const handleAbrirWhatsApp = (convite: UserInviteRecord) => {
    const waUrl = invitesService.gerarLinkWhatsApp(convite.token, convite.role, convite.email)
    window.open(waUrl, '_blank', 'noopener,noreferrer')
  }

  // Revogar convite
  const handleConfirmarRevogacao = async () => {
    if (!conviteRevogando) return

    setRevogando(true)
    try {
      await invitesService.revogar(conviteRevogando.id)
      toast({
        title: 'Convite revogado!',
        description: 'O link foi cancelado e não poderá mais ser utilizado.',
      })
      setModalRevogarOpen(false)
      setConviteRevogando(null)
      await carregarConvites()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao revogar convite',
        description: error?.message || 'Falha ao revogar convite.',
        variant: 'destructive',
      })
    } finally {
      setRevogando(false)
    }
  }

  // Liberar acesso de solicitação pendente
  const handleLiberarAcesso = async (usuario: UserSystemRecord) => {
    setLiberandoId(usuario.id)
    try {
      await usersService.liberarAcesso(usuario.id)
      toast({
        title: 'Acesso Liberado!',
        description: `O acesso de ${usuario.name} foi ativado com perfil ${usuario.role || 'Operador'}.`,
      })
      await carregarUsuarios()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao liberar acesso',
        description: error?.message || 'Falha ao liberar acesso do usuário.',
        variant: 'destructive',
      })
    } finally {
      setLiberandoId(null)
    }
  }

  // Recusar / excluir solicitação pendente
  const handleRecusarSolicitacao = async (usuario: UserSystemRecord) => {
    setRecusandoId(usuario.id)
    try {
      await usersService.recusarSolicitacao(usuario.id)
      toast({
        title: 'Solicitação Recusada',
        description: `A solicitação de ${usuario.name} foi removida.`,
      })
      await carregarUsuarios()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao recusar solicitação',
        description: error?.message || 'Falha ao recusar solicitação.',
        variant: 'destructive',
      })
    } finally {
      setRecusandoId(null)
    }
  }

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
      {/* ALERTA DE SOLICITAÇÕES DE ACESSO PENDENTES (SE EXISTIREM) */}
      {solicitacoesPendentes.length > 0 && (
        <Card className="border-amber-300 bg-amber-50/70 shadow-sm overflow-hidden animate-fade-in">
          <div className="h-1.5 bg-amber-500" />
          <CardHeader className="pb-3 pt-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-sm font-bold text-amber-950 flex items-center gap-2">
                    Solicitações de Acesso Pendentes
                    <Badge className="bg-amber-600 hover:bg-amber-700 text-white text-[10px] px-2 py-0.5">
                      {solicitacoesPendentes.length} aguardando aprovação
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs text-amber-800/80">
                    Pessoas que concluíram o cadastro pelo link de convite. Libere o acesso para que
                    possam entrar no sistema.
                  </CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-0 pb-4">
            <div className="divide-y divide-amber-200/70 border border-amber-200/80 rounded-lg bg-white overflow-hidden">
              {solicitacoesPendentes.map((solic) => {
                const tokenCurto = solic.convite_origem_token
                  ? solic.convite_origem_token.substring(0, 8) + '...'
                  : 'Link de convite'
                const dataCadastro = solic.data_solicitacao || solic.created
                const perfil = solic.role || 'Operador'
                const isLiberando = liberandoId === solic.id
                const isRecusando = recusandoId === solic.id

                return (
                  <div
                    key={solic.id}
                    className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-amber-50/40 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-800 text-xs sm:text-sm">
                          {solic.name}
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            perfil === 'Administrador'
                              ? 'bg-blue-50 text-[#0F4C81] border-blue-200 font-semibold text-[10px]'
                              : 'bg-slate-50 text-slate-700 border-slate-300 text-[10px]'
                          }
                        >
                          {perfil === 'Administrador' ? (
                            <ShieldCheck className="h-3 w-3 mr-1 text-[#0F4C81]" />
                          ) : (
                            <Shield className="h-3 w-3 mr-1 text-slate-500" />
                          )}
                          Perfil: {perfil}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                        {solic.email && (
                          <span className="flex items-center gap-1">
                            <Mail className="h-3 w-3 text-[#0F4C81]" />
                            <strong className="text-slate-700">E-mail:</strong>
                            <span className="font-mono text-[#0F4C81] font-medium">
                              {solic.email}
                            </span>
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-slate-400" />
                          <strong className="text-slate-700">Data do cadastro:</strong>{' '}
                          <span className="text-slate-700">{formatarDataHora(dataCadastro)}</span>
                        </span>
                        <span>
                          <strong className="text-slate-500">Link usado:</strong>{' '}
                          <span className="font-mono text-slate-600">{tokenCurto}</span>
                          {solic.convite_origem_data && (
                            <span className="text-slate-400">
                              {' '}
                              (gerado em {formatarDataHora(solic.convite_origem_data)})
                            </span>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isLiberando || isRecusando}
                        onClick={() => handleRecusarSolicitacao(solic)}
                        className="border-rose-200 text-rose-600 hover:bg-rose-50 text-xs h-8"
                      >
                        {isRecusando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Recusar'}
                      </Button>

                      <Button
                        size="sm"
                        disabled={isLiberando || isRecusando}
                        onClick={() => handleLiberarAcesso(solic)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 font-semibold shadow-xs"
                      >
                        {isLiberando ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                            Liberando...
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                            Liberar acesso
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Sub-navegação: Usuários Ativos vs Links de Convite */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-[#E5E9F0]">
        <Tabs
          value={subAba}
          onValueChange={(v) => setSubAba(v as 'usuarios' | 'convites')}
          className="w-full sm:w-auto"
        >
          <TabsList className="bg-slate-100 p-1 h-9 rounded-lg">
            <TabsTrigger
              value="usuarios"
              className="text-xs font-semibold px-3 py-1.5 data-[state=active]:bg-white data-[state=active]:text-[#0F4C81] data-[state=active]:shadow-xs rounded-md gap-1.5"
            >
              <Users className="h-3.5 w-3.5" />
              Usuários Cadastrados ({usuariosEfetivos.length})
            </TabsTrigger>
            <TabsTrigger
              value="convites"
              className="text-xs font-semibold px-3 py-1.5 data-[state=active]:bg-white data-[state=active]:text-[#0F4C81] data-[state=active]:shadow-xs rounded-md gap-1.5"
            >
              <LinkIcon className="h-3.5 w-3.5" />
              Convites por Link ({convites.length})
              {totalConvitesPendentes > 0 && (
                <Badge className="bg-[#0F4C81] text-white text-[9px] px-1.5 py-0 h-4 ml-1">
                  {totalConvitesPendentes} pendente(s)
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Botões de Ação Direta */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={carregarTudo}
            disabled={loading || loadingConvites}
            className="text-xs h-9 text-slate-600 border-[#E5E9F0]"
          >
            <RotateCcw
              className={`h-3.5 w-3.5 mr-1.5 ${loading || loadingConvites ? 'animate-spin' : ''}`}
            />
            Atualizar
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setModalGerarConviteOpen(true)}
            className="border-[#0F4C81]/30 text-[#0F4C81] hover:bg-[#0F4C81]/5 text-xs h-9 font-semibold"
          >
            <LinkIcon className="h-3.5 w-3.5 mr-1.5" />
            Gerar Link de Convite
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
            Garantia de Continuidade do Acesso Administrativo e Convites Seguros
          </p>
          <p className="text-slate-600 leading-relaxed text-[11.5px]">
            O sistema monitora e impede automaticamente que o último administrador seja desativado
            ou excluído ({totalAdminsAtivos} administrador(es) ativo(s)). Você pode cadastrar
            usuários diretamente ou <strong>gerar links de convite</strong> com perfis e limites
            personalizados para envio via WhatsApp ou E-mail.
          </p>
        </div>
      </div>

      {/* SUB-ABA 1: TABELA DE USUÁRIOS */}
      {subAba === 'usuarios' && (
        <Card className="border-[#E5E9F0] bg-white shadow-xs overflow-hidden">
          <CardHeader className="pb-3 border-b border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-bold text-[#1F3864] flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#0F4C81]" />
                  Usuários Ativos e Cadastrados ({usuariosFiltrados.length})
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Lista de todos os operadores e administradores com acesso ao Infolegis
                </CardDescription>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                <Input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Pesquisar por nome, e-mail ou perfil..."
                  className="pl-8 text-xs h-8 bg-slate-50/50 border-[#E5E9F0]"
                />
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

                          <td className="py-3 px-4 text-slate-500">
                            {formatarDataHora(u.created)}
                          </td>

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
      )}

      {/* SUB-ABA 2: TABELA DE CONVITES POR LINK */}
      {subAba === 'convites' && (
        <Card className="border-[#E5E9F0] bg-white shadow-xs overflow-hidden">
          <CardHeader className="pb-3 border-b border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-bold text-[#1F3864] flex items-center gap-2">
                  <LinkIcon className="h-4 w-4 text-[#0F4C81]" />
                  Links de Convite Gerados ({convitesFiltrados.length})
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Links únicos enviados para novos membros criarem o próprio login
                </CardDescription>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative w-full sm:w-64">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <Input
                    value={buscaConvites}
                    onChange={(e) => setBuscaConvites(e.target.value)}
                    placeholder="Filtrar por perfil, status ou e-mail..."
                    className="pl-8 text-xs h-8 bg-slate-50/50 border-[#E5E9F0]"
                  />
                </div>

                <Button
                  size="sm"
                  onClick={() => setModalGerarConviteOpen(true)}
                  className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-8 font-semibold shrink-0"
                >
                  <LinkIcon className="h-3.5 w-3.5 mr-1.5" />
                  Gerar Convite
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {loadingConvites ? (
              <div className="flex flex-col items-center justify-center p-12">
                <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
                <p className="text-xs text-slate-500">Carregando links de convite...</p>
              </div>
            ) : convitesFiltrados.length === 0 ? (
              <div className="p-8 text-center">
                <LinkIcon className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-600">Nenhum convite encontrado</p>
                <p className="text-xs text-slate-400 mt-1">
                  Gere um novo link de convite para cadastrar novos membros com privilégios
                  definidos.
                </p>
                <Button
                  size="sm"
                  onClick={() => setModalGerarConviteOpen(true)}
                  className="mt-4 bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9 font-semibold"
                >
                  <LinkIcon className="h-3.5 w-3.5 mr-1.5" />
                  Gerar Primeiro Convite
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">Perfil Atribuído</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Destinatário</th>
                      <th className="py-3 px-4">Gerado Por</th>
                      <th className="py-3 px-4">Expiração</th>
                      <th className="py-3 px-4 text-right">Ações do Link</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {convitesFiltrados.map((c) => {
                      const isPendente = c.statusCalculado === 'pendente'
                      const isAceito = c.statusCalculado === 'aceito'
                      const isRevogado = c.statusCalculado === 'revogado'
                      const isVencido = c.statusCalculado === 'vencido'

                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <Badge
                                variant="outline"
                                className={
                                  c.role === 'Administrador'
                                    ? 'bg-blue-50 text-[#0F4C81] border-blue-200 font-semibold'
                                    : 'bg-slate-50 text-slate-700 border-slate-200'
                                }
                              >
                                {c.role === 'Administrador' ? (
                                  <ShieldCheck className="h-3 w-3 mr-1 text-[#0F4C81]" />
                                ) : (
                                  <Shield className="h-3 w-3 mr-1 text-slate-400" />
                                )}
                                {c.role}
                              </Badge>

                              <span className="text-[10px] font-mono text-slate-400">
                                {c.token.substring(0, 10)}...
                              </span>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            {isPendente && (
                              <Badge className="bg-amber-50 text-amber-700 border border-amber-200 font-semibold flex items-center w-fit gap-1 text-[11px]">
                                <Clock className="h-3 w-3 text-amber-600" />
                                Pendente
                              </Badge>
                            )}
                            {isAceito && (
                              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold flex items-center w-fit gap-1 text-[11px]">
                                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                Aceito
                              </Badge>
                            )}
                            {isRevogado && (
                              <Badge className="bg-rose-50 text-rose-700 border border-rose-200 font-semibold flex items-center w-fit gap-1 text-[11px]">
                                <Ban className="h-3 w-3 text-rose-600" />
                                Revogado
                              </Badge>
                            )}
                            {isVencido && (
                              <Badge className="bg-slate-100 text-slate-600 border border-slate-300 font-semibold flex items-center w-fit gap-1 text-[11px]">
                                <Clock className="h-3 w-3 text-slate-400" />
                                Vencido
                              </Badge>
                            )}
                          </td>

                          <td className="py-3 px-4">
                            {c.email ? (
                              <span className="font-mono text-slate-700">{c.email}</span>
                            ) : (
                              <span className="text-slate-400 italic">Qualquer e-mail</span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-slate-600">
                            <div>
                              <p className="font-medium text-slate-700">
                                {c.criado_por_nome || 'Admin'}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {formatarDataHora(c.created)}
                              </p>
                            </div>
                          </td>

                          <td className="py-3 px-4 text-slate-500">
                            {c.expires_at ? formatarDataHora(c.expires_at) : '-'}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Copiar Link */}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleCopiarLinkConvite(c)}
                                title="Copiar link do convite"
                                className="h-7 px-2 text-xs text-slate-600 hover:text-[#0F4C81] hover:bg-slate-100"
                              >
                                <Copy className="h-3.5 w-3.5 mr-1" />
                                {copiandoId === c.id ? 'Copiado!' : 'Copiar'}
                              </Button>

                              {/* WhatsApp */}
                              {isPendente && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleAbrirWhatsApp(c)}
                                  title="Enviar via WhatsApp"
                                  className="h-7 w-7 text-emerald-600 hover:bg-emerald-50"
                                >
                                  <Send className="h-3.5 w-3.5" />
                                </Button>
                              )}

                              {/* Revogar convite (apenas se pendente) */}
                              {isPendente && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => {
                                    setConviteRevogando(c)
                                    setModalRevogarOpen(true)
                                  }}
                                  title="Revogar / Cancelar convite"
                                  className="h-7 w-7 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </Button>
                              )}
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
      )}

      {/* Modais */}
      <NovoUsuarioModal
        open={modalNovoOpen}
        onOpenChange={setModalNovoOpen}
        onSuccess={carregarUsuarios}
      />

      <GerarConviteModal
        open={modalGerarConviteOpen}
        onOpenChange={setModalGerarConviteOpen}
        onSuccess={carregarConvites}
      />

      <EditarUsuarioModal
        usuario={usuarioEditando}
        open={modalEditarOpen}
        onOpenChange={setModalEditarOpen}
        onSuccess={carregarUsuarios}
        totalAdminsAtivos={totalAdminsAtivos}
      />

      {/* Confirmação de Exclusão de Usuário */}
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

      {/* Confirmação de Revogação de Convite */}
      <AlertDialog open={modalRevogarOpen} onOpenChange={setModalRevogarOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-rose-600 mb-1">
              <Ban className="h-5 w-5" />
              <AlertDialogTitle className="text-base font-bold">
                Revogar Link de Convite?
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-500 leading-relaxed">
              Deseja invalidar o link de convite para o perfil{' '}
              <strong className="text-slate-800">{conviteRevogando?.role}</strong>{' '}
              {conviteRevogando?.email && (
                <span>
                  (destinado a <strong>{conviteRevogando.email}</strong>)
                </span>
              )}
              ? Uma vez revogado, se alguém tentar utilizá-lo a página exibirá que o convite foi
              cancelado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revogando} className="text-xs h-9">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={revogando}
              onClick={(e) => {
                e.preventDefault()
                handleConfirmarRevogacao()
              }}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs h-9 font-semibold"
            >
              {revogando ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Revogando...
                </>
              ) : (
                'Sim, revogar convite'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
