import { useState, useEffect } from 'react'
import type {
  UserSystemRecord,
  UserRole,
  PermissoesUsuario,
  AreaSistemaId,
  AcaoPermissao,
} from '@/types/usuarios'
import { AREAS_SISTEMA, getPermissoesPadrao } from '@/types/usuarios'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Loader2,
  Edit3,
  KeyRound,
  AlertTriangle,
  SlidersHorizontal,
  ShieldCheck,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { usersService } from '@/services/users'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'

interface EditarUsuarioModalProps {
  usuario: UserSystemRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  totalAdminsAtivos: number
}

export function EditarUsuarioModal({
  usuario,
  open,
  onOpenChange,
  onSuccess,
  totalAdminsAtivos,
}: EditarUsuarioModalProps) {
  const { toast } = useToast()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<UserRole>('Operador')
  const [ativo, setAtivo] = useState(true)
  const [permissoes, setPermissoes] = useState<PermissoesUsuario>({})
  const [salvando, setSalvando] = useState(false)

  // Redefinição de senha
  const [redefinindoSenha, setRedefinindoSenha] = useState(false)
  const [novaSenha, setNovaSenha] = useState('')
  const [salvandoSenha, setSalvandoSenha] = useState(false)
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  const isFormDirty = Boolean(
    usuario &&
    (nome.trim() !== (usuario.name || '').trim() ||
      email.trim().toLowerCase() !== (usuario.email || '').trim().toLowerCase() ||
      role !== (usuario.role || 'Operador') ||
      ativo !== (usuario.ativo ?? true) ||
      Boolean(novaSenha)),
  )

  const handleTentarFechar = () => {
    if (isFormDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      onOpenChange(false)
    }
  }

  useEffect(() => {
    if (usuario) {
      setNome(usuario.name || '')
      setEmail(usuario.email || '')
      setRole((usuario.role as UserRole) || 'Operador')
      setAtivo(usuario.ativo !== undefined ? Boolean(usuario.ativo) : true)

      let currentPerms: PermissoesUsuario = {}
      if (usuario.permissoes) {
        if (typeof usuario.permissoes === 'string') {
          try {
            currentPerms = JSON.parse(usuario.permissoes)
          } catch {
            currentPerms = getPermissoesPadrao((usuario.role as UserRole) || 'Operador')
          }
        } else {
          currentPerms = usuario.permissoes as PermissoesUsuario
        }
      } else {
        currentPerms = getPermissoesPadrao((usuario.role as UserRole) || 'Operador')
      }
      setPermissoes(currentPerms)
      setNovaSenha('')
      setRedefinindoSenha(false)
    }
  }, [usuario, open])

  if (!usuario) return null

  // Validação: é o único administrador ativo?
  const isUltimoAdmin =
    usuario.role === 'Administrador' && usuario.ativo === true && totalAdminsAtivos <= 1

  const toggleAcao = (areaId: AreaSistemaId, acao: AcaoPermissao) => {
    setPermissoes((prev) => {
      const areaAtual = prev[areaId] || {
        consultar: false,
        cadastrar: false,
        editar: false,
        excluir: false,
      }
      return {
        ...prev,
        [areaId]: {
          ...areaAtual,
          [acao]: !areaAtual[acao],
        },
      }
    })
  }

  const handleSalvarDados = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!nome.trim() || !email.trim()) {
      toast({
        title: 'Campos obrigatórios',
        description: 'Informe o nome e o e-mail do usuário.',
        variant: 'destructive',
      })
      return
    }

    // Regra de segurança: Não permitir desativar ou rebaixar o último administrador ativo
    if (isUltimoAdmin && (role !== 'Administrador' || !ativo)) {
      toast({
        title: 'Operação não permitida',
        description:
          'O sistema deve manter ao menos um administrador ativo. Não é possível desativar ou alterar o perfil do único administrador.',
        variant: 'destructive',
      })
      return
    }

    setSalvando(true)
    try {
      await usersService.atualizar(usuario.id, {
        name: nome.trim(),
        email: email.trim().toLowerCase(),
        role,
        ativo,
        permissoes: role === 'Administrador' ? undefined : permissoes,
      })

      toast({
        title: 'Usuário atualizado com sucesso!',
        description: 'Os dados e limites de acesso foram salvos no sistema.',
      })

      onOpenChange(false)
      onSuccess()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao atualizar usuário',
        description: error?.message || 'Falha ao atualizar dados.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const handleRedefinirSenha = async () => {
    if (!novaSenha || novaSenha.length < 6) {
      toast({
        title: 'Senha inválida',
        description: 'A nova senha deve ter no mínimo 6 caracteres.',
        variant: 'destructive',
      })
      return
    }

    setSalvandoSenha(true)
    try {
      await usersService.redefinirSenha(usuario.id, novaSenha)
      toast({
        title: 'Senha redefinida com sucesso!',
        description: `Uma nova senha foi definida para ${usuario.email}.`,
      })
      setNovaSenha('')
      setRedefinindoSenha(false)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao redefinir senha',
        description: error?.message || 'Falha ao alterar senha.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoSenha(false)
    }
  }

  return (
    <>
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          setConfirmarDescarteAberto(false)
          onOpenChange(false)
        }}
        onCancel={() => setConfirmarDescarteAberto(false)}
      />

      <Dialog
        open={open}
        onOpenChange={(aberto) => {
          if (!aberto) {
            handleTentarFechar()
          } else {
            onOpenChange(true)
          }
        }}
      >
        <DialogContent
          className="max-w-2xl max-h-[90vh] overflow-y-auto"
          onPointerDownOutside={(e) => {
            if (isFormDirty) {
              e.preventDefault()
              handleTentarFechar()
            }
          }}
          onEscapeKeyDown={(e) => {
            if (isFormDirty) {
              e.preventDefault()
              handleTentarFechar()
            }
          }}
        >
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
                <Edit3 className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-800">
                  Editar Usuário: {usuario.name}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Altere informações cadastrais, status, perfil e limites granulares de acesso.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {isUltimoAdmin && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Atenção:</strong> Este é o <strong>único administrador ativo</strong> no
                sistema. Por regras de segurança, seu perfil não pode ser alterado para Operador nem
                seu acesso pode ser desativado.
              </span>
            </div>
          )}

          <form onSubmit={handleSalvarDados} className="space-y-4 pt-2">
            {/* Dados Pessoais */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Nome Completo *</Label>
                <Input
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">E-mail Corporativo *</Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="text-xs"
                  required
                />
              </div>
            </div>

            {/* Perfil e Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Perfil de Acesso *</Label>
                <Select
                  value={role}
                  disabled={isUltimoAdmin}
                  onValueChange={(val) => {
                    setRole(val as UserRole)
                    if (val === 'Administrador') {
                      setPermissoes(getPermissoesPadrao('Administrador'))
                    }
                  }}
                >
                  <SelectTrigger className="text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Operador">
                      <span className="font-semibold text-slate-700">Operador</span>
                      <span className="text-[10px] text-slate-400 block">
                        Usa o dia a dia; não acessa Configurações nem usuários
                      </span>
                    </SelectItem>
                    <SelectItem value="Administrador">
                      <span className="font-semibold text-[#0F4C81]">Administrador</span>
                      <span className="text-[10px] text-slate-400 block">
                        Acesso total, configurações e gestão de usuários
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col justify-center space-y-1.5 sm:pl-4">
                <Label className="text-xs font-semibold text-slate-700">Status da Conta</Label>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-600">
                    {ativo ? 'Usuário Ativo (Pode logar)' : 'Usuário Inativo (Acesso bloqueado)'}
                  </span>
                  <Switch checked={ativo} disabled={isUltimoAdmin} onCheckedChange={setAtivo} />
                </div>
              </div>
            </div>

            {/* Seção de Limites de Acesso Individuais */}
            {role === 'Operador' && (
              <div className="space-y-3 pt-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Limites de Acesso Individuais por Área
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Marque individualmente quais telas ele pode ver e quais ações pode realizar
                    (consultar, cadastrar, editar, excluir).
                  </p>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100 max-h-72 overflow-y-auto bg-white">
                  <div className="grid grid-cols-12 bg-slate-100 p-2 text-[11px] font-bold text-slate-600 sticky top-0 z-10">
                    <div className="col-span-5">Área / Tela do Sistema</div>
                    <div className="col-span-7 flex justify-between pr-2 text-center">
                      <span className="w-14">Ver</span>
                      <span className="w-14">Criar</span>
                      <span className="w-14">Editar</span>
                      <span className="w-14">Excluir</span>
                    </div>
                  </div>

                  {AREAS_SISTEMA.filter((a) => !a.apenasAdmin).map((area) => {
                    const p = permissoes[area.id] || {
                      consultar: false,
                      cadastrar: false,
                      editar: false,
                      excluir: false,
                    }
                    const temCadastrar = area.acoesDisponiveis.includes('cadastrar')
                    const temEditar = area.acoesDisponiveis.includes('editar')
                    const temExcluir = area.acoesDisponiveis.includes('excluir')

                    return (
                      <div
                        key={area.id}
                        className="grid grid-cols-12 p-2 text-xs items-center hover:bg-slate-50"
                      >
                        <div className="col-span-5 pr-2">
                          <p className="font-semibold text-slate-800">{area.nome}</p>
                          <p className="text-[10px] text-slate-400 truncate">{area.descricao}</p>
                        </div>
                        <div className="col-span-7 flex justify-between pr-2 items-center">
                          <div className="w-14 flex justify-center">
                            <Checkbox
                              checked={p.consultar}
                              onCheckedChange={() => toggleAcao(area.id, 'consultar')}
                            />
                          </div>
                          <div className="w-14 flex justify-center">
                            {temCadastrar ? (
                              <Checkbox
                                checked={p.cadastrar}
                                disabled={!p.consultar}
                                onCheckedChange={() => toggleAcao(area.id, 'cadastrar')}
                              />
                            ) : (
                              <span className="text-[10px] text-slate-300">-</span>
                            )}
                          </div>
                          <div className="w-14 flex justify-center">
                            {temEditar ? (
                              <Checkbox
                                checked={p.editar}
                                disabled={!p.consultar}
                                onCheckedChange={() => toggleAcao(area.id, 'editar')}
                              />
                            ) : (
                              <span className="text-[10px] text-slate-300">-</span>
                            )}
                          </div>
                          <div className="w-14 flex justify-center">
                            {temExcluir ? (
                              <Checkbox
                                checked={p.excluir}
                                disabled={!p.consultar}
                                onCheckedChange={() => toggleAcao(area.id, 'excluir')}
                              />
                            ) : (
                              <span className="text-[10px] text-slate-300">-</span>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {role === 'Administrador' && (
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-blue-900 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#0F4C81] shrink-0" />
                <span>
                  Usuários <strong>Administradores</strong> têm controle irrestrito a todas as
                  áreas, finanças, configurações e auditoria.
                </span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRedefinindoSenha(!redefinindoSenha)}
                className="text-xs h-9 text-[#0F4C81] border-[#0F4C81]/30 hover:bg-[#0F4C81]/5"
              >
                <KeyRound className="h-3.5 w-3.5 mr-1.5" />
                {redefinindoSenha ? 'Fechar Redefinição de Senha' : 'Redefinir Senha do Usuário'}
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleTentarFechar}
                  className="text-xs h-9"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={salvando}
                  className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9 font-semibold"
                >
                  {salvando ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    'Salvar Alterações'
                  )}
                </Button>
              </div>
            </div>
          </form>

          {/* Bloco Retrátil de Redefinição de Senha */}
          {redefinindoSenha && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3 mt-3 animate-fade-in">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#0F4C81]" />
                <h4 className="text-xs font-bold text-slate-800">
                  Redefinir Senha de {usuario.name}
                </h4>
              </div>
              <p className="text-[11px] text-slate-500">
                Digite uma nova senha com no mínimo 6 caracteres. O usuário poderá fazer login
                imediatamente com essa nova credencial.
              </p>
              <div className="flex items-center gap-3">
                <Input
                  type="password"
                  value={novaSenha}
                  onChange={(e) => setNovaSenha(e.target.value)}
                  placeholder="Digite a nova senha..."
                  className="text-xs bg-white"
                />
                <Button
                  type="button"
                  onClick={handleRedefinirSenha}
                  disabled={salvandoSenha || !novaSenha}
                  className="bg-[#1F3864] hover:bg-[#16294a] text-white text-xs h-9 font-semibold shrink-0"
                >
                  {salvandoSenha ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      Atualizando...
                    </>
                  ) : (
                    'Confirmar Nova Senha'
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
