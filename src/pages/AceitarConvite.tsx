import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Lock,
  User,
  Mail,
  ArrowRight,
  Loader2,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Shield,
  KeyRound,
  Check,
} from 'lucide-react'
import { InfolegisLogo } from '@/components/InfolegisLogo'
import { useToast } from '@/hooks/use-toast'
import { invitesService } from '@/services/invites'
import type { ConvitePublicoInfo } from '@/types/usuarios'
import { formatarDataHora } from '@/types/financeiro'

export default function AceitarConvite() {
  const { token } = useParams<{ token: string }>()
  const { toast } = useToast()

  const [loading, setLoading] = useState(true)
  const [conviteInfo, setConviteInfo] = useState<ConvitePublicoInfo | null>(null)
  const [erroConvite, setErroConvite] = useState<string | null>(null)

  // Formulário de cadastro com código de segurança
  const [codigoSeguranca, setCodigoSeguranca] = useState('')
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sucessoCriacao, setSucessoCriacao] = useState(false)
  const [usuarioCadastradoNome, setUsuarioCadastradoNome] = useState('')
  const [loginGerado, setLoginGerado] = useState('')
  const [perfilAtribuido, setPerfilAtribuido] = useState('')

  useEffect(() => {
    if (!token) {
      setErroConvite('Token de convite não fornecido na URL.')
      setLoading(false)
      return
    }

    const carregarConvite = async () => {
      setLoading(true)
      try {
        const info = await invitesService.obterInfoPublica(token)
        setConviteInfo(info)
        // Se o convite já trouxer o e-mail cadastrado pelo admin, pré-preencher
        if (info.email) {
          setEmail(info.email)
        }
      } catch (err: unknown) {
        const error = err as { message?: string }
        setErroConvite(error?.message || 'Convite inválido ou não encontrado.')
      } finally {
        setLoading(false)
      }
    }

    carregarConvite()
  }, [token])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!token) return

    const codigoLimpo = codigoSeguranca.trim().toUpperCase()
    const emailLimpo = email.trim().toLowerCase()
    const nomeLimpo = nome.trim()

    if (!codigoLimpo) {
      toast({
        title: 'Código obrigatório',
        description: 'Informe o código de segurança recebido no convite.',
        variant: 'destructive',
      })
      return
    }

    if (!nomeLimpo) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe seu nome completo para identificação no sistema.',
        variant: 'destructive',
      })
      return
    }

    if (!emailLimpo || !emailLimpo.includes('@') || !emailLimpo.includes('.')) {
      toast({
        title: 'E-mail inválido',
        description: 'Por favor, informe um endereço de e-mail válido.',
        variant: 'destructive',
      })
      return
    }

    // Se o convite já tinha um e-mail fixado, validar antes do submit
    if (conviteInfo?.email && conviteInfo.email.toLowerCase() !== emailLimpo) {
      toast({
        title: 'E-mail não confere',
        description: 'Este e-mail não corresponde ao convite enviado.',
        variant: 'destructive',
      })
      return
    }

    if (senha.length < 6) {
      toast({
        title: 'Senha muito curta',
        description: 'A senha deve conter pelo menos 6 caracteres.',
        variant: 'destructive',
      })
      return
    }

    if (senha !== confirmarSenha) {
      toast({
        title: 'Senhas não coincidem',
        description: 'A confirmação de senha deve ser idêntica à senha informada.',
        variant: 'destructive',
      })
      return
    }

    setSubmitting(true)
    try {
      const res = await invitesService.aceitar({
        token,
        securityCode: codigoLimpo,
        email: emailLimpo,
        name: nomeLimpo,
        password: senha,
      })

      setUsuarioCadastradoNome(res.name || nomeLimpo)
      setLoginGerado(res.email || emailLimpo)
      setPerfilAtribuido(res.role || conviteInfo?.role || 'Operador')
      setSucessoCriacao(true)

      toast({
        title: 'Acesso ativado com sucesso!',
        description: 'Seu login foi criado e você já pode entrar no sistema.',
      })
    } catch (err: unknown) {
      const error = err as { message?: string }
      let msg = error?.message || 'Verifique o código de segurança e o e-mail informado.'
      // Proteção adicional no frontend contra mensagens de exceção bruta do runtime JS
      if (
        msg.includes('Cannot read property') ||
        msg.includes('undefined') ||
        msg.includes('null')
      ) {
        msg =
          'Ocorreu uma instabilidade ao validar seus dados. Por favor, tente novamente em alguns instantes.'
      }

      toast({
        title: 'Não foi possível ativar seu acesso',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  // Contagem de áreas visíveis caso seja Operador com permissões granulares
  const totalAreasPermitidas = (() => {
    if (!conviteInfo?.permissoes) return null
    return Object.values(conviteInfo.permissoes).filter((p) => p.consultar).length
  })()

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-lg animate-fade-in-up">
        {/* Logo Infolegis Oficial */}
        <div className="flex flex-col items-center mb-6 text-center">
          <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-md shadow-[#1F3864]/5 mb-3">
            <InfolegisLogo variant="vertical" className="h-24 sm:h-28 w-auto" />
          </div>
          <p className="text-xs text-slate-500 font-medium">
            Sistema Financeiro Infolegis &bull; Sidrolândia - MS
          </p>
        </div>

        {/* Estado 1: Carregando validação do token */}
        {loading && (
          <Card className="border-[#E5E9F0] shadow-sm bg-white rounded-xl p-8 text-center">
            <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-700">Verificando link de convite...</h3>
            <p className="text-xs text-slate-400 mt-1">
              Aguarde enquanto validamos as permissões de acesso.
            </p>
          </Card>
        )}

        {/* Estado 2: Erro ou Convite Não Encontrado */}
        {!loading && erroConvite && (
          <Card className="border-rose-200 shadow-sm bg-white rounded-xl overflow-hidden">
            <div className="h-2 bg-rose-500" />
            <CardHeader className="text-center pt-6 pb-4">
              <div className="h-12 w-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-3">
                <XCircle className="h-7 w-7" />
              </div>
              <CardTitle className="text-lg font-bold text-slate-800">
                Convite Inválido ou Inexistente
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 max-w-sm mx-auto">
                {erroConvite}
              </CardDescription>
            </CardHeader>
            <CardFooter className="flex flex-col gap-2 pt-2 pb-6">
              <p className="text-[11px] text-slate-400 text-center">
                Solicite ao administrador da Infolegis um novo link de convite.
              </p>
              <Link to="/login" className="w-full">
                <Button variant="outline" className="w-full text-xs h-9 text-slate-700">
                  Ir para Tela de Login
                </Button>
              </Link>
            </CardFooter>
          </Card>
        )}

        {/* Estado 3: Convite Encontrado mas Não é Pendente (Já usado, revogado ou expirado) */}
        {!loading && !erroConvite && conviteInfo && !conviteInfo.is_valid && !sucessoCriacao && (
          <Card className="border-[#E5E9F0] shadow-sm bg-white rounded-xl overflow-hidden">
            <div
              className={`h-2 ${
                conviteInfo.status === 'aceito'
                  ? 'bg-emerald-500'
                  : conviteInfo.status === 'vencido'
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
              }`}
            />
            <CardHeader className="text-center pt-6 pb-4">
              <div
                className={`h-12 w-12 rounded-full flex items-center justify-center mx-auto mb-3 ${
                  conviteInfo.status === 'aceito'
                    ? 'bg-emerald-50 text-emerald-600'
                    : conviteInfo.status === 'vencido'
                      ? 'bg-amber-50 text-amber-600'
                      : 'bg-rose-50 text-rose-600'
                }`}
              >
                {conviteInfo.status === 'aceito' ? (
                  <CheckCircle2 className="h-7 w-7" />
                ) : conviteInfo.status === 'vencido' ? (
                  <Clock className="h-7 w-7" />
                ) : (
                  <AlertTriangle className="h-7 w-7" />
                )}
              </div>

              <CardTitle className="text-lg font-bold text-slate-800">
                {conviteInfo.status === 'aceito' && 'Convite Já Utilizado'}
                {conviteInfo.status === 'vencido' && 'Convite Expirado'}
                {conviteInfo.status === 'revogado' && 'Convite Revogado'}
              </CardTitle>

              <CardDescription className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed mt-2">
                {conviteInfo.status === 'aceito' &&
                  'Este link de convite já foi utilizado anteriormente para a criação de um acesso no sistema. Por segurança, links são de uso único.'}
                {conviteInfo.status === 'vencido' &&
                  `O prazo de validade deste convite expirou em ${conviteInfo.expires_at ? formatarDataHora(conviteInfo.expires_at) : 'data anterior'}. Solicite um novo link ao administrador.`}
                {conviteInfo.status === 'revogado' &&
                  'Este convite foi cancelado/revogado pela equipe de administração da Infolegis.'}
              </CardDescription>
            </CardHeader>

            <CardFooter className="flex flex-col gap-2 pt-2 pb-6">
              <Link to="/login" className="w-full">
                <Button className="w-full bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9 font-semibold">
                  Acessar com Minha Conta Existente
                </Button>
              </Link>
            </CardFooter>
          </Card>
        )}

        {/* Estado 4: CADASTRO CONCLUÍDO COM SUCESSO -> ACESSO IMEDIATAMENTE ATIVO */}
        {sucessoCriacao && (
          <Card className="border-emerald-200 shadow-sm bg-white rounded-xl overflow-hidden animate-fade-in">
            <div className="h-2 bg-emerald-500" />
            <CardHeader className="text-center pt-6 pb-4">
              <div className="h-14 w-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3 border border-emerald-200">
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
              </div>

              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[11px] font-semibold mx-auto mb-2">
                Acesso Criado e Ativado
              </Badge>

              <CardTitle className="text-lg font-bold text-slate-800">
                Bem-vindo(a), {usuarioCadastradoNome}!
              </CardTitle>

              <CardDescription className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed mt-2">
                Seu cadastro foi validado com sucesso e sua conta já está ativa no Sistema
                Financeiro Infolegis.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3 pt-0">
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Perfil de acesso:</span>
                  <Badge
                    variant="outline"
                    className="font-semibold text-[#0F4C81] bg-blue-50 border-blue-200"
                  >
                    {perfilAtribuido}
                  </Badge>
                </div>
                {loginGerado && (
                  <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-slate-200/60">
                    <span className="text-slate-500">E-mail de login:</span>
                    <span className="font-mono font-semibold text-[#0F4C81] truncate max-w-[240px]">
                      {loginGerado}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-slate-200/60">
                  <span className="text-slate-500">Situação da conta:</span>
                  <span className="font-semibold text-emerald-700 flex items-center gap-1">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Ativa para acesso imediato
                  </span>
                </div>
              </div>
            </CardContent>

            <CardFooter className="flex flex-col gap-2 pt-2 pb-6">
              <Link to="/login" className="w-full">
                <Button className="w-full bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9 font-semibold">
                  Fazer Login Agora &rarr;
                </Button>
              </Link>
            </CardFooter>
          </Card>
        )}

        {/* Estado 5: Convite Válido e Pendente -> FORMULÁRIO COM CÓDIGO + E-MAIL + NOME + SENHA */}
        {!loading && !erroConvite && conviteInfo && conviteInfo.is_valid && !sucessoCriacao && (
          <Card className="border-[#E5E9F0] shadow-sm bg-white rounded-xl overflow-hidden">
            <div className="h-2 bg-[#0F4C81]" />

            <CardHeader className="space-y-1.5 pb-4">
              <div className="flex items-center justify-between">
                <Badge className="bg-[#0F4C81]/10 text-[#0F4C81] border border-[#0F4C81]/20 text-[10px] font-semibold">
                  Convite Oficial de Acesso
                </Badge>
                <span className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Expira em {formatarDataHora(conviteInfo.expires_at)}
                </span>
              </div>

              <CardTitle className="text-lg font-bold text-slate-800">
                Ativar seu Acesso no Infolegis
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Informe o código de segurança recebido, confirme seus dados e crie sua senha de
                acesso.
              </CardDescription>

              {/* Box demonstrativo do perfil */}
              <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 text-[11px]">Perfil atribuído:</span>
                  <Badge
                    variant="outline"
                    className={
                      conviteInfo.role === 'Administrador'
                        ? 'bg-blue-50 text-[#0F4C81] border-blue-200 font-semibold'
                        : 'bg-slate-100 text-slate-700 border-slate-300'
                    }
                  >
                    {conviteInfo.role === 'Administrador' ? (
                      <ShieldCheck className="h-3 w-3 mr-1 text-[#0F4C81]" />
                    ) : (
                      <Shield className="h-3 w-3 mr-1 text-slate-500" />
                    )}
                    {conviteInfo.role}
                  </Badge>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200/60">
                  <span>Convidado por:</span>
                  <span className="font-semibold text-slate-700">
                    {conviteInfo.criado_por_nome || 'Administração Infolegis'}
                  </span>
                </div>

                {conviteInfo.role === 'Operador' && totalAreasPermitidas !== null && (
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Áreas liberadas:</span>
                    <span className="font-semibold text-[#0F4C81]">
                      {totalAreasPermitidas} tela(s) do sistema
                    </span>
                  </div>
                )}
              </div>
            </CardHeader>

            <form onSubmit={handleSubmit}>
              <CardContent className="space-y-3.5 pt-0">
                {/* Código de Segurança */}
                <div className="space-y-1.5 p-3 bg-emerald-50/50 rounded-lg border border-emerald-200">
                  <Label
                    htmlFor="codigo"
                    className="text-xs font-bold text-emerald-900 flex items-center gap-1.5"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-emerald-700" />
                    Código de Segurança *
                  </Label>
                  <Input
                    id="codigo"
                    type="text"
                    placeholder="Ex.: 481920 ou 7X9K3P"
                    value={codigoSeguranca}
                    onChange={(e) => setCodigoSeguranca(e.target.value.toUpperCase())}
                    className="font-mono text-center tracking-widest text-base font-bold bg-white border-emerald-300 text-[#0F4C81] h-10 uppercase"
                    maxLength={10}
                    required
                  />
                  <p className="text-[10.5px] text-emerald-800">
                    Insira o código de 6 dígitos que você recebeu por e-mail ou WhatsApp.
                  </p>
                </div>

                {/* E-mail de Acesso (fixado/pré-preenchido se convite possuir, editável para conferência) */}
                <div className="space-y-1.5">
                  <Label
                    htmlFor="email"
                    className="text-xs font-semibold text-slate-700 flex items-center justify-between"
                  >
                    <span>E-mail do Convite *</span>
                    {conviteInfo.email && (
                      <span className="text-[10px] text-[#0F4C81] font-normal">
                        (Vinculado ao convite)
                      </span>
                    )}
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="seu.email@exemplo.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9 bg-slate-50/50 border-[#E5E9F0] text-xs font-mono"
                      required
                    />
                  </div>
                  <p className="text-[10.5px] text-slate-400">
                    Deve corresponder ao e-mail para o qual o convite foi emitido.
                  </p>
                </div>

                {/* Nome Completo */}
                <div className="space-y-1.5">
                  <Label htmlFor="nome" className="text-xs font-semibold text-slate-700">
                    Nome Completo *
                  </Label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="nome"
                      type="text"
                      placeholder="Ex.: Mariana Fernandes de Souza"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      className="pl-9 bg-slate-50/50 border-[#E5E9F0] text-xs"
                      required
                    />
                  </div>
                  <p className="text-[10.5px] text-slate-400">
                    Como você será identificado nas telas e relatórios do sistema.
                  </p>
                </div>

                {/* Senha e Confirmação de Senha */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <Label htmlFor="senha" className="text-xs font-semibold text-slate-700">
                      Criar Senha *
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <Input
                        id="senha"
                        type="password"
                        placeholder="Mínimo 6 dígitos"
                        value={senha}
                        onChange={(e) => setSenha(e.target.value)}
                        className="pl-9 bg-slate-50/50 border-[#E5E9F0] text-xs"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="confirmarSenha"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Confirmar Senha *
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <Input
                        id="confirmarSenha"
                        type="password"
                        placeholder="Repita a senha"
                        value={confirmarSenha}
                        onChange={(e) => setConfirmarSenha(e.target.value)}
                        className="pl-9 bg-slate-50/50 border-[#E5E9F0] text-xs"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-lg text-[11px] text-blue-900 flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#0F4C81] shrink-0 mt-0.5" />
                  <span>
                    Ao validar o código e o e-mail, seu acesso será criado diretamente e você já
                    poderá utilizar o sistema com o perfil <strong>{conviteInfo.role}</strong>.
                  </span>
                </div>
              </CardContent>

              <CardFooter className="flex flex-col gap-3 pt-2 pb-6">
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-10 font-semibold shadow-sm transition-all"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Validando código e ativando conta...
                    </>
                  ) : (
                    <>
                      Ativar Minha Conta
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>

                <p className="text-center text-[11px] text-slate-400">
                  Convite de uso único com expiração em {formatarDataHora(conviteInfo.expires_at)}.
                </p>
              </CardFooter>
            </form>
          </Card>
        )}
      </div>
    </div>
  )
}
