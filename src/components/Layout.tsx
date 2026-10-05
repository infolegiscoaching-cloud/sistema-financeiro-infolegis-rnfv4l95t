import { useState, useEffect, useMemo } from 'react'
import { Outlet, NavLink, useNavigate, useLocation, Link } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import {
  Compass,
  LayoutDashboard,
  ArrowDownCircle,
  ArrowUpCircle,
  Landmark,
  Users,
  GraduationCap,
  UserPlus,
  AlertTriangle,
  Truck,
  PieChart,
  Scale,
  LogOut,
  Menu,
  X,
  Bell,
  Calendar,
  UserCheck,
  Handshake,
  Percent,
  Coins,
  Wallet,
  FileText,
  Settings,
  Sparkles,
  Clock,
  ArrowRight,
  UploadCloud,
  Award,
  Zap,
  Megaphone,
  Smartphone,
} from 'lucide-react'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { InfolegisLogo } from '@/components/InfolegisLogo'
import { InfolegisChatAssistant } from '@/components/InfolegisChatAssistant'
import { devedoresService } from '@/services/devedores'
import { cobrancasHistoricoService } from '@/services/cobrancasHistorico'
import { analisarDevedorComIA } from '@/services/iaCobranca'
import { useRealtime } from '@/hooks/use-realtime'
import { formatarMoeda, type Devedor, type CobrancaHistoricoItem } from '@/types/financeiro'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

import type { AreaSistemaId } from '@/types/usuarios'

interface NavItemDef {
  name: string
  path: string
  icon: React.ComponentType<{ className?: string }>
  areaId: AreaSistemaId
  adminOnly?: boolean
}

const navItems: NavItemDef[] = [
  {
    name: 'Dashboard Executivo',
    path: '/',
    icon: LayoutDashboard,
    areaId: 'dashboard',
    adminOnly: true,
  },
  {
    name: 'Painel Financeiro',
    path: '/painel',
    icon: Compass,
    areaId: 'painel',
  },
  {
    name: 'Contas a Pagar',
    path: '/contas-pagar',
    icon: ArrowDownCircle,
    areaId: 'contas-pagar',
  },
  {
    name: 'Contas a Receber',
    path: '/contas-receber',
    icon: ArrowUpCircle,
    areaId: 'contas-receber',
  },
  {
    name: 'Devedores e Cobranças',
    path: '/devedores',
    icon: Users,
    areaId: 'devedores',
  },
  {
    name: 'Régua de Cobrança',
    path: '/regua-cobranca',
    icon: Megaphone,
    areaId: 'devedores',
  },
  {
    name: 'Instâncias WhatsApp',
    path: '/instancias-whatsapp',
    // Ícone de dispositivo celular para gerenciamento de conexões WhatsApp / Evolution API
    icon: Smartphone,
    areaId: 'configuracoes',
    adminOnly: true,
  },
  {
    name: 'Renegociações',
    path: '/renegociacoes',
    icon: Handshake,
    areaId: 'renegociacoes',
  },
  {
    name: 'Relat. por Turma',
    path: '/relatorio-turma',
    icon: GraduationCap,
    areaId: 'relatorio-turma',
  },
  {
    name: 'Turmas (Cursos)',
    path: '/turmas',
    icon: GraduationCap,
    areaId: 'turmas',
  },
  {
    name: 'Alunos & Matrículas',
    path: '/alunos',
    icon: UserPlus,
    areaId: 'alunos',
  },
  {
    name: 'Contas & Caixa',
    path: '/contas',
    icon: Landmark,
    areaId: 'contas',
  },
  {
    name: 'Conciliação',
    path: '/conciliacao',
    icon: Scale,
    areaId: 'conciliacao',
  },
  {
    name: 'Clientes e Empresas',
    path: '/clientes',
    icon: Users,
    areaId: 'clientes',
  },
  {
    name: 'Fornecedores',
    path: '/fornecedores',
    icon: Truck,
    areaId: 'fornecedores',
  },
  {
    name: 'Colaboradores',
    path: '/colaboradores',
    icon: UserCheck,
    areaId: 'colaboradores',
  },
  {
    name: 'Vales & Adiantamentos',
    path: '/vales',
    icon: Wallet,
    areaId: 'vales',
  },
  {
    name: 'Comissões',
    path: '/comissoes',
    icon: Percent,
    areaId: 'comissoes',
  },
  {
    name: 'Relat. Comissões',
    path: '/relatorio-comissoes',
    icon: FileText,
    areaId: 'relatorio-comissoes',
  },
  {
    name: 'PLR',
    path: '/plr',
    icon: Coins,
    areaId: 'plr',
  },
  {
    name: 'Recibos',
    path: '/recibos',
    icon: FileText,
    areaId: 'recibos',
  },
  {
    name: 'Relatórios',
    path: '/relatorios',
    icon: PieChart,
    areaId: 'relatorios',
  },
  {
    name: 'Prestação de Contas',
    path: '/prestacao-contas',
    icon: Handshake,
    areaId: 'prestacao-contas',
  },
  {
    name: 'Importar Dados',
    path: '/importar-dados',
    icon: UploadCloud,
    areaId: 'importar-dados',
  },
  {
    name: 'Gestão por Operador',
    path: '/gestao-operadores',
    icon: Award,
    areaId: 'gestao-operadores',
    adminOnly: true,
  },
  {
    name: 'Configurações',
    path: '/configuracoes',
    icon: Settings,
    areaId: 'configuracoes',
    adminOnly: true,
  },
]

