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
import { Building2, Lock, Mail, ArrowRight, Loader2 } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

export default function Login() {
  const [email, setEmail] = useState('infolegis.coaching@gmail.com')
  const [senha, setSenha] = useState('Skip@Pass')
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
    <div className="min-h-screen bg-[#F5F7FB] flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md animate-fade-in-up">
        {/* Logo Infolegis */}
        <div className="flex flex-col items-center mb-8 text-center">
          <div className="h-16 w-16 rounded-2xl bg-[#0F4C81] flex items-center justify-center text-white shadow-lg shadow-[#0F4C81]/20 mb-3">
            <Building2 className="h-9 w-9 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F4C81]">INFOLEGIS</h1>
          <p className="text-sm text-slate-500 font-medium">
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
                  E-mail corporativo
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="seu.email@infolegis.com.br"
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
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    className="pl-9 bg-slate-50/50 border-[#E5E9F0] focus-visible:ring-[#0F4C81]"
                    required
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-100 rounded-lg text-xs text-slate-500 flex flex-col gap-1">
                <span className="font-semibold text-slate-700">
                  Acesso de demonstração pré-configurado:
                </span>
                <span>
                  E-mail:{' '}
                  <code className="text-[#0F4C81] font-medium">infolegis.coaching@gmail.com</code>
                </span>
                <span>
                  Senha: <code className="text-[#0F4C81] font-medium">Skip@Pass</code>
                </span>
              </div>
            </CardContent>

            <CardFooter className="flex flex-col gap-3 pt-2">
              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium shadow-sm transition-all"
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
