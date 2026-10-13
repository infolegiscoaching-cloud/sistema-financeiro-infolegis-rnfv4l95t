import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Lock, Mail, ArrowRight, Loader2, AlertCircle, Eye, EyeOff } from 'lucide-react'
import { InfolegisLogo } from '@/components/InfolegisLogo'
import { useToast } from '@/hooks/use-toast'

export default function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const { login } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    const emailLimpo = email.trim()
    if (!emailLimpo || !senha) {
      const msg = 'Por favor, informe e-mail e senha para prosseguir.'
      setErrorMessage(msg)
      toast({
        title: 'Campos obrigatórios',
        description: msg,
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    try {
      await login(emailLimpo, senha)
      toast({
        title: 'Bem-vindo de volta!',
        description: 'Login efetuado com sucesso no SAFI.',
      })
      navigate('/')
    } catch (err: unknown) {
      const error = err as { message?: string }
      const msg = error?.message || 'E-mail ou senha inválidos. Tente novamente.'
      setErrorMessage(msg)
      toast({
        title: 'Erro de autenticação',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative min-h-screen w-full bg-[#0B0C11] text-[#F1F3F9] flex flex-col justify-between items-center p-4 sm:p-6 overflow-x-hidden selection:bg-[#D4AF37]/30 selection:text-[#F3E5AB]">
      {/* 1) Grid pattern sutil de baixíssimo contraste (estilo Linear / Vercel) */}
      <div
        className="pointer-events-none absolute inset-0 z-0 opacity-[0.035]"
        style={{
          backgroundImage: `
            linear-gradient(to right, #FFFFFF 1px, transparent 1px),
            linear-gradient(to bottom, #FFFFFF 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
        }}
        aria-hidden="true"
      />

      {/* 2) Brilho sutil ao fundo: radial dourado elegante (#D4AF37) centralizado atrás do card */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[520px] max-w-full rounded-full blur-3xl opacity-75 z-0"
        style={{
          background:
            'radial-gradient(circle, rgba(212, 175, 55, 0.08) 0%, rgba(212, 175, 55, 0.03) 45%, transparent 70%)',
        }}
        aria-hidden="true"
      />

      {/* 3) Segundo gradiente frio discreto (slate/azul marinho profundo) para profundidade visual */}
      <div
        className="pointer-events-none absolute top-[-10%] right-[-5%] w-[480px] h-[480px] rounded-full blur-[100px] opacity-40 z-0"
        style={{
          background: 'radial-gradient(circle, rgba(15, 76, 129, 0.15) 0%, transparent 70%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute bottom-[-10%] left-[-5%] w-[420px] h-[420px] rounded-full blur-[90px] opacity-35 z-0"
        style={{
          background: 'radial-gradient(circle, rgba(30, 41, 59, 0.25) 0%, transparent 70%)',
        }}
        aria-hidden="true"
      />

      {/* Espaçador flex superior para centralização visual simétrica */}
      <div className="w-full h-2 sm:h-6 shrink-0" />

      {/* Container principal centralizado e responsivo */}
      <div className="relative z-10 w-full max-w-[420px] mx-auto flex flex-col items-center">
        {/* Bloco 1: Logo Oficial + Subtítulo com entrada animada suave (delay 1) */}
        <header
          className="flex flex-col items-center mb-6 sm:mb-7 text-center select-none"
          style={{
            animation: 'loginFadeSlide 0.5s cubic-bezier(0.16, 1, 0.3, 1) both',
          }}
        >
          <div className="relative flex items-center justify-center py-1 px-3">
            <InfolegisLogo
              variant="horizontal"
              className="h-16 sm:h-20 w-auto max-w-[320px] sm:max-w-[360px] drop-shadow-[0_4px_16px_rgba(0,0,0,0.5)] select-none"
            />
          </div>
          <p className="text-xs sm:text-[13px] text-slate-400 font-medium mt-3 tracking-wide">
            Sistema de Gestão Financeira Corporativa
          </p>
        </header>

        {/* Bloco 2: Card de login no tema escuro #151821 com borda fina #222736 (delay 2) */}
        <Card
          className="w-full bg-[#151821] border border-[#222736] rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.55),0_1px_0_rgba(255,255,255,0.04)_inset] backdrop-blur-xs transition-shadow duration-200"
          style={{
            animation: 'loginFadeSlide 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.12s both',
          }}
        >
          <CardHeader className="space-y-1.5 px-6 pt-6 pb-4 sm:px-7 sm:pt-7">
            <CardTitle className="text-xl sm:text-2xl font-bold tracking-tight text-[#F1F3F9]">
              Acesse sua conta
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Digite seu e-mail e senha cadastrados para entrar
            </CardDescription>
          </CardHeader>

          <form onSubmit={handleSubmit} noValidate>
            <CardContent className="space-y-4 px-6 pb-2 sm:px-7">
              {/* Mensagem de erro escura coral translúcida com texto legível */}
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3 sm:p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs leading-relaxed animate-fade-in"
                >
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-semibold text-rose-300">Falha ao entrar</p>
                    <p className="mt-0.5 text-rose-200/90">{errorMessage}</p>
                  </div>
                </div>
              )}

              {/* Campo: E-mail corporativo / Usuário */}
              <div className="space-y-2">
                <Label
                  htmlFor="email"
                  className="text-xs font-semibold text-slate-300 tracking-wide"
                >
                  E-mail corporativo / Usuário
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 transition-colors" />
                  <Input
                    id="email"
                    type="text"
                    placeholder="seu.email@infolegis.com.br ou usuário"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (errorMessage) setErrorMessage(null)
                    }}
                    disabled={loading}
                    className="h-11 pl-10 pr-3 text-xs sm:text-sm bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 rounded-lg transition-all duration-200 focus-visible:border-[#D4AF37] focus-visible:ring-2 focus-visible:ring-[#D4AF37]/25 focus-visible:ring-offset-0 disabled:opacity-50"
                    required
                  />
                </div>
              </div>

              {/* Campo: Senha */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="senha"
                    className="text-xs font-semibold text-slate-300 tracking-wide"
                  >
                    Senha
                  </Label>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 transition-colors" />
                  <Input
                    id="senha"
                    type={mostrarSenha ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    value={senha}
                    onChange={(e) => {
                      setSenha(e.target.value)
                      if (errorMessage) setErrorMessage(null)
                    }}
                    disabled={loading}
                    className="h-11 pl-10 pr-10 text-xs sm:text-sm bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 rounded-lg transition-all duration-200 focus-visible:border-[#D4AF37] focus-visible:ring-2 focus-visible:ring-[#D4AF37]/25 focus-visible:ring-offset-0 disabled:opacity-50"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha((v) => !v)}
                    tabIndex={-1}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 transition-colors focus:outline-none"
                    aria-label={mostrarSenha ? 'Ocultar senha' : 'Exibir senha'}
                  >
                    {mostrarSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </CardContent>

            <CardFooter className="flex flex-col gap-3.5 px-6 pt-3 pb-6 sm:px-7 sm:pb-7">
              {/* Botão Dourado #D4AF37 oficial com contraste, hover brilhante e spinner */}
              <Button
                type="submit"
                disabled={loading}
                className="w-full h-11 text-xs sm:text-sm font-bold bg-[#D4AF37] hover:bg-[#E0BC45] active:bg-[#C49F2F] text-slate-950 rounded-lg shadow-[0_2px_12px_rgba(212,175,55,0.22)] hover:shadow-[0_4px_20px_rgba(212,175,55,0.38)] transition-all duration-200 border-none select-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-slate-950" />
                    <span>Entrando no Sistema...</span>
                  </>
                ) : (
                  <>
                    <span>Entrar no Sistema</span>
                    <ArrowRight className="ml-2 h-4 w-4 text-slate-950 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </Button>

              {/* Link Criar Conta */}
              <p className="text-center text-xs text-slate-400 mt-1 select-none">
                Não possui conta ainda?{' '}
                <Link
                  to="/cadastro"
                  className="text-[#D4AF37] font-semibold hover:text-[#F3E5AB] hover:underline transition-colors ml-0.5"
                >
                  Criar conta
                </Link>
              </p>
            </CardFooter>
          </form>
        </Card>
      </div>

      {/* Bloco 3: Rodapé discreto em cinza sobre fundo escuro */}
      <footer
        className="relative z-10 w-full text-center py-4 mt-4 select-none"
        style={{
          animation: 'loginFadeSlide 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.24s both',
        }}
      >
        <p className="text-[11px] sm:text-xs text-slate-500 font-normal tracking-wide">
          Infolegis &copy; {new Date().getFullYear()} — Todos os direitos reservados
        </p>
      </footer>

      {/* Keyframes de animação de entrada com suporte a prefers-reduced-motion */}
      <style>{`
        @keyframes loginFadeSlide {
          from {
            opacity: 0;
            transform: translateY(12px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          header, [role="region"], .w-full, footer {
            animation: none !important;
            transition: none !important;
          }
        }
      `}</style>
    </div>
  )
}