export default function Layout() {
  const { user, logout, isAdmin, role, canAccessArea } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { selectedMonth, setSelectedMonth, options } = useMonthFilter()
  const { emitente } = useConfiguracoes()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Itens de navegação filtrados com base no perfil e permissões reais
  const visibleNavItems = useMemo(() => {
    return navItems.filter((item) => {
      if (item.adminOnly && !isAdmin) return false
      return canAccessArea(item.areaId)
    })
  }, [isAdmin, canAccessArea])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  // Título da página atual
  const getPageTitle = () => {
    const current = navItems.find((item) => item.path === location.pathname)
    return current ? current.name : 'Painel Financeiro'
  }

  // Carrega devedores e histórico para o Sino de Notificações / Alertas Diários
  const [devedores, setDevedores] = useState<Devedor[]>([])
  const [historicoCobrancas, setHistoricoCobrancas] = useState<CobrancaHistoricoItem[]>([])

  const carregarAlertasHeader = async () => {
    try {
      const [devs, hist] = await Promise.all([
        devedoresService.listar(),
        cobrancasHistoricoService.listar({ limit: 100 }),
      ])
      setDevedores(devs)
      setHistoricoCobrancas(hist)
    } catch {
      // silencioso no header
    }
  }

  useEffect(() => {
    carregarAlertasHeader()
  }, [])

  useRealtime<Devedor>('devedores', () => carregarAlertasHeader())
  useRealtime<CobrancaHistoricoItem>('cobrancas_historico', () => carregarAlertasHeader())

  const devedoresParaCobrarHoje = useMemo(() => {
    const hojeIso = new Date().toISOString().slice(0, 10)
    return devedores
      .filter((d) => {
        if (d.status === 'Pago/Quitado' || Number(d.valor_em_aberto || 0) <= 0) return false
        const estaAtrasado =
          d.status === 'Em atraso' ||
          (d.data_vencimento && d.data_vencimento.slice(0, 10) < hojeIso)
        if (!estaAtrasado) return false
        const histDev = historicoCobrancas.filter((h) => h.devedor === d.id)
        const sugestao = analisarDevedorComIA(d, histDev, historicoCobrancas)
        return sugestao.deveCobrarHoje
      })
      .slice(0, 5)
  }, [devedores, historicoCobrancas])

  const userInitial = user?.name ? user.name.charAt(0).toUpperCase() : 'U'
  const userName = user?.name || 'Administrador'
  const userEmail = user?.email || 'admin@infolegis.com.br'

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex flex-col font-sans text-slate-800 antialiased">
      <div className="flex flex-1">
        {/* SIDEBAR DESKTOP */}
        <aside className="hidden lg:flex lg:w-64 flex-col bg-white border-r border-[#E5E9F0] fixed inset-y-0 z-30">
          {/* Logo Brand Oficial Infolegis - integrada sem tarja ou fundo retangular */}
          <div className="h-16 w-full flex items-center justify-center px-4 border-b border-[#E5E9F0] bg-white">
            <InfolegisLogo
              variant="sidebar"
              className="max-h-12 h-11 w-auto max-w-[210px] object-contain"
            />
          </div>

          {/* Navigation Items */}
          <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
            <div className="px-3 pb-2 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Navegação Principal
            </div>
            {visibleNavItems.map((item) => {
              const Icon = item.icon
              const isActive = location.pathname === item.path
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all duration-200',
                      isActive
                        ? 'bg-[#0F4C81] text-white shadow-sm shadow-[#0F4C81]/20 font-semibold'
                        : 'text-slate-600 hover:text-[#0F4C81] hover:bg-slate-100/70',
                    )
                  }
                >
                  <Icon className={cn('h-4 w-4', isActive ? 'text-white' : 'text-slate-500')} />
                  <span>{item.name}</span>
                </NavLink>
              )
            })}
          </nav>

          {/* User Profile Footer */}
          <div className="p-4 border-t border-[#E5E9F0] bg-slate-50/50">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar className="h-9 w-9 border border-[#E5E9F0] bg-[#0F4C81] text-white">
                  <AvatarFallback className="bg-[#0F4C81] text-white font-bold text-xs">
                    {userInitial}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-semibold text-slate-800 truncate">{userName}</p>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[9px] px-1 py-0 h-4 font-semibold',
                        isAdmin
                          ? 'bg-blue-50 text-[#0F4C81] border-blue-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200',
                      )}
                    >
                      {role}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">{userEmail}</p>
                </div>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="w-full text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-100 mt-2 flex items-center justify-center gap-2 h-8"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair do Sistema
            </Button>
          </div>
        </aside>

        {/* MOBILE DRAWER */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm transition-opacity"
              onClick={() => setMobileMenuOpen(false)}
            />
            {/* Drawer */}
            <div className="relative flex-1 flex flex-col max-w-xs w-full bg-white border-r border-[#E5E9F0]">
              <div className="h-16 flex items-center justify-between px-4 border-b border-[#E5E9F0] relative bg-white">
                <div className="flex items-center justify-start flex-1 h-full pr-10">
                  <InfolegisLogo
                    variant="horizontal"
                    className="max-h-12 h-11 w-auto max-w-[200px] object-contain"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setMobileMenuOpen(false)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:bg-slate-100/80 shrink-0 z-10"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all',
                          isActive
                            ? 'bg-[#0F4C81] text-white font-semibold'
                            : 'text-slate-600 hover:bg-slate-100',
                        )
                      }
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.name}</span>
                    </NavLink>
                  )
                })}
              </nav>

              <div className="p-4 border-t border-[#E5E9F0] bg-slate-50">
                <div className="flex items-center gap-2.5 mb-3">
                  <Avatar className="h-9 w-9 border border-[#E5E9F0]">
                    <AvatarFallback className="bg-[#0F4C81] text-white font-bold text-xs">
                      {userInitial}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-semibold text-slate-800 truncate">{userName}</p>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[9px] px-1 py-0 h-4 font-semibold',
                          isAdmin
                            ? 'bg-blue-50 text-[#0F4C81] border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200',
                        )}
                      >
                        {role}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">{userEmail}</p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleLogout}
                  className="w-full text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-100"
                >
                  <LogOut className="h-3.5 w-3.5 mr-2" />
                  Sair
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* MAIN WRAPPER (Shifted for desktop sidebar) */}
        <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
          {/* HEADER FIXO */}
          <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#E5E9F0] px-4 sm:px-8 flex items-center justify-between shadow-xs">
            {/* Esquerda: Menu hambúrguer (mobile) + Título da Página */}
            <div className="flex items-center gap-3 min-w-0">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden text-slate-600 hover:bg-slate-100"
                aria-label="Abrir menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
              <div className="flex items-center gap-3 min-w-0">
                <div className="lg:hidden shrink-0">
                  <InfolegisLogo
                    variant="horizontal"
                    className="h-9 max-h-10 w-auto max-w-[140px]"
                  />
                </div>
                <div className="min-w-0">
                  <h1 className="text-base sm:text-xl font-bold text-[#1F3864] truncate">
                    {getPageTitle()}
                  </h1>
                  <p className="hidden sm:block text-xs text-slate-400 truncate">
                    {emitente.nomeFantasia} &bull; {emitente.razaoSocial} &bull; CNPJ{' '}
                    {emitente.cnpj}
                  </p>
                </div>
              </div>
            </div>

            {/* Direita: Seletor de Mês + Notificações + Avatar */}
            <div className="flex items-center gap-3">
              {/* Seletor de mês */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-[#E5E9F0] rounded-lg px-2.5 py-1">
                <Calendar className="h-4 w-4 text-[#0F4C81]" />
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger className="border-0 bg-transparent h-7 p-0 focus:ring-0 text-xs font-semibold text-slate-700 w-[140px] sm:w-[160px] shadow-none">
                    <SelectValue placeholder="Selecione o mês" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-[#E5E9F0]">
                    {options.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} className="text-xs">
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Sino de Notificações com Alertas Diários de Cobrança Inteligente */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="relative text-slate-500 hover:text-[#0F4C81] hover:bg-slate-100 h-9 w-9 rounded-lg"
                    aria-label="Notificações"
                  >
                    <Bell className="h-4 w-4" />
                    {devedoresParaCobrarHoje.length > 0 ? (
                      <span className="absolute -top-1 -right-1 h-5 w-5 bg-rose-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-white animate-pulse">
                        {devedoresParaCobrarHoje.length}
                      </span>
                    ) : (
                      <span className="absolute top-2 right-2 h-2 w-2 bg-[#00A3A1] rounded-full ring-2 ring-white" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-80 bg-white border-[#E5E9F0] p-2 shadow-lg"
                >
                  <div className="flex items-center justify-between px-2 py-1">
                    <DropdownMenuLabel className="text-xs font-bold text-slate-800 p-0 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#00A3A1]" />
                      Cobrança Inteligente & Alertas
                    </DropdownMenuLabel>
                    {devedoresParaCobrarHoje.length > 0 && (
                      <Badge className="bg-rose-500 text-white text-[9px] px-1.5 py-0 font-bold">
                        {devedoresParaCobrarHoje.length} hoje
                      </Badge>
                    )}
                  </div>
                  <DropdownMenuSeparator />

                  {devedoresParaCobrarHoje.length > 0 ? (
                    <div className="py-1 px-1 space-y-2">
                      <p className="text-[11px] text-slate-500 font-medium px-1">
                        Devedores que precisam de contato hoje por ordem de prioridade:
                      </p>
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {devedoresParaCobrarHoje.map((d) => (
                          <Link
                            key={d.id}
                            to="/devedores?tab=inteligente"
                            className="block p-2 rounded-md bg-slate-50 hover:bg-teal-50/60 border border-slate-200 transition-colors"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-slate-800 truncate">{d.nome}</span>
                              <span className="font-bold text-rose-600 ml-2 shrink-0">
                                {formatarMoeda(d.valor_em_aberto)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-500 mt-0.5">
                              <span>
                                {d.setor} &bull; {d.tipo}
                              </span>
                              <span className="text-[#00A3A1] font-semibold">
                                Agir agora &rarr;
                              </span>
                            </div>
                          </Link>
                        ))}
                      </div>

                      <div className="pt-1 border-t border-slate-100">
                        <Link
                          to="/devedores?tab=inteligente"
                          className="text-xs text-[#0F4C81] hover:underline font-bold flex items-center justify-center gap-1 py-1"
                        >
                          Ver fila inteligente completa
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <div className="py-4 px-2 text-center text-xs text-slate-500 space-y-1">
                      <p className="font-semibold text-slate-700">Tudo em dia!</p>
                      <p className="text-[11px] text-slate-400">
                        Nenhum devedor com pendência de cobrança prioritária para hoje.
                      </p>
                    </div>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
              {/* Avatar Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center focus:outline-none ring-offset-2 focus:ring-2 focus:ring-[#0F4C81] rounded-full">
                    <Avatar className="h-8 w-8 border border-[#E5E9F0] bg-[#0F4C81] text-white">
                      <AvatarFallback className="bg-[#0F4C81] text-white font-bold text-xs">
                        {userInitial}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 bg-white border-[#E5E9F0]">
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-semibold text-slate-800">{userName}</p>
                      <p className="text-xs text-slate-400 truncate">{userEmail}</p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleLogout}
                    className="text-rose-600 focus:bg-rose-50 text-xs cursor-pointer"
                  >
                    <LogOut className="mr-2 h-3.5 w-3.5" />
                    <span>Sair da conta</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          {/* MAIN CONTENT */}
          <main className="flex-1 p-4 sm:p-6 w-full min-w-0">
            <Outlet />
          </main>

          {/* CHAT SECRETÁRIA INFOLEGIS (IA NATIVA COM VOZ E TEXTO) */}
          <InfolegisChatAssistant />

          {/* FOOTER */}
          <footer className="bg-white border-t border-[#E5E9F0] py-4 px-6 text-center text-xs text-slate-400">
            <p>
              {emitente.nomeFantasia} &bull; {emitente.razaoSocial} &bull; CNPJ {emitente.cnpj}{' '}
              &bull; {emitente.cidadeUf} &bull; &copy; {new Date().getFullYear()}
            </p>
          </footer>
        </div>
      </div>
    </div>
  )
}
