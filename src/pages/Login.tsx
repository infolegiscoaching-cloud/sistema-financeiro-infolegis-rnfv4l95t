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
import { Lock, Mail, ArrowRight, Loader2 } from 'lucide-react'
import { InfolegisLogo } from '@/components/InfolegisLogo'
import { useToast } from '@/hooks/use-toast'

export default function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !senha) {
      toast({
        title: 'Campos obrigatórios',
        description: 'Por favor, informe e-mail e senha.',
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    try {
      await login(email, senha)
      toast({
        title: 'Bem-vindo de volta!',
        description: 'Login efetuado com sucesso.',
      })
      navigate('/')
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro de autenticação',
        description: error?.message || 'E-mail ou senha inválidos. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md animate-fade-in-up">
        {/* Logo Infolegis Oficial: solta, sem quadrado/borda/fundo delimitado, bem visível e destacada */}
        <div className="flex flex-col items-center mb-6 text-center">
          <InfolegisLogo
            variant="horizontal"
            className="h-20 sm:h-24 w-auto max-w-[340px] drop-shadow-xs select-none"
          />
          <p className="text-xs text-slate-500 font-medium mt-3 tracking-wide">
            Sistema de Gestão Financeira Corporativa
          </p>
        </div>

        <Card className="border-[#E5E9F0] shadow-sm bg-white rounded-xl">
          <CardHeader className="space-y-1 pb-4">
            <CardTitle className="text-xl font-bold text-slate-800">Acesse sua conta</CardTitle>
            <CardDescription className="text-slate-500">
              Digite seu e-mail e senha cadastrados para entrar
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-xs font-semibold text-slate-700">
                  E-mail corporativo / Usuário
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="email"
                    type="text"
                    placeholder="seu.email@infolegis.com.br ou usuário"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-9 bg-slate-50/50 border-[#E5E9F0] focus-visible:ring-[#0F4C81]"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="senha" className="text-xs font-semibold text-slate-700">
                    Senha
                  </Label>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="senha"
                    type="password"
                    placeholder="••••••••"
                    autoComplete="current-password"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    className="pl-9 bg-slate-50/50 border-[#E5E9F0] focus-visible:ring-[#0F4C81]"
                    required
                  />
                </div>
              </div>
            </CardContent>

            <CardFooter className="flex flex-col gap-3 pt-2">
              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium shadow-sm transition-all h-10"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Entrando...
                  </>
                ) : (
                  <>
                    Entrar no Sistema
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>

              <p className="text-center text-xs text-slate-500 mt-2">
                Não possui conta ainda?{' '}
                <Link to="/cadastro" className="text-[#0F4C81] font-semibold hover:underline">
                  Criar conta
                </Link>
              </p>
            </CardFooter>
          </form>
        </Card>

        <p className="text-center text-xs text-slate-400 mt-8">
          Infolegis &copy; {new Date().getFullYear()} — Todos os direitos reservados
        </p>
      </div>
    </div>
  )
}
