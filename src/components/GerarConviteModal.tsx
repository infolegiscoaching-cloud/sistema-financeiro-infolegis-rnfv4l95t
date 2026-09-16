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
  Link as LinkIcon,
  Copy,
  SlidersHorizontal,
  Check,
  Send,
  Clock,
  Sparkles,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { invitesService, type CriarConviteInput } from '@/services/invites'
import type { UserInviteRecord } from '@/types/usuarios'

interface GerarConviteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function GerarConviteModal({ open, onOpenChange, onSuccess }: GerarConviteModalProps) {
  const { toast } = useToast()

  // Form states
  const [role, setRole] = useState<UserRole>('Operador')
  const [email, setEmail] = useState('')
  const [diasValidade, setDiasValidade] = useState<number>(7)
  const [personalizarPermissoes, setPersonalizarPermissoes] = useState(false)
  const [permissoes, setPermissoes] = useState<PermissoesUsuario>(getPermissoesPadrao('Operador'))
  const [salvando, setSalvando] = useState(false)

  // Resultado do convite gerado
  const [conviteGerado, setConviteGerado] = useState<UserInviteRecord | null>(null)
  const [copiado, setCopiado] = useState(false)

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

  const handleGerar = async (e: React.FormEvent) => {
    e.preventDefault()

    setSalvando(true)
    try {
      const input: CriarConviteInput = {
        role,
        email: email.trim() || undefined,
        diasValidade,
        permissoes: role === 'Administrador' ? undefined : permissoes,
      }

      const novoConvite = await invitesService.criar(input)
      setConviteGerado(novoConvite)

      toast({
        title: 'Link de convite gerado!',
        description: 'Copie o link abaixo ou compartilhe diretamente por WhatsApp.',
      })

      onSuccess()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao gerar convite',
        description: error?.message || 'Falha ao gerar convite no servidor.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const handleCopiarLink = async () => {
    if (!conviteGerado) return
    const link = invitesService.gerarUrlConvite(conviteGerado.token)

    try {
      await navigator.clipboard.writeText(link)
      setCopiado(true)
      toast({
        title: 'Link copiado!',
        description: 'Link de convite copiado para a área de transferência.',
      })
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      toast({
        title: 'Erro ao copiar',
        description: 'Copie manualmente o link exibido no campo.',
        variant: 'destructive',
      })
    }
  }

  const handleAbrirWhatsApp = () => {
    if (!conviteGerado) return
    const waUrl = invitesService.gerarLinkWhatsApp(
      conviteGerado.token,
      conviteGerado.role,
      conviteGerado.email,
    )
    window.open(waUrl, '_blank', 'noopener,noreferrer')
  }

  const handleResetFechar = () => {
    setConviteGerado(null)
    setCopiado(false)
    setEmail('')
    setRole('Operador')
    setDiasValidade(7)
    setPersonalizarPermissoes(false)
    setPermissoes(getPermissoesPadrao('Operador'))
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleResetFechar}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <LinkIcon className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-slate-800">
                {conviteGerado ? 'Convite Gerado com Sucesso' : 'Gerar Novo Link de Convite'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                {conviteGerado
                  ? 'Envie este link para a pessoa criar o próprio login com os privilégios escolhidos.'
                  : 'Escolha o perfil e os limites de acesso que serão aplicados automaticamente ao usuário.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* TELA DE SUCESSO: EXIBE O LINK GERADO */}
        {conviteGerado ? (
          <div className="space-y-4 pt-2 animate-fade-in">
            <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  Link Único Criado
                </span>
                <span className="text-[11px] text-emerald-700 font-medium">
                  Perfil: <strong>{conviteGerado.role}</strong> &bull; Válido por 7 dias
                </span>
              </div>

              {/* Campo com o link */}
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={invitesService.gerarUrlConvite(conviteGerado.token)}
                  className="text-xs font-mono bg-white border-emerald-300 text-slate-700"
                />
                <Button
                  type="button"
                  onClick={handleCopiarLink}
                  size="sm"
                  className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9 px-3 shrink-0"
                >
                  {copiado ? (
                    <>
                      <Check className="h-3.5 w-3.5 mr-1" />
                      Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 mr-1" />
                      Copiar
                    </>
                  )}
                </Button>
              </div>

              <p className="text-[11px] text-emerald-800 leading-relaxed">
                Quem abrir o link informará nome completo e criará a própria senha. O cadastro
                ficará pendente de aprovação manual do administrador em Configurações.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleAbrirWhatsApp}
                className="text-xs h-9 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
              >
                <Send className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
                Compartilhar via WhatsApp
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setConviteGerado(null)
                    setEmail('')
                  }}
                  className="text-xs h-9"
                >
                  Gerar Outro Convite
                </Button>
                <Button
                  type="button"
                  onClick={handleResetFechar}
                  className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9 font-semibold"
                >
                  Concluir
                </Button>
              </div>
            </div>
          </div>
        ) : (
          /* FORMULÁRIO DE GERAÇÃO */
          <form onSubmit={handleGerar} className="space-y-4 pt-2">
            {/* Perfil e Validade */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Perfil que o Usuário Terá *
                </Label>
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

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Validade do Link (Dias) *
                </Label>
                <Select
                  value={String(diasValidade)}
                  onValueChange={(val) => setDiasValidade(Number(val))}
                >
                  <SelectTrigger className="text-xs bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2">2 dias (Acesso rápido)</SelectItem>
                    <SelectItem value="7">7 dias (Padrão recomendado)</SelectItem>
                    <SelectItem value="15">15 dias</SelectItem>
                    <SelectItem value="30">30 dias</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* E-mail Opcional do Convidado */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                <span>E-mail do Convidado (Opcional)</span>
                <span className="text-[10px] text-slate-400 font-normal">Não obrigatório</span>
              </Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Opcional: deixe em branco para gerar link sem e-mail"
                className="text-xs bg-white"
              />
              <p className="text-[11px] text-slate-400">
                O link pode ser gerado livremente sem informar e-mail. A pessoa que abrir o link
                informará apenas nome completo e senha.
              </p>
            </div>
            {/* Matriz Granular de Acesso para Operador */}
            {role === 'Operador' && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[#0F4C81]" />
                      Limites de Acesso do Convidado
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Defina quais áreas ele poderá consultar, cadastrar, editar e excluir.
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
                  <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100 max-h-64 overflow-y-auto bg-white">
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
                  O convidado terá perfil <strong>Administrador</strong> com acesso pleno a todas as
                  funções, cadastros, relatórios e configurações.
                </span>
              </div>
            )}

            <DialogFooter className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetFechar}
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
                    Gerando Link...
                  </>
                ) : (
                  <>
                    <LinkIcon className="h-3.5 w-3.5 mr-1.5" />
                    Gerar Link de Convite
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
