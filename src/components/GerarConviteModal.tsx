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
  Sparkles,
  Mail,
  KeyRound,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import {
  invitesService,
  type CriarConviteInput,
  type CriarConviteResultado,
} from '@/services/invites'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'

interface GerarConviteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function GerarConviteModal({ open, onOpenChange, onSuccess }: GerarConviteModalProps) {
  const { toast } = useToast()

  // Form states
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<UserRole>('Operador')
  const [diasValidade, setDiasValidade] = useState<number>(7)
  const [personalizarPermissoes, setPersonalizarPermissoes] = useState(false)
  const [permissoes, setPermissoes] = useState<PermissoesUsuario>(getPermissoesPadrao('Operador'))
  const [salvando, setSalvando] = useState(false)

  // Resultado do convite gerado
  const [conviteGerado, setConviteGerado] = useState<CriarConviteResultado | null>(null)
  const [copiadoLink, setCopiadoLink] = useState(false)
  const [copiadoCodigo, setCopiadoCodigo] = useState(false)
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  const isFormDirty = Boolean(
    !conviteGerado &&
    (email.trim() || role !== 'Operador' || diasValidade !== 7 || personalizarPermissoes),
  )

  const handleTentarFechar = () => {
    if (isFormDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      handleResetFechar()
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

  const handleGerar = async (e: React.FormEvent) => {
    e.preventDefault()

    const emailLimpo = email.trim().toLowerCase()
    if (!emailLimpo || !emailLimpo.includes('@') || !emailLimpo.includes('.')) {
      toast({
        title: 'E-mail obrigatório',
        description: 'Informe um endereço de e-mail válido para enviar o convite.',
        variant: 'destructive',
      })
      return
    }

    setSalvando(true)
    try {
      const input: CriarConviteInput = {
        email: emailLimpo,
        role,
        diasValidade,
        permissoes: role === 'Administrador' ? undefined : permissoes,
      }

      const novoConvite = await invitesService.criar(input)
      setConviteGerado(novoConvite)

      if (novoConvite.email_enviado) {
        toast({
          title: 'Convite gerado e e-mail enviado!',
          description: `O e-mail com link e código de segurança foi enviado para ${emailLimpo}.`,
        })
      } else {
        toast({
          title: 'Convite gerado!',
          description:
            'O link e o código foram criados. Você também pode compartilhá-los via WhatsApp.',
        })
      }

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
      setCopiadoLink(true)
      toast({
        title: 'Link copiado!',
        description: 'Link de convite copiado para a área de transferência.',
      })
      setTimeout(() => setCopiadoLink(false), 2500)
    } catch {
      toast({
        title: 'Erro ao copiar',
        description: 'Copie manualmente o link exibido no campo.',
        variant: 'destructive',
      })
    }
  }

  const handleCopiarCodigo = async () => {
    if (!conviteGerado?.security_code) return

    try {
      await navigator.clipboard.writeText(conviteGerado.security_code)
      setCopiadoCodigo(true)
      toast({
        title: 'Código copiado!',
        description: `Código ${conviteGerado.security_code} copiado com sucesso.`,
      })
      setTimeout(() => setCopiadoCodigo(false), 2500)
    } catch {
      toast({
        title: 'Erro ao copiar código',
        description: 'Copie manualmente o código exibido.',
        variant: 'destructive',
      })
    }
  }

  const handleAbrirWhatsApp = () => {
    if (!conviteGerado) return
    const waUrl = invitesService.gerarLinkWhatsApp(
      conviteGerado.token,
      conviteGerado.role,
      conviteGerado.security_code,
      diasValidade,
    )
    window.open(waUrl, '_blank', 'noopener,noreferrer')
  }

  const handleResetFechar = () => {
    setConviteGerado(null)
    setCopiadoLink(false)
    setCopiadoCodigo(false)
    setEmail('')
    setRole('Operador')
    setDiasValidade(7)
    setPersonalizarPermissoes(false)
    setPermissoes(getPermissoesPadrao('Operador'))
    onOpenChange(false)
  }

  return (
    <>
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          setConfirmarDescarteAberto(false)
          handleResetFechar()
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
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-800">
                  {conviteGerado ? 'Convite Gerado com Sucesso' : 'Gerar Novo Link de Convite'}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  {conviteGerado
                    ? 'O convite foi registrado e o link com código de segurança está pronto.'
                    : 'Cadastre o e-mail, escolha o perfil e defina os limites de acesso do novo usuário.'}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* TELA DE SUCESSO: EXIBE O E-MAIL, CÓDIGO E LINK GERADOS */}
          {conviteGerado ? (
            <div className="space-y-4 pt-2 animate-fade-in">
              {/* Status do envio de e-mail */}
              {conviteGerado.email_enviado ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    E-mail enviado com sucesso para <strong>{conviteGerado.email}</strong> com as
                    instruções, o link e o código de segurança.
                  </span>
                </div>
              ) : (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2 text-xs text-amber-800">
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold">Convite criado no sistema.</p>
                    <p className="text-[11px] text-amber-700">
                      O envio automático por e-mail não pôde ser completado (
                      {conviteGerado.email_erro || 'serviço de e-mail não configurado'}). Utilize os
                      botões abaixo para enviar o link e o código diretamente por WhatsApp ou
                      copiá-los.
                    </p>
                  </div>
                </div>
              )}

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-2">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-[#0F4C81]" />
                    Dados do Convite Vinculado
                  </span>
                  <span className="text-[11px] text-slate-600">
                    Perfil: <strong className="text-[#0F4C81]">{conviteGerado.role}</strong> &bull;
                    Válido por {diasValidade} dias
                  </span>
                </div>

                {/* Destinatário */}
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-600">
                    E-mail do Destinatário
                  </Label>
                  <div className="text-xs font-mono font-semibold text-slate-800 bg-white p-2 rounded border border-slate-200">
                    {conviteGerado.email}
                  </div>
                </div>

                {/* Código de Segurança em Destaque */}
                {conviteGerado.security_code && (
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-slate-600">
                      Código de Segurança Único
                    </Label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-white border border-emerald-300 rounded-md p-2 flex items-center justify-between">
                        <span className="font-mono text-lg font-bold tracking-widest text-[#0F4C81]">
                          {conviteGerado.security_code}
                        </span>
                        <span className="text-[10px] text-emerald-700 font-medium">
                          Uso único &bull; Vinculado ao e-mail
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleCopiarCodigo}
                        size="sm"
                        className="h-10 text-xs shrink-0 border-slate-300"
                      >
                        {copiadoCodigo ? (
                          <>
                            <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 mr-1" />
                            Copiar Código
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )}

                {/* Campo com o link */}
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-600">Link de Acesso</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={invitesService.gerarUrlConvite(conviteGerado.token)}
                      className="text-xs font-mono bg-white border-slate-300 text-slate-700"
                    />
                    <Button
                      type="button"
                      onClick={handleCopiarLink}
                      size="sm"
                      className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9 px-3 shrink-0"
                    >
                      {copiadoLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 mr-1" />
                          Copiado!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 mr-1" />
                          Copiar Link
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 leading-relaxed pt-1">
                  Ao abrir o link, a pessoa informará este código de segurança, o e-mail cadastrado,
                  seu nome completo e sua senha. O acesso será criado e ativado imediatamente.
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
                  Enviar Link + Código via WhatsApp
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
              {/* Campo E-mail do Destinatário — Primeira coisa */}
              <div className="space-y-1.5 p-3 bg-blue-50/50 rounded-lg border border-blue-200">
                <Label
                  htmlFor="convite-email"
                  className="text-xs font-bold text-[#0F4C81] flex items-center gap-1.5"
                >
                  <Mail className="h-3.5 w-3.5" />
                  E-mail do Convidado *
                </Label>
                <Input
                  id="convite-email"
                  type="email"
                  placeholder="Ex.: novo.colaborador@infolegis.com.br"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="text-xs bg-white border-blue-200 focus-visible:ring-[#0F4C81]"
                  required
                />
                <p className="text-[11px] text-slate-500">
                  O convite e o código de segurança serão vinculados a este e-mail para validação
                  automática no cadastro.
                </p>
              </div>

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
                          Usa o dia a dia; limites personalizáveis por tela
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
                              <p className="text-[10px] text-slate-400 truncate">
                                {area.descricao}
                              </p>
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
                    O convidado terá perfil <strong>Administrador</strong> com acesso pleno a todas
                    as funções, cadastros, relatórios e configurações.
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
                      Gerando e Enviando...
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
    </>
  )
}
