import { useState, useEffect, useMemo } from 'react'
import { Outlet, NavLink, useNavigate, useLocation, Link } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import {
  LayoutDashboard,
  Compass,
  ArrowDownCircle,
  ArrowUpCircle,
  Landmark,
  Scale,
  FileSpreadsheet,
  PieChart,
  GraduationCap,
  Users,
  Megaphone,
  Handshake,
  UserCheck,
  Building2,
  Truck,
  Settings,
  LogOut,
  Menu,
  X,
  Bell,
  Calendar,
  Sparkles,
  ArrowRight,
  Shield,
  UploadCloud,
  Coins,
  Wallet,
  Receipt,
  Search,
  ClipboardCheck,
  ChevronsLeft,
  ChevronsRight,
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

const SIDEBAR_RECOLHIDA_KEY = 'safi-sidebar-recolhida'

interface NavItemDef {
  name: string
  path: string
  icon: React.ComponentType<{ className?: string }>
  areaId: AreaSistemaId
  adminOnly?: boolean
  badge?: string
}

interface NavSectionDef {
  title: string
  items: NavItemDef[]
}

/**
 * 4 Blocos de menu lateral solicitados:
 * 1. VISÃO GERAL: Dashboard Executivo, Painel Financeiro
 * 2. GESTÃO FINANCEIRA: Contas a Pagar, Contas a Receber, Saldos e Caixa PJ/PF, Conciliação, Prestação de Contas, Relatórios
 * 3. ALUNOS E COBRANÇA: Turmas, Alunos e Matrículas, Devedores, Régua de Cobrança, Renegociação
 * 4. CADASTROS: Clientes e Empresas, Fornecedores, Colaboradores, Configurações
 * (Mais itens existentes vinculados harmonicamente)
 */
const navSections: NavSectionDef[] = [
  {
    title: 'VISÃO GERAL',
    items: [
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
    ],
  },
  {
    title: 'GESTÃO FINANCEIRA',
    items: [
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
        name: 'Cobranças por Contratante',
        path: '/cobrancas-contratante',
        icon: UserCheck,
        areaId: 'cobrancas-contratante',
      },
      {
        name: 'Saldos e Caixa PJ/PF',
        path: '/contas',
        icon: Landmark,
        areaId: 'contas',
      },
      {
        name: 'Conciliação Bancária',
        path: '/conciliacao',
        icon: Scale,
        areaId: 'conciliacao',
      },
      {
        name: 'Prestação de Contas',
        path: '/prestacao-contas',
        icon: FileSpreadsheet,
        areaId: 'prestacao-contas',
      },
      {
        name: 'Relatórios Financeiros',
        path: '/relatorios',
        icon: PieChart,
        areaId: 'relatorios',
      },
      {
        name: 'Recibos Emitidos',
        path: '/recibos',
        icon: Receipt,
        areaId: 'recibos',
      },
      {
        name: 'Vales e Adiantamentos',
        path: '/vales',
        icon: Wallet,
        areaId: 'vales',
      },
      {
        name: 'Comissões',
        path: '/comissoes',
        icon: Coins,
        areaId: 'comissoes',
      },
    ],
  },
  {
    title: 'ALUNOS E COBRANÇA',
    items: [
      {
        name: 'Turmas (Cursos)',
        path: '/turmas',
        icon: GraduationCap,
        areaId: 'turmas',
      },
      {
        name: 'Alunos e Matrículas',
        path: '/alunos',
        icon: Users,
        areaId: 'alunos',
      },
      {
        name: 'Devedores e Inadimplência',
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
        name: 'Renegociações',
        path: '/renegociacoes',
        icon: Handshake,
        areaId: 'renegociacoes',
      },
      {
        name: 'Relatório por Turma',
        path: '/relatorio-turma',
        icon: GraduationCap,
        areaId: 'relatorio-turma',
      },
      {
        name: 'Relatório de Conferência',
        path: '/relatorio-conferencia',
        icon: ClipboardCheck,
        areaId: 'relatorio-conferencia',
      },
    ],
  },
  {
    title: 'CADASTROS',
    items: [
      {
        name: 'Clientes e Empresas',
        path: '/clientes',
        icon: Building2,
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
        name: 'Importar Dados',
        path: '/importar-dados',
        icon: UploadCloud,
        areaId: 'importar-dados',
      },
      {
        name: 'Configurações',
        path: '/configuracoes',
        icon: Settings,
        areaId: 'configuracoes',
        adminOnly: true,
      },
    ],
  },
]

