import { useEffect, useState, useCallback } from 'react'
import { Award, Users, RefreshCw, CalendarDays, Loader2, ArrowLeft, Scale } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { useAuth } from '@/contexts/AuthContext'
import { metricasDashboardService, type MetricasOperadorItem } from '@/services/metricasDashboard'
import { IndicadorGestaoOperador } from '@/components/IndicadorGestaoOperador'
import { PrestacaoContasModal } from '@/components/PrestacaoContasModal'
import { useRealtime } from '@/hooks/use-realtime'

export default function GestaoOperadores() {
  const { selectedMonth, currentOption } = useMonthFilter()
  const { isAdmin } = useAuth()
  const [operadorLogado, setOperadorLogado] = useState<MetricasOperadorItem | null>(null)
  const [todosOperadores, setTodosOperadores] = useState<MetricasOperadorItem[]>([])
  const [loading, setLoading] = useState(true)
  const [recarregando, setRecarregando] = useState(false)
  const [modalPrestacaoAberta, setModalPrestacaoAberta] = useState(false)

  const carregarDados = useCallback(
    async (isSilent = false) => {
      try {
        if (isSilent) setRecarregando(true)
        else setLoading(true)

        const gestao = await metricasDashboardService.calcularIndicadoresGestao(selectedMonth)
        setOperadorLogado(gestao.operadorLogado)
        setTodosOperadores(gestao.operadores)
      } catch (err) {
        console.error('Erro ao carregar indicadores de operadores:', err)
      } finally {
        setLoading(false)
        setRecarregando(false)
      }
    },
    [selectedMonth],
  )

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Atualização em tempo real
  useRealtime('contas_receber', () => carregarDados(true))
  useRealtime('cobrancas_historico', () => carregarDados(true))
  useRealtime('acordos_renegociacao', () => carregarDados(true))
  useRealtime('audit_log', () => carregarDados(true))

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin" />
        <p className="text-sm text-slate-500 font-medium">
          Carregando indicadores de gestão por operador...
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header da Página */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0] shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <Link to="/painel">
              <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-500">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div className="h-8 w-8 rounded-lg bg-[#0F4C81] text-white flex items-center justify-center shadow-xs">
              <Award className="h-4 w-4" />
            </div>
            <h2 className="text-xl font-bold text-slate-800 tracking-tight">
              Gestão de Desempenho por Operador
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1 pl-10">
            Painel exclusivo de gestão administrativa para acompanhamento do volume de baixas,
            cobranças, acordos e cadastros realizados por cada operador.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="bg-[#0F4C81]/5 text-[#0F4C81] border-[#0F4C81]/20 font-semibold px-3 py-1.5 text-xs"
          >
            <CalendarDays className="w-3.5 h-3.5 mr-1.5 text-[#0F4C81]" />
            Mês: {currentOption.label}
          </Badge>
          {/* Botão de Prestação de Contas cruzando Receitas e Despesas */}
          <Button
            onClick={() => setModalPrestacaoAberta(true)}
            size="sm"
            className="h-8 text-xs font-semibold bg-gradient-to-r from-[#0F4C81] to-[#00A3A1] text-white shadow-xs hover:opacity-90 transition-opacity gap-1.5"
            title="Abrir Prestação de Contas (Cruzamento Receita × Despesa)"
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Prestação de Contas</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => carregarDados(true)}
            disabled={recarregando}
            className="h-8 text-xs text-slate-600 border-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${recarregando ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
      </div>

      {/* Componente Integrado da Área 2 */}
      <IndicadorGestaoOperador
        operadorLogado={operadorLogado}
        operadores={todosOperadores}
        isAdmin={isAdmin}
        periodoLabel={currentOption.label}
      />

      {/* Modal de Prestação de Contas */}
      <PrestacaoContasModal
        open={modalPrestacaoAberta}
        onOpenChange={setModalPrestacaoAberta}
        mesPadrao={selectedMonth}
      />
    </div>
  )
}
