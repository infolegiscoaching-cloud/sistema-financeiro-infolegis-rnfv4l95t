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
import { Lock, Mail, User, ArrowRight, Loader2 } from 'lucide-react'
import { InfolegisLogo } from '@/components/InfolegisLogo'
import { useToast } from '@/hooks/use-toast'

export default function Cadastro() {
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [loading, setLoading] = useState(false)
  const { signup } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!nome || !email || !senha) {
      toast({
        title: 'Campos obrigatórios',
        description: 'Por favor, preencha todos os campos.',
        variant: 'destructive',
      })
      return
    }

    if (senha.length < 8) {
      toast({
        title: 'Senha fraca',
        description: 'A senha deve conter pelo menos 8 caracteres.',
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

    setLoading(true)
    try {
      await signup(email, senha, nome)
      toast({
        title: 'Conta criada com sucesso!',
        description: 'Bem-vindo ao Sistema Financeiro Infolegis.',
      })
      navigate('/')
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao cadastrar',
        description: error?.message || 'Não foi possível criar sua conta. Verifique os dados.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md animate-fade-in-up">
        {/* Logo Infolegis Oficial */}
        <div className="flex flex-col items-center mb-8 text-center">
          <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-md shadow-[#1F3864]/5 mb-3">
            <InfolegisLogo variant="vertical" className="h-28 sm:h-32 w-auto" />
          </div>
          <p className="text-xs text-slate-500 font-medium">
            Cadastro de Novo Operador &bull; Sidrolândia - MS
          </p>
        </div>

        <Card className="border-[#E5E9F0] shadow-sm bg-white rounded-xl">
          <CardHeader className="space-y-1 pb-4">
            <CardTitle className="text-xl font-bold text-slate-800">Criar nova conta</CardTitle>
            <CardDescription className="text-slate-500">
              Cadastre seu usuário para ter acesso ao painel financeiro
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="nome" className="text-xs font-semibold text-slate-700">
                  Nome completo
                </Label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="nome"
                    type="text"
                    placeholder="Seu Nome"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="pl-9 bg-slate-50/50 border-[#E5E9F0] focus-visible:ring-[#0F4C81]"
                    required
                  />
                </div>
              </div>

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
                <Label htmlFor="senha" className="text-xs font-semibold text-slate-700">
                  Senha (mínimo 8 dígitos)
                </Label>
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

              <div className="space-y-2">
                <Label htmlFor="confirmarSenha" className="text-xs font-semibold text-slate-700">
                  Confirmar Senha
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="confirmarSenha"
                    type="password"
                    placeholder="••••••••"
                    value={confirmarSenha}
                    onChange={(e) => setConfirmarSenha(e.target.value)}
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
                className="w-full bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium shadow-sm transition-all"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Criando conta...
                  </>
                ) : (
                  <>
                    Cadastrar e Acessar
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>

              <p className="text-center text-xs text-slate-500 mt-2">
                Já possui uma conta?{' '}
                <Link to="/login" className="text-[#0F4C81] font-semibold hover:underline">
                  Fazer login
                </Link>
              </p>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  )
}