export default function Layout() {
  const { user, logout, isAdmin, role, canAccessArea } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { selectedMonth, setSelectedMonth, options } = useMonthFilter()
  const { emitente } = useConfiguracoes()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Sidebar recolhida (modo compacto só com ícones) — preferência persistida
  const [sidebarRecolhida, setSidebarRecolhida] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_RECOLHIDA_KEY) === '1'
    } catch {
      return false
    }
  })

  const alternarSidebar = () => {
    setSidebarRecolhida((prev) => {
      const novo = !prev
      try {
        localStorage.setItem(SIDEBAR_RECOLHIDA_KEY, novo ? '1' : '0')
      } catch {
        // localStorage indisponível — segue sem persistir
      }
      return novo
    })
  }

  // Filtra itens de cada seção por permissão real
  const visibleSections = useMemo(() => {
    return navSections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => {
          if (item.adminOnly && !isAdmin) return false
          return canAccessArea(item.areaId)
        }),
      }))
      .filter((section) => section.items.length > 0)
  }, [isAdmin, canAccessArea])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  // Título da página atual
  const getPageTitle = () => {
    if (location.pathname === '/instancias-whatsapp') return 'Instâncias WhatsApp'
    if (location.pathname === '/gestao-operadores') return 'Gestão por Operador'
    if (location.pathname === '/plr') return 'PLR & Distribuição'
    if (location.pathname === '/relatorio-comissoes') return 'Relatório de Comissões'
    for (const section of navSections) {
      const found = section.items.find((item) => item.path === location.pathname)
      if (found) return found.name
    }
    return 'Painel Financeiro'
  }

  // Carrega devedores e histórico para o Sino de Notificações / Alertas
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
    <div className="min-h-screen bg-[#0B0C11] text-[#F1F3F9] flex flex-col font-sans antialiased selection:bg-[#D4AF37]/30 selection:text-[#F3E5AB]">
      <div className="flex flex-1">
        {/* SIDEBAR DESKTOP - Dark SaaS Linear / Vercel style */}
        <aside
          className={cn(
            'hidden lg:flex flex-col bg-[#0F1118] border-r border-[#222736] fixed inset-y-0 z-30 select-none transition-[width] duration-200 ease-in-out',
            sidebarRecolhida ? 'lg:w-[68px]' : 'lg:w-64',
          )}
        >
          {/* Logo Brand Oficial Infolegis + botão recolher/reabrir */}
          <div
            className={cn(
              'h-16 w-full flex items-center justify-between border-b border-[#222736] bg-[#0F1118]/80 backdrop-blur-md shrink-0',
              sidebarRecolhida ? 'px-2.5 flex-col gap-1 py-2 justify-center' : 'px-5',
            )}
          >
            {sidebarRecolhida ? (
              <>
                <Link to="/" className="flex items-center justify-center" title="Painel Financeiro">
                  <InfolegisLogo
                    variant="sidebar"
                    className="h-7 max-h-7 w-auto object-contain brightness-110 drop-shadow-[0_2px_8px_rgba(212,175,55,0.25)]"
                  />
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={alternarSidebar}
                  className="h-8 w-8 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#D4AF37] hover:bg-[#D4AF37]/20 hover:text-[#F3E5AB]"
                  title="Expandir menu"
                  aria-label="Expandir menu"
                >
                  <ChevronsRight className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <>
                <Link to="/" className="flex items-center gap-2.5 group">
                  <div className="h-8 flex items-center">
                    <InfolegisLogo
                      variant="sidebar"
                      className="h-8 max-h-8 w-auto object-contain brightness-110 drop-shadow-[0_2px_8px_rgba(212,175,55,0.25)]"
                    />
                  </div>
                </Link>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono tracking-widest text-[#D4AF37]/80 uppercase px-1.5 py-0.5 rounded border border-[#D4AF37]/30 bg-[#D4AF37]/10">
                    SAFI
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={alternarSidebar}
                    className="h-8 w-8 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#D4AF37] hover:bg-[#D4AF37]/20 hover:text-[#F3E5AB]"
                    title="Recolher menu"
                    aria-label="Recolher menu"
                  >
                    <ChevronsLeft className="h-4 w-4" />
                  </Button>
                </div>
              </>
            )}
          </div>

          {/* Navigation Sections com 4 blocos discretos */}
          <nav
            className={cn(
              'flex-1 py-4 space-y-6 overflow-y-auto scrollbar-thin',
              sidebarRecolhida ? 'px-2.5' : 'px-3',
            )}
          >
            {visibleSections.map((section) => (
              <div key={section.title} className="space-y-1.5">
                {sidebarRecolhida ? (
                  // Modo compacto: divisor dourado entre blocos, apenas ícones com tooltip
                  <div
                    className="pt-2 px-1 flex items-center"
                    title={section.title.charAt(0) + section.title.slice(1).toLowerCase()}
                  >
                    <span className="h-[1px] w-full bg-gradient-to-r from-[#D4AF37]/50 via-[#222736]/60 to-transparent" />
                  </div>
                ) : (
                  <div className="px-3 pt-1 pb-1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]/70 shadow-[0_0_6px_rgba(212,175,55,0.45)] shrink-0" />
                      <span className="text-[10px] font-bold tracking-[0.14em] text-slate-300 uppercase truncate">
                        {section.title}
                      </span>
                    </div>
                    <span className="h-[1px] flex-1 bg-gradient-to-r from-[#222736] via-[#222736]/60 to-transparent" />
                  </div>
                )}
                <div
                  className={cn('space-y-0.5', sidebarRecolhida && 'flex flex-col items-center')}
                >
                  {section.items.map((item) => {
                    const Icon = item.icon
                    const isActive = location.pathname === item.path
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        title={sidebarRecolhida ? item.name : undefined}
                        className={cn(
                          'group relative flex items-center gap-3 rounded-lg text-xs font-medium transition-all duration-150',
                          sidebarRecolhida ? 'p-2 justify-center' : 'px-3 py-2',
                          isActive
                            ? 'bg-[#151821] text-[#F3E5AB] font-semibold border border-[#222736] shadow-sm'
                            : 'text-slate-400 hover:text-slate-100 hover:bg-[#151821]/60',
                        )}
                      >
                        {/* Linha de destaque dourada sutil no item ativo */}
                        {isActive && (
                          <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-[#D4AF37] rounded-r-full shadow-[0_0_8px_#D4AF37]" />
                        )}
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 transition-colors',
                            isActive
                              ? 'text-[#D4AF37]'
                              : 'text-slate-500 group-hover:text-slate-300',
                          )}
                        />
                        {!sidebarRecolhida && <span className="truncate">{item.name}</span>}
                      </NavLink>
                    )
                  })}
                </div>
              </div>
            ))}
          </nav>

          {/* User Profile Footer */}
          <div
            className={cn(
              'border-t border-[#222736] bg-[#0B0C11]/80 backdrop-blur-sm',
              sidebarRecolhida ? 'p-2 flex justify-center' : 'p-3',
            )}
          >
            <div
              className={cn(
                'p-2 rounded-lg bg-[#151821] border border-[#222736]',
                sidebarRecolhida
                  ? 'flex flex-col items-center gap-1.5'
                  : 'flex items-center justify-between gap-2.5',
              )}
            >
              <Avatar
                className="h-8 w-8 border border-[#D4AF37]/30 bg-[#0B0C11] text-[#D4AF37] shrink-0"
                title={`${userName} (${role})`}
              >
                <AvatarFallback className="bg-[#0B0C11] text-[#D4AF37] font-bold text-xs">
                  {userInitial}
                </AvatarFallback>
              </Avatar>
              {sidebarRecolhida ? (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleLogout}
                  className="h-7 w-7 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 shrink-0"
                  title="Sair"
                  aria-label="Sair"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </Button>
              ) : null}
              <div className={cn('min-w-0 flex-1', sidebarRecolhida && 'hidden')}>
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-semibold text-slate-200 truncate">{userName}</p>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-[9px] px-1 py-0 h-3.5 font-bold uppercase tracking-wider',
                      isAdmin
                        ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/40'
                        : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
                    )}
                  >
                    {role}
                  </Badge>
                  <p className="text-[10px] text-slate-500 truncate">{userEmail}</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleLogout}
                className="h-7 w-7 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 shrink-0"
                title="Sair"
              >
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </aside>

        {/* MOBILE DRAWER */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
              onClick={() => setMobileMenuOpen(false)}
            />
            {/* Drawer */}
            <div className="relative flex-1 flex flex-col max-w-xs w-full bg-[#0F1118] border-r border-[#222736]">
              <div className="h-16 flex items-center justify-between px-4 border-b border-[#222736]">
                <div className="flex items-center gap-2">
                  <InfolegisLogo
                    variant="sidebar"
                    className="h-8 max-h-8 w-auto object-contain brightness-110"
                  />
                  <span className="text-[10px] font-mono tracking-widest text-[#D4AF37] uppercase px-1.5 py-0.5 rounded border border-[#D4AF37]/30 bg-[#D4AF37]/10">
                    SAFI
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-slate-400 hover:text-white hover:bg-[#151821]"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
                {visibleSections.map((section) => (
                  <div key={section.title} className="space-y-1.5">
                    <div className="px-3 pt-1 pb-1 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]/70 shadow-[0_0_6px_rgba(212,175,55,0.45)] shrink-0" />
                        <span className="text-[10px] font-bold tracking-[0.14em] text-slate-300 uppercase truncate">
                          {section.title}
                        </span>
                      </div>
                      <span className="h-[1px] flex-1 bg-gradient-to-r from-[#222736] via-[#222736]/60 to-transparent" />
                    </div>
                    {section.items.map((item) => {
                      const Icon = item.icon
                      const isActive = location.pathname === item.path
                      return (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          onClick={() => setMobileMenuOpen(false)}
                          className={cn(
                            'flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                            isActive
                              ? 'bg-[#151821] text-[#F3E5AB] font-semibold border border-[#222736]'
                              : 'text-slate-400 hover:text-white hover:bg-[#151821]/60',
                          )}
                        >
                          <Icon
                            className={cn(
                              'h-4 w-4',
                              isActive ? 'text-[#D4AF37]' : 'text-slate-500',
                            )}
                          />
                          <span>{item.name}</span>
                        </NavLink>
                      )
                    })}
                  </div>
                ))}
              </nav>

              <div className="p-3 border-t border-[#222736] bg-[#0B0C11]">
                <div className="flex items-center justify-between p-2 rounded-lg bg-[#151821] border border-[#222736]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar className="h-8 w-8 border border-[#D4AF37]/30 bg-[#0B0C11]">
                      <AvatarFallback className="bg-[#0B0C11] text-[#D4AF37] font-bold text-xs">
                        {userInitial}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-200 truncate">{userName}</p>
                      <p className="text-[10px] text-slate-500 truncate">{userEmail}</p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleLogout}
                    className="text-slate-400 hover:text-rose-400"
                  >
                    <LogOut className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MAIN WRAPPER (Shifted for desktop sidebar) */}
        <div
          className={cn(
            'flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ease-in-out',
            sidebarRecolhida ? 'lg:pl-[68px]' : 'lg:pl-64',
          )}
        >
          {/* HEADER FIXO E MINIMALISTA */}
          <header className="sticky top-0 z-20 h-16 bg-[#0B0C11]/90 backdrop-blur-md border-b border-[#222736] px-4 sm:px-8 flex items-center justify-between">
            {/* Esquerda: Logo (mobile) / Título da tela com estética linear */}
            <div className="flex items-center gap-3 min-w-0">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden text-slate-400 hover:text-white hover:bg-[#151821] h-9 w-9"
                aria-label="Abrir menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
              <div className="flex items-center gap-3 min-w-0">
                <div className="lg:hidden shrink-0">
                  <InfolegisLogo variant="sidebar" className="h-8 max-h-8 w-auto brightness-110" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h1 className="text-sm sm:text-base font-bold text-slate-100 truncate tracking-tight">
                      {getPageTitle()}
                    </h1>
                    <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono text-[#D4AF37] bg-[#D4AF37]/10 border border-[#D4AF37]/20">
                      INFOLEGIS
                    </span>
                  </div>
                  <p className="hidden sm:block text-[11px] text-slate-400 truncate">
                    {emitente.nomeFantasia || 'Infolegis Concursos e Treinamentos'} &bull; CNPJ{' '}
                    {emitente.cnpj}
                  </p>
                </div>
              </div>
            </div>

            {/* Direita: Seletor de Período + Notificações + Avatar */}
            <div className="flex items-center gap-2.5 sm:gap-3">
              {/* Seletor de período */}
              <div className="flex items-center gap-1.5 bg-[#151821] border border-[#222736] rounded-lg px-2.5 py-1 text-slate-300 hover:border-[#D4AF37]/40 transition-colors">
                <Calendar className="h-3.5 w-3.5 text-[#D4AF37]" />
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger className="border-0 bg-transparent h-7 p-0 focus:ring-0 text-xs font-semibold text-slate-200 w-[130px] sm:w-[155px] shadow-none">
                    <SelectValue placeholder="Selecione o mês" />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                    {options.map((opt) => (
                      <SelectItem
                        key={opt.value}
                        value={opt.value}
                        className="text-xs focus:bg-[#222736] focus:text-white"
                      >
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
                    className="relative text-slate-400 hover:text-slate-100 hover:bg-[#151821] h-9 w-9 rounded-lg border border-transparent hover:border-[#222736]"
                    aria-label="Notificações"
                  >
                    <Bell className="h-4 w-4" />
                    {devedoresParaCobrarHoje.length > 0 ? (
                      <span className="absolute -top-1 -right-1 h-5 w-5 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-[#0B0C11] animate-pulse">
                        {devedoresParaCobrarHoje.length}
                      </span>
                    ) : (
                      <span className="absolute top-2 right-2 h-2 w-2 bg-[#D4AF37] rounded-full ring-2 ring-[#0B0C11]" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-80 bg-[#151821] border-[#222736] p-2 shadow-2xl text-slate-200"
                >
                  <div className="flex items-center justify-between px-2 py-1">
                    <DropdownMenuLabel className="text-xs font-bold text-slate-100 p-0 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                      Alertas de Cobrança
                    </DropdownMenuLabel>
                    {devedoresParaCobrarHoje.length > 0 && (
                      <Badge className="bg-rose-500 text-white text-[9px] px-1.5 py-0 font-bold border-0">
                        {devedoresParaCobrarHoje.length} hoje
                      </Badge>
                    )}
                  </div>
                  <DropdownMenuSeparator className="bg-[#222736]" />

                  {devedoresParaCobrarHoje.length > 0 ? (
                    <div className="py-1 px-1 space-y-2">
                      <p className="text-[11px] text-slate-400 font-medium px-1">
                        Prioridades de cobrança para hoje:
                      </p>
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {devedoresParaCobrarHoje.map((d) => (
                          <Link
                            key={d.id}
                            to="/devedores?tab=inteligente"
                            className="block p-2 rounded-lg bg-[#0B0C11] hover:bg-[#1B1F2B] border border-[#222736] transition-colors"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-slate-200 truncate">{d.nome}</span>
                              <span className="font-bold text-rose-400 ml-2 shrink-0 tabular-nums">
                                {formatarMoeda(d.valor_em_aberto)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1">
                              <span>
                                {d.setor} &bull; {d.tipo}
                              </span>
                              <span className="text-[#D4AF37] font-semibold flex items-center gap-0.5">
                                Cobrar &rarr;
                              </span>
                            </div>
                          </Link>
                        ))}
                      </div>

                      <div className="pt-1 border-t border-[#222736]">
                        <Link
                          to="/devedores?tab=inteligente"
                          className="text-xs text-[#D4AF37] hover:underline font-bold flex items-center justify-center gap-1 py-1"
                        >
                          Ver fila completa
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <div className="py-4 px-2 text-center text-xs text-slate-400 space-y-1">
                      <p className="font-semibold text-slate-200">Rotina em dia</p>
                      <p className="text-[11px] text-slate-500">
                        Nenhum devedor com pendência prioritária hoje.
                      </p>
                    </div>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Avatar Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center focus:outline-none ring-offset-2 ring-offset-[#0B0C11] focus:ring-2 focus:ring-[#D4AF37] rounded-full">
                    <Avatar className="h-8 w-8 border border-[#D4AF37]/40 bg-[#151821] text-[#D4AF37]">
                      <AvatarFallback className="bg-[#151821] text-[#D4AF37] font-bold text-xs">
                        {userInitial}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-56 bg-[#151821] border-[#222736] text-slate-200 shadow-2xl"
                >
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-semibold text-slate-100">{userName}</p>
                      <p className="text-xs text-slate-400 truncate">{userEmail}</p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-[#222736]" />
                  <DropdownMenuItem
                    onClick={handleLogout}
                    className="text-rose-400 focus:bg-rose-500/10 focus:text-rose-300 text-xs cursor-pointer"
                  >
                    <LogOut className="mr-2 h-3.5 w-3.5" />
                    <span>Sair da conta</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          {/* MAIN CONTENT WRAPPER */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 w-full min-w-0 max-w-[1680px] mx-auto">
            <Outlet />
          </main>

          {/* CHAT SECRETÁRIA INFOLEGIS (IA NATIVA COM VOZ E TEXTO) */}
          <InfolegisChatAssistant />

          {/* FOOTER MINIMALISTA */}
          <footer className="bg-[#0B0C11] border-t border-[#222736] py-4 px-6 text-center text-xs text-slate-500">
            <p>
              {emitente.nomeFantasia || 'Infolegis'} &bull; CNPJ {emitente.cnpj} &bull;{' '}
              {emitente.cidadeUf || 'Brasília/DF'} &bull; Sistema Financeiro SAFI &copy;{' '}
              {new Date().getFullYear()}
            </p>
          </footer>
        </div>
      </div>
    </div>
  )
}
