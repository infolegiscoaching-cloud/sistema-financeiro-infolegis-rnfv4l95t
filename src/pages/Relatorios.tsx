import { useEffect, useState, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart as BarChartIcon,
  PieChart as PieChartIcon,
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  Loader2,
  Calendar,
  Clock,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Calculator,
  Megaphone,
  ShieldCheck,
  Building2,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Sparkles,
  Info,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart as RechartsPie,
  Pie,
  Cell,
} from 'recharts'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { useToast } from '@/hooks/use-toast'
import { contasPagarService, contasReceberService } from '@/services/financeiro'
import { clientesService } from '@/services/clientes'
import type { ContaPagar, ContaReceber, Setor, Cliente } from '@/types/financeiro'
import { SETORES, CURSOS_OPCOES, formatarMoeda, formatarData } from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'
import {
  exportarRelatorioExcel,
  exportarRelatorioPdf,
  type RelatorioExportData,
  type ItemClienteRelatorio,
} from '@/lib/exportRelatorios'
import { FileDown, FileSpreadsheet, Users, ChevronUp } from 'lucide-react'

type AtalhoPeriodo = 'mes_atual' | 'mes_anterior' | 'este_trimestre' | 'ano_atual' | 'personalizado'

export default function Relatorios() {
  const { selectedMonth } = useMonthFilter()
  const { emitente } = useConfiguracoes()
  const { toast } = useToast()

  // Estados de loading da exportação
  const [gerandoPdf, setGerandoPdf] = useState<boolean>(false)
  const [gerandoExcel, setGerandoExcel] = useState<boolean>(false)

  // Determinar data inicial e final padrão com base no mês do contexto global
  const defaultDates = useMemo(() => {
    const [y, m] = (selectedMonth || '2026-09').split('-').map(Number)
    const year = y || 2026
    const month = m || 9
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
    return {
      inicio: `${year}-${String(month).padStart(2, '0')}-01`,
      fim: `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    }
  }, [selectedMonth])

  const [dataInicio, setDataInicio] = useState<string>(defaultDates.inicio)
  const [dataFim, setDataFim] = useState<string>(defaultDates.fim)
  const [atalhoAtivo, setAtalhoAtivo] = useState<AtalhoPeriodo>('mes_atual')

  const [contasPagar, setContasPagar] = useState<ContaPagar[]>([])
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [clientesLista, setClientesLista] = useState<Cliente[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [atualizando, setAtualizando] = useState<boolean>(false)

  // Expansão das seções
  const [cursosExpandidos, setCursosExpandidos] = useState<boolean>(true)
  const [clientesExpandidos, setClientesExpandidos] = useState<boolean>(true)
  const [clienteDetalhesAberto, setClienteDetalhesAberto] = useState<Record<string, boolean>>({})

  // Atualizar datas quando o seletor de mês global mudar e estivermos usando o atalho de mês
  useEffect(() => {
    if (atalhoAtivo === 'mes_atual') {
      const [y, m] = selectedMonth.split('-').map(Number)
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
      setDataInicio(`${y}-${String(m).padStart(2, '0')}-01`)
      setDataFim(`${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`)
    }
  }, [selectedMonth, atalhoAtivo])

  // Aplicar atalhos práticos de período
  const aplicarAtalho = (atalho: AtalhoPeriodo) => {
    setAtalhoAtivo(atalho)
    const [refY, refM] = selectedMonth.split('-').map(Number)
    const refYear = refY || 2026
    const refMonth = refM || 9

    if (atalho === 'mes_atual') {
      const lastDay = new Date(Date.UTC(refYear, refMonth, 0)).getUTCDate()
      setDataInicio(`${refYear}-${String(refMonth).padStart(2, '0')}-01`)
      setDataFim(
        `${refYear}-${String(refMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
      )
    } else if (atalho === 'mes_anterior') {
      let prevMonth = refMonth - 1
      let prevYear = refYear
      if (prevMonth < 1) {
        prevMonth = 12
        prevYear -= 1
      }
      const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate()
      setDataInicio(`${prevYear}-${String(prevMonth).padStart(2, '0')}-01`)
      setDataFim(
        `${prevYear}-${String(prevMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
      )
    } else if (atalho === 'este_trimestre') {
      const quarter = Math.floor((refMonth - 1) / 3) // 0, 1, 2, 3
      const startQuarterMonth = quarter * 3 + 1
      const endQuarterMonth = quarter * 3 + 3
      const lastDay = new Date(Date.UTC(refYear, endQuarterMonth, 0)).getUTCDate()
      setDataInicio(`${refYear}-${String(startQuarterMonth).padStart(2, '0')}-01`)
      setDataFim(
        `${refYear}-${String(endQuarterMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
      )
    } else if (atalho === 'ano_atual') {
      setDataInicio(`${refYear}-01-01`)
      setDataFim(`${refYear}-12-31`)
    }
  }

  // Carregar dados das coleções com filtro PocketBase por data_vencimento
  const carregarDados = useCallback(async () => {
    if (!dataInicio || !dataFim) return
    setAtualizando(true)
    try {
      // Filtros PocketBase (data_vencimento >= início 00:00:00 e <= fim 23:59:59)
      const pbFilter = `data_vencimento >= '${dataInicio} 00:00:00.000Z' && data_vencimento <= '${dataFim} 23:59:59.999Z'`

      const [pagarList, receberList, clientes] = await Promise.all([
        contasPagarService.listar({ filter: pbFilter }),
        contasReceberService.listar({ filter: pbFilter }),
        clientesService.listar(),
      ])

      setContasPagar(pagarList)
      setContasReceber(receberList)
      setClientesLista(clientes)
    } catch (err) {
      console.error('Erro ao buscar dados dos relatórios:', err)
    } finally {
      setLoading(false)
      setAtualizando(false)
    }
  }, [dataInicio, dataFim])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Subscrição em tempo real
  useRealtime<ContaPagar>('contas_pagar', () => carregarDados())
  useRealtime<ContaReceber>('contas_receber', () => carregarDados())
  useRealtime<Cliente>('clientes', () => carregarDados())

  // Filtrar lançamentos operacionais para os relatórios gerenciais
  // Lançamentos automáticos de vales têm módulo dedicado de Vales & Adiantamentos
  const contasReceberOperacionais = useMemo(() => {
    return contasReceber.filter((r) => !r.origem_vale && r.tipo_lancamento !== 'estorno_vale')
  }, [contasReceber])

  const contasPagarOperacionais = useMemo(() => {
    return contasPagar.filter(
      (p) =>
        !p.origem_vale &&
        p.tipo_lancamento !== 'vale_adiantamento' &&
        p.tipo_saida !== 'vale' &&
        p.tipo_saida !== 'adiantamento',
    )
  }, [contasPagar])

  // Cálculos dos indicadores principais do período
  const totalReceitas = useMemo(() => {
    return contasReceberOperacionais.reduce((sum, r) => sum + Number(r.valor || 0), 0)
  }, [contasReceberOperacionais])

  const totalDespesas = useMemo(() => {
    return contasPagarOperacionais.reduce((sum, p) => sum + Number(p.valor || 0), 0)
  }, [contasPagarOperacionais])

  const resultadoLiquido = useMemo(() => {
    return totalReceitas - totalDespesas
  }, [totalReceitas, totalDespesas])

  // Valores em aberto (pendentes) no período
  const receitasPendentes = useMemo(() => {
    return contasReceberOperacionais.filter((r) => (r.status || 'pendente') === 'pendente')
  }, [contasReceberOperacionais])

  const totalReceitasPendentes = useMemo(() => {
    return receitasPendentes.reduce((sum, r) => sum + Number(r.valor || 0), 0)
  }, [receitasPendentes])

  const receitasRecebidas = useMemo(() => {
    return contasReceberOperacionais.filter((r) => r.status === 'recebido')
  }, [contasReceberOperacionais])

  const totalReceitasRecebidas = useMemo(() => {
    return receitasRecebidas.reduce((sum, r) => {
      const numRecebido =
        r.valor_recebido !== undefined && r.valor_recebido !== null ? Number(r.valor_recebido) : 0
      return sum + (numRecebido > 0 ? numRecebido : Number(r.valor || 0))
    }, 0)
  }, [receitasRecebidas])

  const despesasPendentes = useMemo(() => {
    return contasPagarOperacionais.filter((p) => (p.status || 'pendente') === 'pendente')
  }, [contasPagarOperacionais])

  const totalDespesasPendentes = useMemo(() => {
    return despesasPendentes.reduce((sum, p) => sum + Number(p.valor || 0), 0)
  }, [despesasPendentes])

  const despesasPagas = useMemo(() => {
    return contasPagarOperacionais.filter((p) => p.status === 'pago')
  }, [contasPagarOperacionais])

  const totalDespesasPagas = useMemo(() => {
    return despesasPagas.reduce((sum, p) => sum + Number(p.valor || 0), 0)
  }, [despesasPagas])

  // Relatório consolidado por Setor
  const setoresKeys: Setor[] = [
    'contabil',
    'marketing',
    'cursos_treinamentos',
    'certificado_digital',
  ]

  const dadosPorSetor = useMemo(() => {
    return setoresKeys.map((setorKey) => {
      const recs = contasReceberOperacionais.filter((r) => r.setor === setorKey)
      const pags = contasPagarOperacionais.filter((p) => p.setor === setorKey)

      const receitas = recs.reduce((sum, r) => sum + Number(r.valor || 0), 0)
      const despesas = pags.reduce((sum, p) => sum + Number(p.valor || 0), 0)
      const resultado = receitas - despesas

      const recsPendentes = recs
        .filter((r) => (r.status || 'pendente') === 'pendente')
        .reduce((sum, r) => sum + Number(r.valor || 0), 0)
      const pagsPendentes = pags
        .filter((p) => (p.status || 'pendente') === 'pendente')
        .reduce((sum, p) => sum + Number(p.valor || 0), 0)

      const margem = receitas > 0 ? (resultado / receitas) * 100 : despesas > 0 ? -100 : 0

      return {
        key: setorKey,
        nome: SETORES[setorKey]?.nome || setorKey,
        cor: SETORES[setorKey]?.cor || '#0F4C81',
        receitas,
        despesas,
        resultado,
        recsPendentes,
        pagsPendentes,
        margem,
        qtdReceitas: recs.length,
        qtdDespesas: pags.length,
      }
    })
  }, [contasReceber, contasPagar])

  // Detalhamento do setor de Cursos e Treinamentos por Curso
  const dadosPorCurso = useMemo(() => {
    const recsCursos = contasReceberOperacionais.filter((r) => r.setor === 'cursos_treinamentos')
    const pagsCursos = contasPagarOperacionais.filter((p) => p.setor === 'cursos_treinamentos')

    const itens = CURSOS_OPCOES.map((nomeCurso) => {
      // Receitas do curso pelo campo `curso` ou pela `origem`
      const recs = recsCursos.filter((r) => r.curso === nomeCurso || r.origem === nomeCurso)
      // Despesas: se no futuro ou nos dados houver campo curso ou descrição específica
      const pags = pagsCursos.filter((p) => {
        const itemRecord = p as unknown as Record<string, unknown>
        if (itemRecord.curso && itemRecord.curso === nomeCurso) return true
        const desc = (p.descricao || '').toLowerCase()
        return desc.includes(nomeCurso.toLowerCase())
      })

      const receitas = recs.reduce((sum, r) => sum + Number(r.valor || 0), 0)
      const despesas = pags.reduce((sum, p) => sum + Number(p.valor || 0), 0)
      const resultado = receitas - despesas
      const pendenteReceber = recs
        .filter((r) => (r.status || 'pendente') === 'pendente')
        .reduce((sum, r) => sum + Number(r.valor || 0), 0)

      return {
        nome: nomeCurso,
        receitas,
        despesas,
        resultado,
        pendenteReceber,
        qtdReceitas: recs.length,
        qtdDespesas: pags.length,
      }
    })

    // Despesas não atribuídas especificamente a um curso vão para "Geral do Setor"
    const despesasAtribuidasTotal = itens.reduce((sum, i) => sum + i.despesas, 0)
    const despesasTotaisCursos = pagsCursos.reduce((sum, p) => sum + Number(p.valor || 0), 0)
    const despesasGerais = Math.max(0, despesasTotaisCursos - despesasAtribuidasTotal)

    // Receitas de cursos com outro nome/não catalogadas
    const receitasAtribuidasTotal = itens.reduce((sum, i) => sum + i.receitas, 0)
    const receitasTotaisCursos = recsCursos.reduce((sum, r) => sum + Number(r.valor || 0), 0)
    const receitasGerais = Math.max(0, receitasTotaisCursos - receitasAtribuidasTotal)

    const resultadoGeral = receitasGerais - despesasGerais

    return {
      cursos: itens,
      geral: {
        nome: 'Geral / Custos Compartilhados do Setor',
        receitas: receitasGerais,
        despesas: despesasGerais,
        resultado: resultadoGeral,
        temLancamentos: despesasGerais > 0 || receitasGerais > 0,
      },
      totalReceitas: receitasTotaisCursos,
      totalDespesas: despesasTotaisCursos,
      totalResultado: receitasTotaisCursos - despesasTotaisCursos,
    }
  }, [contasReceber, contasPagar])

  // Relatório por Cliente / Empresa no período
  const dadosPorCliente = useMemo(() => {
    // Mapa de clientes id -> Cliente
    const mapaClientes = new Map<string, Cliente>()
    clientesLista.forEach((c) => mapaClientes.set(c.id, c))

    // Agrupa lançamentos de contas_receberOperacionais por cliente_id
    const lancamentosPorCliente = new Map<string, ContaReceber[]>()

    contasReceberOperacionais.forEach((r) => {
      const key = r.cliente || 'sem_cliente'
      const atual = lancamentosPorCliente.get(key) || []
      atual.push(r)
      lancamentosPorCliente.set(key, atual)
    })

    const itens: ItemClienteRelatorio[] = []

    lancamentosPorCliente.forEach((lista, key) => {
      let nomeCliente = 'Sem cliente / Avulso'
      let tipoCli: string | undefined = undefined
      let docCli: string | undefined = undefined

      if (key !== 'sem_cliente') {
        const cliObj = mapaClientes.get(key)
        if (cliObj) {
          nomeCliente = cliObj.nome
          tipoCli = cliObj.tipo?.toUpperCase()
          docCli = cliObj.cpf_cnpj
        } else if (lista[0]?.expand?.cliente?.nome) {
          nomeCliente = lista[0].expand.cliente.nome
          tipoCli = lista[0].expand.cliente.tipo?.toUpperCase()
          docCli = lista[0].expand.cliente.cpf_cnpj
        } else {
          nomeCliente = `Cliente #${key.slice(0, 6)}`
        }
      }

      const receitas = lista.reduce((sum, r) => sum + Number(r.valor || 0), 0)
      const recebido = lista
        .filter((r) => r.status === 'recebido')
        .reduce((sum, r) => {
          const numRecebido =
            r.valor_recebido !== undefined && r.valor_recebido !== null
              ? Number(r.valor_recebido)
              : 0
          return sum + (numRecebido > 0 ? numRecebido : Number(r.valor || 0))
        }, 0)
      const pendente = lista
        .filter((r) => (r.status || 'pendente') === 'pendente')
        .reduce((sum, r) => sum + Number(r.valor || 0), 0)

      // Lista de pendências detalhadas deste cliente
      const pendencias = lista
        .filter((r) => (r.status || 'pendente') === 'pendente')
        .map((r) => ({
          id: r.id,
          descricao: r.descricao,
          valor: Number(r.valor || 0),
          dataVencimento: r.data_vencimento,
          status: r.status || 'pendente',
        }))

      itens.push({
        clienteId: key,
        nome: nomeCliente,
        tipo: tipoCli,
        cpfCnpj: docCli,
        receitas,
        recebido,
        pendente,
        qtdLancamentos: lista.length,
        pendencias,
      })
    })

    // Ordenar do maior volume de receitas para o menor
    itens.sort((a, b) => b.receitas - a.receitas)

    const totalReceitasCli = itens.reduce((acc, c) => acc + c.receitas, 0)
    const totalRecebidoCli = itens.reduce((acc, c) => acc + c.recebido, 0)
    const totalPendenteCli = itens.reduce((acc, c) => acc + c.pendente, 0)
    const totalLancamentosCli = itens.reduce((acc, c) => acc + c.qtdLancamentos, 0)

    return {
      clientes: itens,
      totalReceitas: totalReceitasCli,
      totalRecebido: totalRecebidoCli,
      totalPendente: totalPendenteCli,
      totalLancamentos: totalLancamentosCli,
    }
  }, [contasReceberOperacionais, clientesLista])

  // Gráficos
  const dadosGraficoBarras = useMemo(() => {
    return dadosPorSetor.map((s) => ({
      name: s.nome,
      Receitas: s.receitas,
      Despesas: s.despesas,
      Resultado: s.resultado,
    }))
  }, [dadosPorSetor])

  const dadosGraficoPizza = useMemo(() => {
    return dadosPorSetor
      .filter((s) => s.receitas > 0)
      .map((s) => ({
        name: s.nome,
        value: s.receitas,
        color: s.cor,
        percent: totalReceitas > 0 ? ((s.receitas / totalReceitas) * 100).toFixed(1) : '0',
      }))
  }, [dadosPorSetor, totalReceitas])

  // Ícone auxiliar por setor
  const getSetorIcon = (setorKey: Setor) => {
    switch (setorKey) {
      case 'contabil':
        return <Calculator className="h-4 w-4 mr-1.5" />
      case 'marketing':
        return <Megaphone className="h-4 w-4 mr-1.5" />
      case 'cursos_treinamentos':
        return <GraduationCap className="h-4 w-4 mr-1.5" />
      case 'certificado_digital':
        return <ShieldCheck className="h-4 w-4 mr-1.5" />
      default:
        return <Building2 className="h-4 w-4 mr-1.5" />
    }
  }

  const formatarDataAmigavel = (dataIso: string) => {
    if (!dataIso) return '-'
    const [y, m, d] = dataIso.split('-')
    return `${d}/${m}/${y}`
  }

  // Alternar visualização detalhada de pendências de um cliente
  const toggleClienteDetalhes = (clienteId: string) => {
    setClienteDetalhesAberto((prev) => ({
      ...prev,
      [clienteId]: !prev[clienteId],
    }))
  }

  // Prepara o objeto de dados consolidado para exportação
  const getDadosParaExportar = (): RelatorioExportData => {
    return {
      dataInicio,
      dataFim,
      totalReceitas,
      totalDespesas,
      resultadoLiquido,
      totalReceitasRecebidas,
      totalReceitasPendentes,
      totalDespesasPagas,
      totalDespesasPendentes,
      qtdFaturamentos: contasReceber.length,
      qtdCustos: contasPagar.length,
      dadosPorSetor,
      dadosPorCurso,
      dadosPorCliente,
    }
  }

  // Ações de exportação
  const handleBaixarPdf = async () => {
    if (gerandoPdf) return
    setGerandoPdf(true)
    try {
      const relatorioData = getDadosParaExportar()
      await exportarRelatorioPdf(relatorioData, emitente)
      toast({
        title: 'PDF gerado com sucesso',
        description: 'O download do relatório financeiro foi iniciado.',
      })
    } catch (err) {
      console.error('Erro ao gerar relatório em PDF:', err)
      toast({
        variant: 'destructive',
        title: 'Erro ao gerar PDF',
        description: 'Não foi possível gerar o arquivo PDF. Tente novamente.',
      })
    } finally {
      setGerandoPdf(false)
    }
  }

  const handleBaixarExcel = async () => {
    if (gerandoExcel) return
    setGerandoExcel(true)
    try {
      const relatorioData = getDadosParaExportar()
      exportarRelatorioExcel(relatorioData, emitente)
      toast({
        title: 'Excel gerado com sucesso',
        description: 'A planilha com as abas de Resumo, Setor e Curso foi baixada.',
      })
    } catch (err) {
      console.error('Erro ao gerar relatório em Excel:', err)
      toast({
        variant: 'destructive',
        title: 'Erro ao gerar Excel',
        description: 'Não foi possível exportar para Excel. Tente novamente.',
      })
    } finally {
      setGerandoExcel(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[450px]">
        <Loader2 className="h-9 w-9 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm font-medium text-slate-600">Calculando relatórios do período...</p>
        <p className="text-xs text-slate-400 mt-1">
          Filtrando lançamentos financeiros da Infolegis
        </p>
      </div>
    )
  }

  const temDadosNoPeriodo = contasReceber.length > 0 || contasPagar.length > 0

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* 1. SELETOR DE PERÍODO & CABEÇALHO */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-[#E5E9F0] shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shrink-0">
              <BarChartIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                  Relatório Financeiro Gerencial
                </h2>
                {atualizando && (
                  <Badge
                    variant="outline"
                    className="text-[10px] bg-slate-50 text-slate-500 border-slate-200"
                  >
                    <Loader2 className="h-3 w-3 animate-spin mr-1" />
                    Atualizando
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Demonstrativo de receitas, despesas, margem de resultado e valores em aberto por
                setor e curso
              </p>
            </div>
          </div>

          {/* Atalhos Rápidos de Período */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant={atalhoAtivo === 'mes_atual' ? 'default' : 'outline'}
              size="sm"
              onClick={() => aplicarAtalho('mes_atual')}
              className={
                atalhoAtivo === 'mes_atual'
                  ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-8 px-2.5 font-medium'
                  : 'text-xs h-8 px-2.5 text-slate-600 border-[#E5E9F0] hover:bg-slate-50'
              }
            >
              Mês Atual
            </Button>
            <Button
              type="button"
              variant={atalhoAtivo === 'mes_anterior' ? 'default' : 'outline'}
              size="sm"
              onClick={() => aplicarAtalho('mes_anterior')}
              className={
                atalhoAtivo === 'mes_anterior'
                  ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-8 px-2.5 font-medium'
                  : 'text-xs h-8 px-2.5 text-slate-600 border-[#E5E9F0] hover:bg-slate-50'
              }
            >
              Mês Anterior
            </Button>
            <Button
              type="button"
              variant={atalhoAtivo === 'este_trimestre' ? 'default' : 'outline'}
              size="sm"
              onClick={() => aplicarAtalho('este_trimestre')}
              className={
                atalhoAtivo === 'este_trimestre'
                  ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-8 px-2.5 font-medium'
                  : 'text-xs h-8 px-2.5 text-slate-600 border-[#E5E9F0] hover:bg-slate-50'
              }
            >
              Este Trimestre
            </Button>
            <Button
              type="button"
              variant={atalhoAtivo === 'ano_atual' ? 'default' : 'outline'}
              size="sm"
              onClick={() => aplicarAtalho('ano_atual')}
              className={
                atalhoAtivo === 'ano_atual'
                  ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-8 px-2.5 font-medium'
                  : 'text-xs h-8 px-2.5 text-slate-600 border-[#E5E9F0] hover:bg-slate-50'
              }
            >
              Ano Atual
            </Button>
          </div>
        </div>

        {/* Campos de Data Início e Fim */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Label
                htmlFor="dataInicio"
                className="text-xs font-semibold text-slate-700 whitespace-nowrap flex items-center gap-1.5"
              >
                <Calendar className="h-3.5 w-3.5 text-[#0F4C81]" />
                Data Inicial:
              </Label>
              <Input
                id="dataInicio"
                type="date"
                value={dataInicio}
                onChange={(e) => {
                  setDataInicio(e.target.value)
                  setAtalhoAtivo('personalizado')
                }}
                className="w-36 h-8 text-xs bg-slate-50/70 border-[#E5E9F0]"
              />
            </div>

            <span className="text-slate-400 text-xs hidden sm:inline">&agrave;</span>

            <div className="flex items-center gap-2">
              <Label
                htmlFor="dataFim"
                className="text-xs font-semibold text-slate-700 whitespace-nowrap flex items-center gap-1.5"
              >
                <Calendar className="h-3.5 w-3.5 text-[#00A3A1]" />
                Data Final:
              </Label>
              <Input
                id="dataFim"
                type="date"
                value={dataFim}
                onChange={(e) => {
                  setDataFim(e.target.value)
                  setAtalhoAtivo('personalizado')
                }}
                className="w-36 h-8 text-xs bg-slate-50/70 border-[#E5E9F0]"
              />
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => carregarDados()}
              className="h-8 text-xs border-[#E5E9F0] text-slate-700 hover:bg-slate-50"
              title="Recarregar relatório"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 mr-1.5 text-slate-500 ${atualizando ? 'animate-spin' : ''}`}
              />
              Filtrar
            </Button>
          </div>

          {/* Botões de Exportação e Badge do Intervalo */}
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/relatorio-turma">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs font-semibold bg-white hover:bg-teal-50 text-[#00A3A1] border-teal-200 hover:border-teal-300 shadow-2xs"
              >
                <GraduationCap className="h-3.5 w-3.5 mr-1.5 text-[#00A3A1]" />
                Relat. por Turma
              </Button>
            </Link>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleBaixarPdf}
              disabled={gerandoPdf || loading}
              className="h-8 text-xs font-semibold bg-white hover:bg-red-50/50 text-red-700 border-red-200 hover:border-red-300 shadow-2xs"
            >
              {gerandoPdf ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin text-red-600" />
                  Gerando PDF...
                </>
              ) : (
                <>
                  <FileDown className="h-3.5 w-3.5 mr-1.5 text-red-600" />
                  Baixar PDF
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleBaixarExcel}
              disabled={gerandoExcel || loading}
              className="h-8 text-xs font-semibold bg-white hover:bg-emerald-50/50 text-emerald-700 border-emerald-200 hover:border-emerald-300 shadow-2xs"
            >
              {gerandoExcel ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin text-emerald-600" />
                  Gerando Excel...
                </>
              ) : (
                <>
                  <FileSpreadsheet className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
                  Baixar Excel
                </>
              )}
            </Button>

            <Badge
              variant="outline"
              className="w-fit bg-[#0F4C81]/5 text-[#0F4C81] border-[#0F4C81]/20 font-medium text-[11px] py-1 px-3"
            >
              Intervalo: {formatarDataAmigavel(dataInicio)} a {formatarDataAmigavel(dataFim)}
            </Badge>
          </div>
        </div>
      </div>

      {/* 2. INDICADORES PRINCIPAIS DO PERÍODO (Cards no topo) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Total de Receitas */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs hover:shadow-sm transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <p className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
                Total de Receitas
              </p>
              <CardTitle className="text-2xl font-bold text-emerald-600 mt-1">
                {formatarMoeda(totalReceitas)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ArrowUpCircle className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2.5 mt-1">
              <span>{contasReceber.length} faturamentos computados</span>
              <span className="text-emerald-700 font-semibold flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />
                {formatarMoeda(totalReceitasRecebidas)} recebidos
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Total de Despesas */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs hover:shadow-sm transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <p className="text-[11px] font-semibold text-rose-700 uppercase tracking-wider">
                Total de Despesas
              </p>
              <CardTitle className="text-2xl font-bold text-rose-600 mt-1">
                {formatarMoeda(totalDespesas)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <ArrowDownCircle className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2.5 mt-1">
              <span>{contasPagar.length} custos computados</span>
              <span className="text-rose-700 font-semibold flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />
                {formatarMoeda(totalDespesasPagas)} pagos
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Resultado do Período (Receitas - Despesas) */}
        <Card
          className={`border shadow-xs hover:shadow-sm transition-shadow ${
            resultadoLiquido >= 0
              ? 'border-emerald-200 bg-emerald-50/20'
              : 'border-rose-200 bg-rose-50/20'
          }`}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <p
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  resultadoLiquido >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                Resultado do Período (Líquido)
              </p>
              <CardTitle
                className={`text-2xl font-bold mt-1 ${
                  resultadoLiquido >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {resultadoLiquido >= 0 ? '+' : ''}
                {formatarMoeda(resultadoLiquido)}
              </CardTitle>
            </div>
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center ${
                resultadoLiquido >= 0
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-rose-100 text-rose-700'
              }`}
            >
              {resultadoLiquido >= 0 ? (
                <TrendingUp className="h-5 w-5" />
              ) : (
                <TrendingDown className="h-5 w-5" />
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between text-xs border-t border-slate-200/60 pt-2.5 mt-1">
              <span className="text-slate-600 font-medium">
                {resultadoLiquido >= 0
                  ? 'Superávit operacional no período'
                  : 'Déficit operacional no período'}
              </span>
              <span
                className={`font-bold ${
                  resultadoLiquido >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {totalReceitas > 0
                  ? `${((resultadoLiquido / totalReceitas) * 100).toFixed(1)}% margem`
                  : '-'}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 5. VALORES EM ABERTO NO PERÍODO (Requisito: contas a receber que ainda não foram recebidas e contas a pagar que ainda não foram pagas) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider block">
                    Valores a Receber em Aberto (Pendentes)
                  </span>
                  <p className="text-xl font-bold text-amber-600 mt-0.5">
                    {formatarMoeda(totalReceitasPendentes)}
                  </p>
                </div>
              </div>
              <Badge
                variant="outline"
                className="bg-amber-50 text-amber-800 border-amber-200 text-xs"
              >
                {receitasPendentes.length} {receitasPendentes.length === 1 ? 'conta' : 'contas'}
              </Badge>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Aguardando recebimento ou compensação bancária</span>
              <span className="font-medium text-slate-700">
                {totalReceitas > 0
                  ? ((totalReceitasPendentes / totalReceitas) * 100).toFixed(0)
                  : 0}
                % do faturado
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wider block">
                    Valores a Pagar em Aberto (Pendentes)
                  </span>
                  <p className="text-xl font-bold text-indigo-600 mt-0.5">
                    {formatarMoeda(totalDespesasPendentes)}
                  </p>
                </div>
              </div>
              <Badge
                variant="outline"
                className="bg-indigo-50 text-indigo-800 border-indigo-200 text-xs"
              >
                {despesasPendentes.length} {despesasPendentes.length === 1 ? 'conta' : 'contas'}
              </Badge>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Compromissos pendentes com vencimento no período</span>
              <span className="font-medium text-slate-700">
                {totalDespesas > 0
                  ? ((totalDespesasPendentes / totalDespesas) * 100).toFixed(0)
                  : 0}
                % das despesas
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* NOVO: RELATÓRIO POR CLIENTE / EMPRESA */}
      <Card className="border-[#E5E9F0] bg-white shadow-sm overflow-hidden">
        <CardHeader
          className="p-5 border-b border-slate-100 bg-[#0F4C81]/5 cursor-pointer select-none hover:bg-[#0F4C81]/10 transition-colors"
          onClick={() => setClientesExpandidos(!clientesExpandidos)}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-[#0F4C81] text-white flex items-center justify-center shadow-xs">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-base font-bold text-slate-900">
                    Relatório por Cliente e Empresa
                  </CardTitle>
                  <Badge className="bg-[#0F4C81] text-white hover:bg-[#0F4C81] text-[10px] font-semibold">
                    {dadosPorCliente.clientes.length}{' '}
                    {dadosPorCliente.clientes.length === 1 ? 'Cliente' : 'Clientes'}
                  </Badge>
                </div>
                <CardDescription className="text-xs text-slate-600 mt-0.5">
                  Receitas totais, valores recebidos, pendências em aberto e lançamentos por cliente
                  (ordenado pelo maior volume)
                </CardDescription>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-3 text-xs mr-2">
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                    Receitas Totais
                  </span>
                  <strong className="text-emerald-700">
                    {formatarMoeda(dadosPorCliente.totalReceitas)}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                    Já Recebido
                  </span>
                  <strong className="text-sky-700">
                    {formatarMoeda(dadosPorCliente.totalRecebido)}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                    Ainda Pendente
                  </span>
                  <strong className="text-amber-700">
                    {formatarMoeda(dadosPorCliente.totalPendente)}
                  </strong>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-slate-500"
                aria-label="Expandir clientes"
              >
                {clientesExpandidos ? (
                  <ChevronDown className="h-5 w-5" />
                ) : (
                  <ChevronRight className="h-5 w-5" />
                )}
              </Button>
            </div>
          </div>
        </CardHeader>

        {clientesExpandidos && (
          <div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-4 text-left">Cliente / Empresa</th>
                    <th className="py-3 px-4 text-right text-emerald-700">Receitas Totais</th>
                    <th className="py-3 px-4 text-right text-sky-700">Já Recebido</th>
                    <th className="py-3 px-4 text-right text-amber-700">Ainda Pendente</th>
                    <th className="py-3 px-4 text-center">Lançamentos</th>
                    <th className="py-3 px-4 text-center">Pendências</th>
                    <th className="py-3 px-4 text-center w-20">Detalhes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dadosPorCliente.clientes.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Nenhum faturamento ou conta a receber encontrado no período selecionado.
                      </td>
                    </tr>
                  ) : (
                    dadosPorCliente.clientes.map((cli) => {
                      const temPendencias = cli.pendencias.length > 0
                      const estaAberto = !!clienteDetalhesAberto[cli.clienteId]
                      return (
                        <>
                          <tr
                            key={cli.clienteId}
                            className={`hover:bg-slate-50/70 transition-colors ${
                              estaAberto ? 'bg-slate-50/50' : ''
                            }`}
                          >
                            <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    cli.clienteId === 'sem_cliente'
                                      ? 'bg-slate-400'
                                      : 'bg-[#0F4C81]'
                                  }`}
                                />
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-900">{cli.nome}</span>
                                    {cli.tipo && (
                                      <Badge
                                        variant="outline"
                                        className="text-[9px] py-0 px-1.5 h-4 bg-slate-50 text-slate-600 border-slate-200"
                                      >
                                        {cli.tipo}
                                      </Badge>
                                    )}
                                  </div>
                                  {cli.cpfCnpj && (
                                    <span className="block text-[10px] text-slate-400 font-mono mt-0.5">
                                      {cli.cpfCnpj}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>

                            {/* Receitas Totais */}
                            <td className="py-3.5 px-4 text-right font-bold text-emerald-600 whitespace-nowrap text-sm">
                              {formatarMoeda(cli.receitas)}
                            </td>

                            {/* Já Recebido */}
                            <td className="py-3.5 px-4 text-right font-bold text-sky-700 whitespace-nowrap text-sm">
                              {formatarMoeda(cli.recebido)}
                            </td>

                            {/* Ainda Pendente */}
                            <td className="py-3.5 px-4 text-right font-bold whitespace-nowrap text-sm">
                              <span
                                className={cli.pendente > 0 ? 'text-amber-600' : 'text-slate-400'}
                              >
                                {formatarMoeda(cli.pendente)}
                              </span>
                            </td>

                            {/* Qtd Lançamentos */}
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <Badge
                                variant="outline"
                                className="bg-slate-100 text-slate-700 border-slate-200 text-xs font-semibold"
                              >
                                {cli.qtdLancamentos}{' '}
                                {cli.qtdLancamentos === 1 ? 'registro' : 'registros'}
                              </Badge>
                            </td>

                            {/* Pendências */}
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              {temPendencias ? (
                                <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border border-amber-300 text-[11px] font-bold">
                                  {cli.pendencias.length}{' '}
                                  {cli.pendencias.length === 1 ? 'pendência' : 'pendências'}
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[11px] font-semibold"
                                >
                                  Quitado / Regular
                                </Badge>
                              )}
                            </td>

                            {/* Botão de Ver Detalhes / Pendências */}
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              {temPendencias ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => toggleClienteDetalhes(cli.clienteId)}
                                  className="h-7 text-[11px] px-2.5 font-semibold border-amber-200 text-amber-800 hover:bg-amber-50"
                                >
                                  {estaAberto ? (
                                    <>
                                      <ChevronUp className="h-3 w-3 mr-1" />
                                      Ocultar
                                    </>
                                  ) : (
                                    <>
                                      <ChevronDown className="h-3 w-3 mr-1" />
                                      Listar ({cli.pendencias.length})
                                    </>
                                  )}
                                </Button>
                              ) : (
                                <span className="text-[11px] text-slate-400">-</span>
                              )}
                            </td>
                          </tr>

                          {/* Sub-tabela de pendências detalhadas por cliente */}
                          {estaAberto && temPendencias && (
                            <tr key={`${cli.clienteId}-pendencias`} className="bg-amber-50/40">
                              <td colSpan={7} className="p-3 sm:px-6">
                                <div className="border border-amber-200 rounded-lg bg-white overflow-hidden shadow-2xs">
                                  <div className="bg-amber-50/80 px-3 py-2 border-b border-amber-200 flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
                                      <Clock className="h-3.5 w-3.5 text-amber-700" />
                                      Pendências em aberto de: {cli.nome}
                                    </span>
                                    <span className="text-[10px] text-amber-700 font-semibold">
                                      Total em aberto: {formatarMoeda(cli.pendente)}
                                    </span>
                                  </div>
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-xs">
                                      <thead className="bg-slate-50 text-slate-600 font-semibold text-[10px] border-b border-slate-100 uppercase">
                                        <tr>
                                          <th className="py-2 px-3 text-left">Descrição</th>
                                          <th className="py-2 px-3 text-center">
                                            Data de Vencimento
                                          </th>
                                          <th className="py-2 px-3 text-right">Valor</th>
                                          <th className="py-2 px-3 text-center">Status</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {cli.pendencias.map((pend) => (
                                          <tr
                                            key={pend.id}
                                            className="hover:bg-amber-50/30 transition-colors"
                                          >
                                            <td className="py-2 px-3 font-medium text-slate-800">
                                              {pend.descricao}
                                            </td>
                                            <td className="py-2 px-3 text-center text-slate-600 font-mono">
                                              {formatarData(pend.dataVencimento)}
                                            </td>
                                            <td className="py-2 px-3 text-right font-bold text-amber-700">
                                              {formatarMoeda(pend.valor)}
                                            </td>
                                            <td className="py-2 px-3 text-center">
                                              <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border border-amber-300 text-[10px] font-semibold py-0 px-2">
                                                Pendente
                                              </Badge>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      )
                    })
                  )}
                </tbody>

                {/* TOTAIS GERAIS NO RODAPÉ */}
                {dadosPorCliente.clientes.length > 0 && (
                  <tfoot className="bg-slate-50 font-bold border-t-2 border-[#E5E9F0] text-slate-800">
                    <tr>
                      <td className="py-3.5 px-4 text-slate-900">
                        TOTAIS GERAIS (TODOS OS CLIENTES)
                      </td>
                      <td className="py-3.5 px-4 text-right text-emerald-700 text-sm">
                        {formatarMoeda(dadosPorCliente.totalReceitas)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-sky-700 text-sm">
                        {formatarMoeda(dadosPorCliente.totalRecebido)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-amber-700 text-sm">
                        {formatarMoeda(dadosPorCliente.totalPendente)}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <Badge
                          variant="outline"
                          className="bg-white text-slate-800 border-slate-300 text-xs font-bold"
                        >
                          {dadosPorCliente.totalLancamentos} lançamentos
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <Badge className="bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold">
                          {dadosPorCliente.clientes.reduce(
                            (acc, c) => acc + c.pendencias.length,
                            0,
                          )}{' '}
                          pendências
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-center">-</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}
      </Card>

      {/* 3. RELATÓRIO POR SETOR (Contábil, Marketing, Cursos e Treinamentos, Certificado Digital) */}
      <Card className="border-[#E5E9F0] bg-white shadow-sm overflow-hidden">
        <CardHeader className="p-5 border-b border-slate-100 bg-slate-50/50">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
                  <Building2 className="h-4 w-4" />
                </div>
                <CardTitle className="text-base font-bold text-slate-900">
                  Desempenho Financeiro por Setor
                </CardTitle>
              </div>
              <CardDescription className="text-xs text-slate-500 mt-1">
                Receitas, despesas e resultado consolidado das 4 unidades de negócio no período
              </CardDescription>
            </div>
            <div className="text-xs text-slate-500 bg-white px-3 py-1.5 rounded-lg border border-[#E5E9F0] font-medium">
              Total Faturado no Período:{' '}
              <strong className="text-slate-800">{formatarMoeda(totalReceitas)}</strong>
            </div>
          </div>
        </CardHeader>

        {/* Tabela de Setores */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4 text-left">Setor</th>
                <th className="py-3 px-4 text-right text-emerald-700">Receitas</th>
                <th className="py-3 px-4 text-right text-rose-700">Despesas</th>
                <th className="py-3 px-4 text-right text-slate-800">Resultado Líquido</th>
                <th className="py-3 px-4 text-center">Margem</th>
                <th className="py-3 px-4 text-right text-amber-700">A Receber Pendente</th>
                <th className="py-3 px-4 text-right text-indigo-700">A Pagar Pendente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!temDadosNoPeriodo ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Nenhum lançamento financeiro encontrado no período selecionado.
                  </td>
                </tr>
              ) : (
                dadosPorSetor.map((setor) => {
                  const superavit = setor.resultado >= 0
                  return (
                    <tr key={setor.key} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        <div className="flex items-center">
                          <span
                            className="inline-flex items-center px-2 py-1 rounded text-xs font-semibold"
                            style={{
                              backgroundColor: `${setor.cor}15`,
                              color: setor.cor,
                            }}
                          >
                            {getSetorIcon(setor.key)}
                            {setor.nome}
                          </span>
                        </div>
                      </td>

                      {/* Receitas */}
                      <td className="py-3.5 px-4 text-right font-bold text-emerald-600 whitespace-nowrap text-sm">
                        {formatarMoeda(setor.receitas)}
                        <span className="block text-[10px] text-slate-400 font-normal">
                          {setor.qtdReceitas} {setor.qtdReceitas === 1 ? 'entrada' : 'entradas'}
                        </span>
                      </td>

                      {/* Despesas */}
                      <td className="py-3.5 px-4 text-right font-bold text-rose-600 whitespace-nowrap text-sm">
                        {formatarMoeda(setor.despesas)}
                        <span className="block text-[10px] text-slate-400 font-normal">
                          {setor.qtdDespesas} {setor.qtdDespesas === 1 ? 'saída' : 'saídas'}
                        </span>
                      </td>

                      {/* Resultado */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span
                          className={`font-bold text-sm ${
                            superavit ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {superavit ? '+' : ''}
                          {formatarMoeda(setor.resultado)}
                        </span>
                      </td>

                      {/* Margem */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className={`text-[11px] font-semibold border ${
                            superavit
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {superavit ? '+' : ''}
                          {setor.margem.toFixed(1)}%
                        </Badge>
                      </td>

                      {/* A Receber Pendente */}
                      <td className="py-3.5 px-4 text-right font-medium text-amber-600 whitespace-nowrap">
                        {formatarMoeda(setor.recsPendentes)}
                      </td>

                      {/* A Pagar Pendente */}
                      <td className="py-3.5 px-4 text-right font-medium text-indigo-600 whitespace-nowrap">
                        {formatarMoeda(setor.pagsPendentes)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
            {temDadosNoPeriodo && (
              <tfoot className="bg-slate-50 font-bold border-t-2 border-[#E5E9F0] text-slate-800">
                <tr>
                  <td className="py-3.5 px-4">TOTAL CONSOLIDADO</td>
                  <td className="py-3.5 px-4 text-right text-emerald-700 text-sm">
                    {formatarMoeda(totalReceitas)}
                  </td>
                  <td className="py-3.5 px-4 text-right text-rose-700 text-sm">
                    {formatarMoeda(totalDespesas)}
                  </td>
                  <td
                    className={`py-3.5 px-4 text-right text-sm ${
                      resultadoLiquido >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {resultadoLiquido >= 0 ? '+' : ''}
                    {formatarMoeda(resultadoLiquido)}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <Badge
                      variant="outline"
                      className={`text-[11px] font-bold ${
                        resultadoLiquido >= 0
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-rose-100 text-rose-800 border-rose-300'
                      }`}
                    >
                      {totalReceitas > 0
                        ? `${((resultadoLiquido / totalReceitas) * 100).toFixed(1)}%`
                        : '0%'}
                    </Badge>
                  </td>
                  <td className="py-3.5 px-4 text-right text-amber-700">
                    {formatarMoeda(totalReceitasPendentes)}
                  </td>
                  <td className="py-3.5 px-4 text-right text-indigo-700">
                    {formatarMoeda(totalDespesasPendentes)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>

      {/* 4. DETALHAMENTO DE CURSOS E TREINAMENTOS (Seção Expansível / Detalhada) */}
      <Card className="border-[#E5E9F0] bg-white shadow-sm overflow-hidden">
        <CardHeader
          className="p-5 border-b border-slate-100 bg-[#EA580C]/5 cursor-pointer select-none hover:bg-[#EA580C]/10 transition-colors"
          onClick={() => setCursosExpandidos(!cursosExpandidos)}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-[#EA580C] text-white flex items-center justify-center shadow-xs">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-base font-bold text-slate-900">
                    Detalhamento do Setor de Cursos e Treinamentos
                  </CardTitle>
                  <Badge className="bg-[#EA580C] text-white hover:bg-[#EA580C] text-[10px] font-semibold">
                    6 Cursos
                  </Badge>
                </div>
                <CardDescription className="text-xs text-slate-600 mt-0.5">
                  Receitas, despesas e resultado individual por curso e palestra no período
                </CardDescription>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-3 text-xs mr-2">
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                    Receita Total
                  </span>
                  <strong className="text-emerald-700">
                    {formatarMoeda(dadosPorCurso.totalReceitas)}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                    Despesa Total
                  </span>
                  <strong className="text-rose-700">
                    {formatarMoeda(dadosPorCurso.totalDespesas)}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                    Resultado
                  </span>
                  <strong
                    className={
                      dadosPorCurso.totalResultado >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }
                  >
                    {dadosPorCurso.totalResultado >= 0 ? '+' : ''}
                    {formatarMoeda(dadosPorCurso.totalResultado)}
                  </strong>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-500">
                {cursosExpandidos ? (
                  <ChevronDown className="h-5 w-5" />
                ) : (
                  <ChevronRight className="h-5 w-5" />
                )}
              </Button>
            </div>
          </div>
        </CardHeader>

        {cursosExpandidos && (
          <div>
            <div className="p-4 bg-orange-50/30 border-b border-orange-100/60 flex items-center gap-2 text-xs text-slate-600">
              <Info className="h-4 w-4 text-[#EA580C] shrink-0" />
              <span>
                As receitas são associadas diretamente ao campo <strong>curso</strong> da conta a
                receber. Despesas com indicação de curso ou rateio geral são apresentadas nas linhas
                correspondentes.
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-4 text-left">Curso / Modalidade</th>
                    <th className="py-3 px-4 text-right text-emerald-700">Receitas</th>
                    <th className="py-3 px-4 text-right text-rose-700">Despesas</th>
                    <th className="py-3 px-4 text-right text-slate-800">Resultado</th>
                    <th className="py-3 px-4 text-center">Margem</th>
                    <th className="py-3 px-4 text-right text-amber-700">Pendente a Receber</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dadosPorCurso.cursos.map((c) => {
                    const superavit = c.resultado >= 0
                    const margem =
                      c.receitas > 0 ? (c.resultado / c.receitas) * 100 : c.despesas > 0 ? -100 : 0
                    return (
                      <tr key={c.nome} className="hover:bg-orange-50/20 transition-colors">
                        <td className="py-3 px-4 font-semibold text-slate-800">
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
                            <span>{c.nome}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-600 whitespace-nowrap">
                          {formatarMoeda(c.receitas)}
                          {c.qtdReceitas > 0 && (
                            <span className="block text-[10px] text-slate-400 font-normal">
                              {c.qtdReceitas}{' '}
                              {c.qtdReceitas === 1 ? 'aluno/turma' : 'alunos/turmas'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-rose-600 whitespace-nowrap">
                          {formatarMoeda(c.despesas)}
                          {c.qtdDespesas > 0 && (
                            <span className="block text-[10px] text-slate-400 font-normal">
                              {c.qtdDespesas} {c.qtdDespesas === 1 ? 'custo' : 'custos'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-bold whitespace-nowrap">
                          <span className={superavit ? 'text-emerald-700' : 'text-rose-700'}>
                            {superavit ? '+' : ''}
                            {formatarMoeda(c.resultado)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-semibold ${
                              c.receitas === 0 && c.despesas === 0
                                ? 'bg-slate-50 text-slate-400 border-slate-200'
                                : superavit
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {c.receitas === 0 && c.despesas === 0 ? '-' : `${margem.toFixed(0)}%`}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-amber-600 whitespace-nowrap">
                          {formatarMoeda(c.pendenteReceber)}
                        </td>
                      </tr>
                    )
                  })}

                  {/* Linha Geral do Setor / Despesas Compartilhadas */}
                  {dadosPorCurso.geral.temLancamentos && (
                    <tr className="bg-slate-50/70 text-slate-700 italic border-t border-dashed border-slate-200">
                      <td className="py-3 px-4 font-medium text-slate-600">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-slate-400" />
                          <span>{dadosPorCurso.geral.nome}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-600">
                        {formatarMoeda(dadosPorCurso.geral.receitas)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-rose-600">
                        {formatarMoeda(dadosPorCurso.geral.despesas)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold">
                        <span
                          className={
                            dadosPorCurso.geral.resultado >= 0
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }
                        >
                          {dadosPorCurso.geral.resultado >= 0 ? '+' : ''}
                          {formatarMoeda(dadosPorCurso.geral.resultado)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">-</td>
                      <td className="py-3 px-4 text-right text-slate-400">-</td>
                    </tr>
                  )}
                </tbody>

                <tfoot className="bg-[#EA580C]/10 font-bold border-t-2 border-[#EA580C]/30 text-slate-900">
                  <tr>
                    <td className="py-3.5 px-4">TOTAL DO SETOR DE CURSOS</td>
                    <td className="py-3.5 px-4 text-right text-emerald-700 text-sm">
                      {formatarMoeda(dadosPorCurso.totalReceitas)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-rose-700 text-sm">
                      {formatarMoeda(dadosPorCurso.totalDespesas)}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right text-sm ${
                        dadosPorCurso.totalResultado >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {dadosPorCurso.totalResultado >= 0 ? '+' : ''}
                      {formatarMoeda(dadosPorCurso.totalResultado)}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-bold ${
                          dadosPorCurso.totalResultado >= 0
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-rose-100 text-rose-800 border-rose-300'
                        }`}
                      >
                        {dadosPorCurso.totalReceitas > 0
                          ? `${((dadosPorCurso.totalResultado / dadosPorCurso.totalReceitas) * 100).toFixed(0)}%`
                          : '0%'}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-right text-amber-700">
                      {formatarMoeda(
                        dadosPorCurso.cursos.reduce((sum, c) => sum + c.pendenteReceber, 0),
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </Card>

      {/* 6. COMPARAÇÃO ENTRE SETORES COM GRÁFICOS (Barras e Pizza) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* GRÁFICO 1: Barras Comparativas de Receitas x Despesas por Setor */}
        <Card className="border-[#E5E9F0] bg-white shadow-sm">
          <CardHeader className="pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
                <BarChartIcon className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-slate-800">
                  Comparativo: Receitas x Despesas por Setor
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Volume de faturamento comparado aos custos de cada unidade de negócio
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {!temDadosNoPeriodo ? (
              <div className="h-72 flex items-center justify-center text-slate-400 text-xs">
                Sem dados para exibir no período selecionado
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dadosGraficoBarras}
                    margin={{ top: 15, right: 10, left: 0, bottom: 25 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E9F0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      interval={0}
                      angle={-12}
                      textAnchor="end"
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickFormatter={(val) =>
                        `R$${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`
                      }
                    />
                    <Tooltip
                      formatter={(
                        val: number | string | readonly (number | string)[] | undefined,
                        name: string | undefined,
                      ) => {
                        const num = typeof val === 'number' ? val : Number(val || 0)
                        return [formatarMoeda(num), name || '']
                      }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      iconType="rect"
                      formatter={(val) => (
                        <span className="text-xs text-slate-700 font-medium">{val}</span>
                      )}
                    />
                    <Bar dataKey="Receitas" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="Despesas" fill="#EF4444" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Badges de resultado por setor */}
            <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {dadosPorSetor.map((item) => {
                const superavit = item.resultado >= 0
                return (
                  <div
                    key={item.key}
                    className="p-2.5 rounded-lg bg-slate-50 border border-slate-100"
                  >
                    <span className="text-[11px] font-semibold text-slate-700 block truncate">
                      {item.nome}
                    </span>
                    <p
                      className={`text-xs font-bold mt-1 ${
                        superavit ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {superavit ? '+' : ''}
                      {formatarMoeda(item.resultado)}
                    </p>
                    <p className="text-[10px] text-slate-400">Resultado</p>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* GRÁFICO 2: Distribuição Percentual de Receitas por Setor */}
        <Card className="border-[#E5E9F0] bg-white shadow-sm">
          <CardHeader className="pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-lg bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center">
                <PieChartIcon className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-slate-800">
                  Composição do Faturamento por Setor
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Participação percentual de cada unidade na receita total da Infolegis
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {totalReceitas === 0 ? (
              <div className="h-72 flex items-center justify-center text-slate-400 text-xs">
                Nenhuma receita registrada no período selecionado
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsPie>
                    <Pie
                      data={dadosGraficoPizza}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={85}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {dadosGraficoPizza.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(
                        val: number | string | readonly (number | string)[] | undefined,
                      ) => {
                        const num = typeof val === 'number' ? val : Number(val || 0)
                        return [formatarMoeda(num), 'Receita']
                      }}
                    />
                    <Legend
                      verticalAlign="bottom"
                      iconType="circle"
                      formatter={(val) => (
                        <span className="text-xs text-slate-700 font-medium">{val}</span>
                      )}
                    />
                  </RechartsPie>
                </ResponsiveContainer>
              </div>
            )}

            {/* Resumo percentual detalhado */}
            <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {dadosPorSetor.map((item) => {
                const percent =
                  totalReceitas > 0 ? ((item.receitas / totalReceitas) * 100).toFixed(1) : '0'
                return (
                  <div
                    key={item.key}
                    className="p-2.5 rounded-lg bg-slate-50 border border-slate-100"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: item.cor }}
                      />
                      <span className="text-[11px] font-semibold text-slate-700 truncate">
                        {item.nome}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900 mt-1">{percent}%</p>
                    <p className="text-[10px] text-slate-400">{formatarMoeda(item.receitas)}</p>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
