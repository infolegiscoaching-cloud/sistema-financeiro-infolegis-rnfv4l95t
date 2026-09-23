import { useState, useMemo, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import {
  Scale,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Filter,
  RefreshCw,
  Search,
  Calendar,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  FileSpreadsheet,
  Building2,
  Calculator,
  Megaphone,
  GraduationCap,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Handshake,
} from 'lucide-react'
import {
  formatarMoeda,
  formatarData,
  type Setor,
  type ContaReceber,
  type ContaPagar,
} from '@/types/financeiro'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { contasReceberService, contasPagarService } from '@/services/financeiro'

export interface PrestacaoContasModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mesPadrao?: string
}

interface ItemCruzado {
  id: string
  tipo: 'receita' | 'despesa'
  data: string
  descricao: string
  setor: Setor
  subsetor: string
  valor: number
  status: string
  contatoVinculado?: string
  numeroDoc?: string
}

export function PrestacaoContasModal({ open, onOpenChange, mesPadrao }: PrestacaoContasModalProps) {
  const { setores, setoresLista, obterNomeSetor, obterCorSetor, obterSubdivisoesDoSetor } =
    useConfiguracoes()
  const [receitas, setReceitas] = useState<ContaReceber[]>([])
  const [despesas, setDespesas] = useState<ContaPagar[]>([])
  const [loading, setLoading] = useState(false)

  // Filtros
  const [filtroSetor, setFiltroSetor] = useState<string>('todos')
  const [filtroSubsetor, setFiltroSubsetor] = useState<string>('todos')
  const [filtroPeriodo, setFiltroPeriodo] = useState<string>('mes') // 'mes' | 'todos' | 'personalizado'
  const [mesSelecionado, setMesSelecionado] = useState<string>(
    mesPadrao || new Date().toISOString().slice(0, 7),
  )
  const [dataInicio, setDataInicio] = useState<string>('')
  const [dataFim, setDataFim] = useState<string>('')
  const [busca, setBusca] = useState<string>('')
  const [tabAtiva, setTabAtiva] = useState<'geral' | 'comparativo' | 'receitas' | 'despesas'>(
    'geral',
  )

  // Carregar dados de receitas e despesas
  const carregarDados = async () => {
    setLoading(true)
    try {
      const [resReceitas, resDespesas] = await Promise.all([
        contasReceberService.listar(),
        contasPagarService.listar(),
      ])
      setReceitas(resReceitas)
      setDespesas(resDespesas)
    } catch (err) {
      console.error('Erro ao carregar dados para prestação de contas:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      carregarDados()
    }
  }, [open])

  // Quando o setor muda, reseta subsetor se não for compatível
  const handleSetorFilterChange = (novoSetor: string) => {
    setFiltroSetor(novoSetor)
    setFiltroSubsetor('todos')
  }

  // Lista de subsetores disponíveis de acordo com o setor selecionado
  const subsetoresDisponiveis = useMemo(() => {
    if (filtroSetor === 'todos') {
      const todos = new Set<string>()
      setoresLista.forEach((s) => {
        s.subdivisoes.forEach((sub) => todos.add(sub))
      })
      return Array.from(todos)
    }
    return obterSubdivisoesDoSetor(filtroSetor)
  }, [filtroSetor, setoresLista, obterSubdivisoesDoSetor])

  // Normalização do subsetor para Conta a Receber
  const getSubsetorReceita = (r: ContaReceber): string => {
    if (r.setor === 'cursos_treinamentos') {
      return (r.curso as string) || r.origem || 'Cursos e Treinamentos'
    }
    const subs = obterSubdivisoesDoSetor(r.setor)
    return r.origem || subs[0] || 'Geral'
  }

  // Normalização do subsetor para Conta a Pagar
  const getSubsetorDespesa = (d: ContaPagar): string => {
    if (d.setor === 'cursos_treinamentos') {
      return (d.curso as string) || d.origem || 'Cursos e Treinamentos'
    }
    const subs = obterSubdivisoesDoSetor(d.setor)
    return d.origem || subs[0] || 'Geral'
  }

  // Aplicação dos filtros em Receitas
  const receitasFiltradas = useMemo(() => {
    return receitas.filter((r) => {
      // Excluir vales/adiantamentos
      if (
        r.origem_vale ||
        r.tipo_lancamento === 'vale_adiantamento' ||
        r.status === 'renegociada'
      ) {
        return false
      }

      // Filtro de período
      if (filtroPeriodo === 'mes' && mesSelecionado) {
        if (!r.data_vencimento || !r.data_vencimento.startsWith(mesSelecionado)) {
          return false
        }
      } else if (filtroPeriodo === 'personalizado') {
        const dataVenc = r.data_vencimento ? r.data_vencimento.slice(0, 10) : ''
        if (dataInicio && dataVenc < dataInicio) return false
        if (dataFim && dataVenc > dataFim) return false
      }

      // Filtro de Setor
      if (filtroSetor !== 'todos' && r.setor !== filtroSetor) {
        return false
      }

      // Filtro de Subsetor
      if (filtroSubsetor !== 'todos') {
        const sub = getSubsetorReceita(r)
        if (sub.toLowerCase() !== filtroSubsetor.toLowerCase()) {
          return false
        }
      }

      // Busca textual
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchDesc = r.descricao.toLowerCase().includes(termo)
        const clienteNome = r.expand?.cliente?.nome || ''
        const matchCli = clienteNome.toLowerCase().includes(termo)
        const sub = getSubsetorReceita(r).toLowerCase()
        const matchSub = sub.includes(termo)
        if (!matchDesc && !matchCli && !matchSub) return false
      }

      return true
    })
  }, [
    receitas,
    filtroPeriodo,
    mesSelecionado,
    dataInicio,
    dataFim,
    filtroSetor,
    filtroSubsetor,
    busca,
  ])

  // Aplicação dos filtros em Despesas
  const despesasFiltradas = useMemo(() => {
    return despesas.filter((d) => {
      // Excluir vales/adiantamentos
      if (
        d.origem_vale ||
        d.tipo_lancamento === 'vale_adiantamento' ||
        d.tipo_saida === 'vale' ||
        d.tipo_saida === 'adiantamento'
      ) {
        return false
      }

      // Filtro de período
      if (filtroPeriodo === 'mes' && mesSelecionado) {
        if (!d.data_vencimento || !d.data_vencimento.startsWith(mesSelecionado)) {
          return false
        }
      } else if (filtroPeriodo === 'personalizado') {
        const dataVenc = d.data_vencimento ? d.data_vencimento.slice(0, 10) : ''
        if (dataInicio && dataVenc < dataInicio) return false
        if (dataFim && dataVenc > dataFim) return false
      }

      // Filtro de Setor
      if (filtroSetor !== 'todos' && d.setor !== filtroSetor) {
        return false
      }

      // Filtro de Subsetor
      if (filtroSubsetor !== 'todos') {
        const sub = getSubsetorDespesa(d)
        if (sub.toLowerCase() !== filtroSubsetor.toLowerCase()) {
          return false
        }
      }

      // Busca textual
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchDesc = d.descricao.toLowerCase().includes(termo)
        const fornecedorNome = d.expand?.fornecedor?.nome || ''
        const matchForn = fornecedorNome.toLowerCase().includes(termo)
        const sub = getSubsetorDespesa(d).toLowerCase()
        const matchSub = sub.includes(termo)
        if (!matchDesc && !matchForn && !matchSub) return false
      }

      return true
    })
  }, [
    despesas,
    filtroPeriodo,
    mesSelecionado,
    dataInicio,
    dataFim,
    filtroSetor,
    filtroSubsetor,
    busca,
  ])

  // Totais Gerais
  const totalReceitas = useMemo(() => {
    return receitasFiltradas.reduce((acc, r) => acc + Number(r.valor || 0), 0)
  }, [receitasFiltradas])

  const totalReceitasRecebidas = useMemo(() => {
    return receitasFiltradas
      .filter((r) => r.status === 'recebido')
      .reduce((acc, r) => {
        const rec =
          r.valor_recebido !== undefined &&
          r.valor_recebido !== null &&
          Number(r.valor_recebido) > 0
            ? Number(r.valor_recebido)
            : Number(r.valor || 0)
        return acc + rec
      }, 0)
  }, [receitasFiltradas])

  const totalDespesas = useMemo(() => {
    return despesasFiltradas.reduce((acc, d) => acc + Number(d.valor || 0), 0)
  }, [despesasFiltradas])

  const totalDespesasPagas = useMemo(() => {
    return despesasFiltradas
      .filter((d) => d.status === 'pago')
      .reduce((acc, d) => {
        const pago =
          d.valor_pago !== undefined && d.valor_pago !== null && Number(d.valor_pago) > 0
            ? Number(d.valor_pago)
            : Number(d.valor || 0)
        return acc + pago
      }, 0)
  }, [despesasFiltradas])

  const resultadoNominal = totalReceitas - totalDespesas
  const resultadoRealizado = totalReceitasRecebidas - totalDespesasPagas

  // Consolidação por Subsetor (cruzando receita x despesa)
  const consolidacaoPorSubsetor = useMemo(() => {
    const mapa = new Map<
      string,
      {
        setor: Setor
        subsetor: string
        receitaTotal: number
        receitaRealizada: number
        despesaTotal: number
        despesaRealizada: number
        qtdReceitas: number
        qtdDespesas: number
      }
    >()

    receitasFiltradas.forEach((r) => {
      const sub = getSubsetorReceita(r)
      const key = `${r.setor}__${sub}`
      const item = mapa.get(key) || {
        setor: r.setor,
        subsetor: sub,
        receitaTotal: 0,
        receitaRealizada: 0,
        despesaTotal: 0,
        despesaRealizada: 0,
        qtdReceitas: 0,
        qtdDespesas: 0,
      }
      item.receitaTotal += Number(r.valor || 0)
      if (r.status === 'recebido') {
        const v =
          r.valor_recebido !== undefined &&
          r.valor_recebido !== null &&
          Number(r.valor_recebido) > 0
            ? Number(r.valor_recebido)
            : Number(r.valor || 0)
        item.receitaRealizada += v
      }
      item.qtdReceitas += 1
      mapa.set(key, item)
    })

    despesasFiltradas.forEach((d) => {
      const sub = getSubsetorDespesa(d)
      const key = `${d.setor}__${sub}`
      const item = mapa.get(key) || {
        setor: d.setor,
        subsetor: sub,
        receitaTotal: 0,
        receitaRealizada: 0,
        despesaTotal: 0,
        despesaRealizada: 0,
        qtdReceitas: 0,
        qtdDespesas: 0,
      }
      item.despesaTotal += Number(d.valor || 0)
      if (d.status === 'pago') {
        const v =
          d.valor_pago !== undefined && d.valor_pago !== null && Number(d.valor_pago) > 0
            ? Number(d.valor_pago)
            : Number(d.valor || 0)
        item.despesaRealizada += v
      }
      item.qtdDespesas += 1
      mapa.set(key, item)
    })

    return Array.from(mapa.values()).sort(
      (a, b) => b.receitaTotal - b.despesaTotal - (a.receitaTotal - a.despesaTotal),
    )
  }, [receitasFiltradas, despesasFiltradas])

  // Lista unificada cronológica dos lançamentos cruzados para o relatório detalhado
  const lancamentosCruzados = useMemo<ItemCruzado[]>(() => {
    const list: ItemCruzado[] = []

    receitasFiltradas.forEach((r) => {
      list.push({
        id: `rec_${r.id}`,
        tipo: 'receita',
        data: r.data_vencimento,
        descricao: r.descricao,
        setor: r.setor,
        subsetor: getSubsetorReceita(r),
        valor: Number(r.valor || 0),
        status: r.status || 'pendente',
        contatoVinculado: r.expand?.cliente?.nome,
        numeroDoc: r.numero_documento || r.identificador_titulo,
      })
    })

    despesasFiltradas.forEach((d) => {
      list.push({
        id: `desp_${d.id}`,
        tipo: 'despesa',
        data: d.data_vencimento,
        descricao: d.descricao,
        setor: d.setor,
        subsetor: getSubsetorDespesa(d),
        valor: Number(d.valor || 0),
        status: d.status || 'pendente',
        contatoVinculado: d.expand?.fornecedor?.nome,
        numeroDoc: d.numero_documento,
      })
    })

    return list.sort((a, b) => (b.data || '').localeCompare(a.data || ''))
  }, [receitasFiltradas, despesasFiltradas])

  const getSetorIcon = (s: string) => {
    switch (s) {
      case 'contabil':
        return <Calculator className="h-3.5 w-3.5 mr-1" />
      case 'marketing':
        return <Megaphone className="h-3.5 w-3.5 mr-1" />
      case 'cursos_treinamentos':
        return <GraduationCap className="h-3.5 w-3.5 mr-1" />
      case 'certificado_digital':
        return <ShieldCheck className="h-3.5 w-3.5 mr-1" />
      default:
        return <Building2 className="h-3.5 w-3.5 mr-1" />
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-5xl bg-white border-[#E5E9F0] max-h-[92vh] overflow-y-auto p-4 sm:p-6 text-slate-800">
        <DialogHeader className="space-y-1.5 pb-3 border-b border-slate-100">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-[#0F4C81] to-[#00A3A1] text-white flex items-center justify-center shadow-md">
                <Scale className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  Prestação de Contas
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                    Cruzamento Receita × Despesa
                  </span>
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Visão consolidada por setor e subsetor: cruze a despesa lançada com a receita do
                  mesmo centro, evitando retrabalho e lançamentos duplicados.
                </DialogDescription>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={carregarDados}
              disabled={loading}
              className="h-8 text-xs text-slate-600 border-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar Dados
            </Button>
          </div>
        </DialogHeader>

        {/* BARRA DE FILTROS */}
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-3 mt-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Filter className="h-3.5 w-3.5 text-[#0F4C81]" />
            <span>Filtros de Cruzamento</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
            {/* Setor */}
            <div className="space-y-1">
              <Label className="text-[11px] font-medium text-slate-600">Setor</Label>
              <Select value={filtroSetor} onValueChange={handleSetorFilterChange}>
                <SelectTrigger className="h-8 bg-white border-slate-200 text-xs">
                  <SelectValue placeholder="Todos os Setores" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Setores
                  </SelectItem>
                  {Object.values(SETORES).map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-xs">
                      {s.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Subsetor dependente */}
            <div className="space-y-1">
              <Label className="text-[11px] font-medium text-slate-600">Subsetor / Origem</Label>
              <Select value={filtroSubsetor} onValueChange={setFiltroSubsetor}>
                <SelectTrigger className="h-8 bg-white border-slate-200 text-xs">
                  <SelectValue placeholder="Todos os Subsetores" />
                </SelectTrigger>
                <SelectContent className="bg-white max-h-56">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Subsetores
                  </SelectItem>
                  {subsetoresDisponiveis.map((sub) => (
                    <SelectItem key={sub} value={sub} className="text-xs">
                      {sub}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Período */}
            <div className="space-y-1">
              <Label className="text-[11px] font-medium text-slate-600">Período</Label>
              <Select value={filtroPeriodo} onValueChange={setFiltroPeriodo}>
                <SelectTrigger className="h-8 bg-white border-slate-200 text-xs">
                  <SelectValue placeholder="Período" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="mes" className="text-xs">
                    Mês Específico
                  </SelectItem>
                  <SelectItem value="personalizado" className="text-xs">
                    Data Personalizada
                  </SelectItem>
                  <SelectItem value="todos" className="text-xs">
                    Todo o Histórico
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Seletor dinâmico de data */}
            {filtroPeriodo === 'mes' ? (
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-slate-600">Mês de Referência</Label>
                <Input
                  type="month"
                  value={mesSelecionado}
                  onChange={(e) => setMesSelecionado(e.target.value)}
                  className="h-8 bg-white border-slate-200 text-xs"
                />
              </div>
            ) : filtroPeriodo === 'personalizado' ? (
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-slate-600">Intervalo</Label>
                <div className="flex items-center gap-1">
                  <Input
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className="h-8 bg-white border-slate-200 text-xs p-1"
                    title="Data Início"
                  />
                  <span className="text-slate-400 text-xs">a</span>
                  <Input
                    type="date"
                    value={dataFim}
                    onChange={(e) => setDataFim(e.target.value)}
                    className="h-8 bg-white border-slate-200 text-xs p-1"
                    title="Data Fim"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-slate-600">Busca Textual</Label>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <Input
                    placeholder="Descrição ou nome..."
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    className="h-8 pl-8 bg-white border-slate-200 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Segunda linha de busca se estiver em mês ou personalizado */}
          {filtroPeriodo !== 'todos' && (
            <div className="pt-2 border-t border-slate-200/60 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <Input
                  placeholder="Filtrar por texto na descrição, cliente ou fornecedor..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="h-8 pl-8 bg-white border-slate-200 text-xs"
                />
              </div>
              {(filtroSetor !== 'todos' || filtroSubsetor !== 'todos' || busca.trim()) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFiltroSetor('todos')
                    setFiltroSubsetor('todos')
                    setBusca('')
                  }}
                  className="h-8 text-[11px] text-slate-500 hover:text-slate-700"
                >
                  Limpar Filtros
                </Button>
              )}
            </div>
          )}
        </div>

        {/* CARDS COM TOTAIS CONSOLIDADOS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 my-3">
          {/* Receitas */}
          <div className="p-3.5 rounded-xl bg-gradient-to-br from-emerald-50 to-teal-50/40 border border-emerald-200/80 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wide flex items-center gap-1">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                Receita Lançada
              </span>
              <Badge className="bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0 border-0">
                {receitasFiltradas.length} itens
              </Badge>
            </div>
            <p className="text-xl font-bold text-emerald-700 mt-1">
              {formatarMoeda(totalReceitas)}
            </p>
            <p className="text-[10px] text-emerald-600/90 mt-0.5">
              Recebido: <strong>{formatarMoeda(totalReceitasRecebidas)}</strong>
            </p>
          </div>

          {/* Despesas */}
          <div className="p-3.5 rounded-xl bg-gradient-to-br from-rose-50 to-orange-50/40 border border-rose-200/80 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-rose-800 uppercase tracking-wide flex items-center gap-1">
                <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
                Despesa Lançada
              </span>
              <Badge className="bg-rose-100 text-rose-800 text-[10px] px-1.5 py-0 border-0">
                {despesasFiltradas.length} itens
              </Badge>
            </div>
            <p className="text-xl font-bold text-rose-700 mt-1">{formatarMoeda(totalDespesas)}</p>
            <p className="text-[10px] text-rose-600/90 mt-0.5">
              Pago: <strong>{formatarMoeda(totalDespesasPagas)}</strong>
            </p>
          </div>

          {/* Resultado Nominal */}
          <div
            className={`p-3.5 rounded-xl border shadow-2xs ${
              resultadoNominal >= 0
                ? 'bg-gradient-to-br from-sky-50 to-blue-50/40 border-sky-200/80 text-sky-900'
                : 'bg-gradient-to-br from-amber-50 to-red-50/40 border-amber-200/80 text-amber-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide flex items-center gap-1">
                <DollarSign className="h-3.5 w-3.5" />
                Resultado Projetado
              </span>
              {resultadoNominal >= 0 ? (
                <ArrowUpRight className="h-4 w-4 text-emerald-600" />
              ) : (
                <ArrowDownRight className="h-4 w-4 text-rose-600" />
              )}
            </div>
            <p
              className={`text-xl font-bold mt-1 ${
                resultadoNominal >= 0 ? 'text-[#0F4C81]' : 'text-rose-600'
              }`}
            >
              {formatarMoeda(resultadoNominal)}
            </p>
            <p className="text-[10px] opacity-80 mt-0.5">Receita Total − Despesa Total</p>
          </div>

          {/* Resultado Realizado */}
          <div
            className={`p-3.5 rounded-xl border shadow-2xs ${
              resultadoRealizado >= 0
                ? 'bg-gradient-to-br from-teal-50 to-emerald-50/40 border-teal-200/80 text-teal-900'
                : 'bg-gradient-to-br from-rose-50 to-red-50/40 border-rose-200/80 text-rose-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Resultado Liquidado
              </span>
              {resultadoRealizado >= 0 ? (
                <Badge className="bg-teal-100 text-teal-800 text-[10px] px-1.5 py-0 border-0">
                  Superávit
                </Badge>
              ) : (
                <Badge className="bg-rose-100 text-rose-800 text-[10px] px-1.5 py-0 border-0">
                  Déficit
                </Badge>
              )}
            </div>
            <p
              className={`text-xl font-bold mt-1 ${
                resultadoRealizado >= 0 ? 'text-[#00A3A1]' : 'text-rose-600'
              }`}
            >
              {formatarMoeda(resultadoRealizado)}
            </p>
            <p className="text-[10px] opacity-80 mt-0.5">Efetivamente recebido − pago</p>
          </div>
        </div>

        {/* NAVEGAÇÃO ENTRE ABAS DO RELATÓRIO */}
        <div className="flex items-center gap-1 border-b border-slate-200 text-xs font-medium mt-2">
          <button
            type="button"
            onClick={() => setTabAtiva('geral')}
            className={`px-3 py-2 border-b-2 font-semibold transition-colors flex items-center gap-1.5 ${
              tabAtiva === 'geral'
                ? 'border-[#0F4C81] text-[#0F4C81]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Consolidação por Subsetor ({consolidacaoPorSubsetor.length})
          </button>
          <button
            type="button"
            onClick={() => setTabAtiva('comparativo')}
            className={`px-3 py-2 border-b-2 font-semibold transition-colors flex items-center gap-1.5 ${
              tabAtiva === 'comparativo'
                ? 'border-[#0F4C81] text-[#0F4C81]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            Lado a Lado (Receita × Despesa)
          </button>
          <button
            type="button"
            onClick={() => setTabAtiva('receitas')}
            className={`px-3 py-2 border-b-2 font-semibold transition-colors flex items-center gap-1.5 ${
              tabAtiva === 'receitas'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            Receitas Detalhadas ({receitasFiltradas.length})
          </button>
          <button
            type="button"
            onClick={() => setTabAtiva('despesas')}
            className={`px-3 py-2 border-b-2 font-semibold transition-colors flex items-center gap-1.5 ${
              tabAtiva === 'despesas'
                ? 'border-rose-600 text-rose-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
            Despesas Detalhadas ({despesasFiltradas.length})
          </button>
        </div>

        {/* CONTEÚDO DA ABA ATIVA */}
        <div className="pt-3">
          {/* TAB 1: CONSOLIDAÇÃO POR SUBSETOR */}
          {tabAtiva === 'geral' && (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3 text-left">Setor</th>
                      <th className="py-2.5 px-3 text-left">Subsetor / Origem</th>
                      <th className="py-2.5 px-3 text-right text-emerald-700">Receita Lançada</th>
                      <th className="py-2.5 px-3 text-right text-rose-700">Despesa Lançada</th>
                      <th className="py-2.5 px-3 text-right font-bold text-slate-800">
                        Saldo Projetado
                      </th>
                      <th className="py-2.5 px-3 text-right text-teal-700">Saldo Liquidado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {consolidacaoPorSubsetor.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          Nenhum lançamento de receita ou despesa encontrado para os filtros
                          selecionados.
                        </td>
                      </tr>
                    ) : (
                      consolidacaoPorSubsetor.map((item, idx) => {
                        const corInfo = obterCorSetor(item.setor)
                        const nomeSetor = obterNomeSetor(item.setor)
                        const saldoNominal = item.receitaTotal - item.despesaTotal
                        const saldoRealizado = item.receitaRealizada - item.despesaRealizada

                        return (
                          <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold"
                                style={{
                                  backgroundColor: corInfo.corBg,
                                  color: corInfo.cor,
                                }}
                              >
                                {getSetorIcon(item.setor)}
                                {nomeSetor}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-800">
                              <div className="flex items-center gap-1.5">
                                <span>{item.subsetor}</span>
                                <span className="text-[10px] text-slate-400 font-normal">
                                  ({item.qtdReceitas} rec. / {item.qtdDespesas} desp.)
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 whitespace-nowrap">
                              {formatarMoeda(item.receitaTotal)}
                              {item.receitaRealizada > 0 && (
                                <div className="text-[10px] text-emerald-600/80 font-normal">
                                  Liq.: {formatarMoeda(item.receitaRealizada)}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-rose-700 whitespace-nowrap">
                              {formatarMoeda(item.despesaTotal)}
                              {item.despesaRealizada > 0 && (
                                <div className="text-[10px] text-rose-600/80 font-normal">
                                  Liq.: {formatarMoeda(item.despesaRealizada)}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                              <span
                                className={saldoNominal >= 0 ? 'text-emerald-700' : 'text-rose-600'}
                              >
                                {formatarMoeda(saldoNominal)}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                              <span
                                className={saldoRealizado >= 0 ? 'text-teal-700' : 'text-rose-600'}
                              >
                                {formatarMoeda(saldoRealizado)}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                  {consolidacaoPorSubsetor.length > 0 && (
                    <tfoot className="bg-slate-50 font-bold border-t border-slate-200 text-slate-900">
                      <tr>
                        <td colSpan={2} className="py-2.5 px-3 text-left">
                          TOTAL CONSOLIDADO
                        </td>
                        <td className="py-2.5 px-3 text-right text-emerald-700 whitespace-nowrap">
                          {formatarMoeda(totalReceitas)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-rose-700 whitespace-nowrap">
                          {formatarMoeda(totalDespesas)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right whitespace-nowrap ${
                            resultadoNominal >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {formatarMoeda(resultadoNominal)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right whitespace-nowrap ${
                            resultadoRealizado >= 0 ? 'text-teal-700' : 'text-rose-600'
                          }`}
                        >
                          {formatarMoeda(resultadoRealizado)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: LADO A LADO (RECEITA × DESPESA) */}
          {tabAtiva === 'comparativo' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Coluna Receitas */}
              <div className="border border-emerald-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                <div className="bg-emerald-50/80 px-3.5 py-2.5 border-b border-emerald-200 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-xs">
                    <TrendingUp className="h-4 w-4 text-emerald-600" />
                    <span>Receitas do Filtro</span>
                  </div>
                  <span className="text-xs font-bold text-emerald-700">
                    {formatarMoeda(totalReceitas)}
                  </span>
                </div>
                <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 text-xs">
                  {receitasFiltradas.length === 0 ? (
                    <p className="p-6 text-center text-slate-400">Nenhuma receita encontrada.</p>
                  ) : (
                    receitasFiltradas.map((r) => (
                      <div
                        key={r.id}
                        className="p-2.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-slate-800 truncate">{r.descricao}</p>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mt-0.5">
                            <span>{formatarData(r.data_vencimento)}</span>
                            <span>&bull;</span>
                            <span className="text-teal-700 font-medium truncate">
                              {getSubsetorReceita(r)}
                            </span>
                            {r.expand?.cliente && (
                              <>
                                <span>&bull;</span>
                                <span className="truncate">{r.expand.cliente.nome}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-bold text-emerald-600 block">
                            {formatarMoeda(Number(r.valor || 0))}
                          </span>
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${
                              r.status === 'recebido'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {r.status === 'recebido' ? 'Recebido' : 'Pendente'}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Coluna Despesas */}
              <div className="border border-rose-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                <div className="bg-rose-50/80 px-3.5 py-2.5 border-b border-rose-200 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-rose-800 font-bold text-xs">
                    <TrendingDown className="h-4 w-4 text-rose-600" />
                    <span>Despesas do Filtro</span>
                  </div>
                  <span className="text-xs font-bold text-rose-700">
                    {formatarMoeda(totalDespesas)}
                  </span>
                </div>
                <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 text-xs">
                  {despesasFiltradas.length === 0 ? (
                    <p className="p-6 text-center text-slate-400">Nenhuma despesa encontrada.</p>
                  ) : (
                    despesasFiltradas.map((d) => (
                      <div
                        key={d.id}
                        className="p-2.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-slate-800 truncate">{d.descricao}</p>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mt-0.5">
                            <span>{formatarData(d.data_vencimento)}</span>
                            <span>&bull;</span>
                            <span className="text-rose-700 font-medium truncate">
                              {getSubsetorDespesa(d)}
                            </span>
                            {d.expand?.fornecedor && (
                              <>
                                <span>&bull;</span>
                                <span className="truncate">{d.expand.fornecedor.nome}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-bold text-rose-600 block">
                            {formatarMoeda(Number(d.valor || 0))}
                          </span>
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${
                              d.status === 'pago'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {d.status === 'pago' ? 'Pago' : 'Pendente'}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: RECEITAS DETALHADAS */}
          {tabAtiva === 'receitas' && (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3 text-left">Vencimento</th>
                      <th className="py-2.5 px-3 text-left">Descrição</th>
                      <th className="py-2.5 px-3 text-left">Cliente</th>
                      <th className="py-2.5 px-3 text-left">Setor</th>
                      <th className="py-2.5 px-3 text-left">Subsetor</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      <th className="py-2.5 px-3 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {receitasFiltradas.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          Nenhuma receita para os filtros selecionados.
                        </td>
                      </tr>
                    ) : (
                      receitasFiltradas.map((r) => {
                        const corInfo = obterCorSetor(r.setor)
                        const nomeSetor = obterNomeSetor(r.setor)
                        return (
                          <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                              {formatarData(r.data_vencimento)}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-900">{r.descricao}</td>
                            <td className="py-2 px-3 text-slate-600">
                              {r.expand?.cliente?.nome || '-'}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold"
                                style={{
                                  backgroundColor: corInfo.corBg,
                                  color: corInfo.cor,
                                }}
                              >
                                {getSetorIcon(r.setor)}
                                {nomeSetor}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-slate-700 font-medium">
                              {getSubsetorReceita(r)}
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap">
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                                  r.status === 'recebido'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {r.status === 'recebido' ? 'Recebido' : 'Pendente'}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-emerald-600 whitespace-nowrap">
                              {formatarMoeda(Number(r.valor || 0))}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: DESPESAS DETALHADAS */}
          {tabAtiva === 'despesas' && (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3 text-left">Vencimento</th>
                      <th className="py-2.5 px-3 text-left">Descrição</th>
                      <th className="py-2.5 px-3 text-left">Fornecedor</th>
                      <th className="py-2.5 px-3 text-left">Setor</th>
                      <th className="py-2.5 px-3 text-left">Subsetor</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      <th className="py-2.5 px-3 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {despesasFiltradas.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          Nenhuma despesa para os filtros selecionados.
                        </td>
                      </tr>
                    ) : (
                      despesasFiltradas.map((d) => {
                        const corInfo = obterCorSetor(d.setor)
                        const nomeSetor = obterNomeSetor(d.setor)
                        return (
                          <tr key={d.id} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                              {formatarData(d.data_vencimento)}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-900">{d.descricao}</td>
                            <td className="py-2 px-3 text-slate-600">
                              {d.expand?.fornecedor?.nome || '-'}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold"
                                style={{
                                  backgroundColor: corInfo.corBg,
                                  color: corInfo.cor,
                                }}
                              >
                                {getSetorIcon(d.setor)}
                                {nomeSetor}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-slate-700 font-medium">
                              {getSubsetorDespesa(d)}
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap">
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                                  d.status === 'pago'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {d.status === 'pago' ? 'Pago' : 'Pendente'}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-rose-600 whitespace-nowrap">
                              {formatarMoeda(Number(d.valor || 0))}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Mostrando <strong>{receitasFiltradas.length}</strong> receitas e{' '}
            <strong>{despesasFiltradas.length}</strong> despesas cruzadas.
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 text-xs border-slate-200"
          >
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
