import { useState } from 'react'
import type { UserRole, PermissoesUsuario, AreaSistemaId, AcaoPermissao } from '@/types/usuarios'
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
import { Badge } from '@/components/ui/badge'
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
  ShieldCheck,
  UserCheck,
  ShieldAlert,
  KeyRound,
  SlidersHorizontal,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { usersService, type CriarUsuarioInput } from '@/services/users'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'

interface NovoUsuarioModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function NovoUsuarioModal({ open, onOpenChange, onSuccess }: NovoUsuarioModalProps) {
  const { toast } = useToast()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [role, setRole] = useState<UserRole>('Operador')
  const [ativo, setAtivo] = useState(true)
  const [personalizarPermissoes, setPersonalizarPermissoes] = useState(false)
  const [permissoes, setPermissoes] = useState<PermissoesUsuario>(getPermissoesPadrao('Operador'))
  const [salvando, setSalvando] = useState(false)
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  const isFormDirty = Boolean(
    nome.trim() || email.trim() || senha || role !== 'Operador' || !ativo || personalizarPermissoes,
  )

  const resetForm = () => {
    setNome('')
    setEmail('')
    setSenha('')
    setRole('Operador')
    setAtivo(true)
    setPersonalizarPermissoes(false)
    setPermissoes(getPermissoesPadrao('Operador'))
    setConfirmarDescarteAberto(false)
  }

  const handleTentarFechar = () => {
    if (isFormDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      onOpenChange(false)
    }
  }

  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole)
    if (!personalizarPermissoes) {
      setPermissoes(getPermissoesPadrao(newRole))
    }
  }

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

  const toggleTodaArea = (areaId: AreaSistemaId, habilitar: boolean) => {
    setPermissoes((prev) => ({
      ...prev,
      [areaId]: {
        consultar: habilitar,
        cadastrar: habilitar,
        editar: habilitar,
        excluir: habilitar,
      },
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nome.trim() || !email.trim() || !senha) {
      toast({
        title: 'Campos obrigatórios',
        description: 'Preencha o nome, e-mail e senha inicial do usuário.',
        variant: 'destructive',
      })
      return
    }

    if (senha.length < 6) {
      toast({
        title: 'Senha muito curta',
        description: 'A senha inicial deve ter no mínimo 6 caracteres.',
        variant: 'destructive',
      })
      return
    }

    setSalvando(true)
    try {
      const input: CriarUsuarioInput = {
        name: nome.trim(),
        email: email.trim().toLowerCase(),
        password: senha,
        role,
        ativo,
        permissoes: role === 'Administrador' ? undefined : permissoes,
      }

      await usersService.criar(input)

      toast({
        title: 'Usuário cadastrado com sucesso!',
        description: `${nome} já pode acessar o sistema com o e-mail e senha cadastrados.`,
      })

      // Reset
      setNome('')
      setEmail('')
      setSenha('')
      setRole('Operador')
      setAtivo(true)
      setPersonalizarPermissoes(false)
      setPermissoes(getPermissoesPadrao('Operador'))

      onOpenChange(false)
      onSuccess()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao cadastrar usuário',
        description: error?.message || 'Falha ao salvar usuário no banco de dados.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <>
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          resetForm()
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
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-800">
                  Cadastrar Novo Usuário
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Defina o nome, e-mail de acesso corporativo, senha inicial e permissões.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            {/* Dados Principais */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-semibold text-slate-700">Nome Completo *</Label>
                <Input
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: Mariana Fernandes"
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
                  placeholder="mariana@infolegis.com.br"
                  className="text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Senha Inicial *</Label>
                <div className="relative">
                  <Input
                    type="password"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="text-xs pr-8"
                    required
                  />
                  <KeyRound className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-3" />
                </div>
              </div>
            </div>

            {/* Perfil e Status Ativo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Perfil de Acesso *</Label>
                <Select value={role} onValueChange={(val) => handleRoleChange(val as UserRole)}>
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
                  <Switch checked={ativo} onCheckedChange={setAtivo} />
                </div>
              </div>
            </div>

            {/* Limites de Acesso Individuais por Área */}
            {role === 'Operador' && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[#0F4C81]" />
                      Limites de Acesso Individuais por Área
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Defina individualmente quais telas ele pode ver e quais ações pode realizar
                      (consultar, cadastrar, editar, excluir).
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPersonalizarPermissoes(!personalizarPermissoes)}
                    className="text-xs h-7"
                  >
                    {personalizarPermissoes ? 'Usar padrão do Operador' : 'Personalizar limites'}
                  </Button>
                </div>

                {personalizarPermissoes && (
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
                )}
              </div>
            )}

            {role === 'Administrador' && (
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-blue-900 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#0F4C81] shrink-0" />
                <span>
                  Usuários com perfil <strong>Administrador</strong> têm acesso total irrestrito a
                  todas as áreas, relatórios, configurações e gestão de usuários.
                </span>
              </div>
            )}

            <DialogFooter className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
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
                  'Cadastrar Usuário'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
