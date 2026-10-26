import { useState, useEffect, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Clock,
  Calendar,
  CheckCircle2,
  Check,
  Search,
  RefreshCw,
  Building2,
  Calculator,
  Megaphone,
  GraduationCap,
  ShieldCheck,
  RotateCcw,
  Loader2,
  Filter,
  DollarSign,
  AlertCircle,
  FileText,
  CalendarClock,
  ArrowUpRight,
  TrendingUp,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { useRealtime } from '@/hooks/use-realtime'
import { contasReceberService } from '@/services/financeiro'
import { contasService } from '@/services/contas'
import { clientesService } from '@/services/clientes'
import { recibosService } from '@/services/recibos'
import { calcularValorReciboContaReceber } from '@/services/recibosRegras'
import { ReciboModal } from '@/components/ReciboModal'
import { AvisoCobrancaModal } from '@/components/AvisoCobrancaModal'
import { MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  formatarMoeda,
  formatarData,
  SETORES,
  TIPOS_PAGAMENTO,
  type Setor,
  type ContaReceber,
  type ContaBancaria,
  type Cliente,
  type TipoPagamentoReceber,
  type Recibo,
} from '@/types/financeiro'
import { cn } from '@/lib/utils'
import { calcularUrgenciaConta } from '@/utils/datasFinanceiras'

type AtalhoPeriodo = 'todos' | 'mes_atual' | 'mes_anterior' | 'ano_atual' | 'personalizado'
type TabVisualizacao = 'todas' | 'vencidas' | 'vencendo_7' | 'vencendo_15' | 'futuras'

interface UrgenciaConta {
  dias: number // negativo = vencido há X dias, 0 = vence hoje, positivo = vence em X dias
  diasAbs: number
  nivel: 'vencida' | 'hoje' | 'urgente_7' | 'alerta_15' | 'futura'
  textoBadge: string
  corClass: string
  badgeClass: string
  rowBorderClass: string
}

export default function ContasEmAtraso() {
  const { toast } = useToast()
  const { selectedMonth, currentOption } = useMonthFilter()

  // Estados dos dados principais
  const [receitas, setReceitas] = useState<ContaReceber[]>([])
  const [contas, setContas] = useState<ContaBancaria[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [loading, setLoading] = useState(true)
  const [atualizando, setAtualizando] = useState(false)

  // Filtros de período (inicia em 'todos' para ver atrasadas históricas completas sem cortar o passado)
  const [atalhoAtivo, setAtalhoAtivo] = useState<AtalhoPeriodo>('todos')
  const [dataInicio, setDataInicio] = useState('')
  const [dataFim, setDataFim] = useState('')

  // Filtros de conteúdo
  const [busca, setBusca] = useState('')
  const [filtroSetor, setFiltroSetor] = useState<string>('todos')
  const [filtroCliente, setFiltroCliente] = useState<string>('todos')
  const [tabAtiva, setTabAtiva] = useState<TabVisualizacao>('todas')

  // Modal rápido de Marcar como Recebido (consistente com Contas a Receber)
  const [modalMarcarRecebidoAberto, setModalMarcarRecebidoAberto] = useState(false)
  const [itemParaReceber, setItemParaReceber] = useState<ContaReceber | null>(null)
  const [tipoPagamentoModal, setTipoPagamentoModal] = useState<TipoPagamentoReceber>('pix')
  const [valorRecebidoModal, setValorRecebidoModal] = useState<string>('')
  const [numeroDocumentoModal, setNumeroDocumentoModal] = useState<string>('')
  const [contaModalId, setContaModalId] = useState<string>('nenhuma')
  const [dataRecebimentoModal, setDataRecebimentoModal] = useState('')
  const [gerarReciboAoReceber, setGerarReciboAoReceber] = useState(true)
  const [salvandoRecebimento, setSalvandoRecebimento] = useState(false)

  // Desconto / Juros no Recebimento
  const [tipoAjusteModal, setTipoAjusteModal] = useState<'nenhum' | 'desconto' | 'juros'>('nenhum')
  const [modoAjusteModal, setModoAjusteModal] = useState<'reais' | 'percentual'>('reais')
  const [valorAjusteInputModal, setValorAjusteInputModal] = useState<string>('')
  const [editouValorManual, setEditouValorManual] = useState<boolean>(false)

  // Recibo Modal
  const [reciboModalAberto, setReciboModalAberto] = useState(false)
  const [reciboSelecionado, setReciboSelecionado] = useState<Recibo | null>(null)

  // Aviso de Cobrança Modal
  const [avisoModalAberto, setAvisoModalAberto] = useState(false)
  const [avisoContaPrincipal, setAvisoContaPrincipal] = useState<ContaReceber | null>(null)
  const [avisoPendenciasCliente, setAvisoPendenciasCliente] = useState<ContaReceber[]>([])
  const [avisoCliente, setAvisoCliente] = useState<Cliente | null>(null)

  // Atualizar quando o mês do filtro global mudar e o atalho selecionado for mes_atual
  useEffect(() => {
    if (atalhoAtivo === 'mes_atual') {
      const [y, m] = selectedMonth.split('-').map(Number)
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
      setDataInicio(`${y}-${String(m).padStart(2, '0')}-01`)
      setDataFim(`${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`)
    }
  }, [selectedMonth, atalhoAtivo])

  // Atalhos de período consistentes com Relatórios / Relatório de Comissões
  const aplicarAtalho = (atalho: AtalhoPeriodo) => {
    setAtalhoAtivo(atalho)
    const [refY, refM] = selectedMonth.split('-').map(Number)
    const refYear = refY || new Date().getFullYear()
    const refMonth = refM || new Date().getMonth() + 1

    if (atalho === 'todos') {
      setDataInicio('')
      setDataFim('')
    } else if (atalho === 'mes_atual') {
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
    } else if (atalho === 'ano_atual') {
      setDataInicio(`${refYear}-01-01`)
      setDataFim(`${refYear}-12-31`)
    }
  }

  // Carregar dados de Contas a Receber (somente pendentes para esta tela de cobrança)
  const carregarDados = useCallback(async () => {
    setAtualizando(true)
    try {
      const [receberList, contasBancariasList, clientesList] = await Promise.all([
        contasReceberService.listar({
          filter: "status = 'pendente'",
          sort: 'data_vencimento',
        }),
        contasService.listar(),
        clientesService.listar(),
      ])

      setReceitas(receberList)
      setContas(contasBancariasList)
      setClientes(clientesList)
    } catch (err) {
      console.error('Erro ao carregar cobranças em atraso:', err)
      toast({
        title: 'Erro ao carregar dados',
        description: 'Não foi possível carregar os títulos a receber do servidor.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
      setAtualizando(false)
    }
  }, [toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Subscrições em Tempo Real (PocketBase Realtime)
  useRealtime<ContaReceber>('contas_receber', () => {
    carregarDados()
  })
  useRealtime<ContaBancaria>('contas_bancarias', () => {
    carregarDados()
  })
  useRealtime<Cliente>('clientes', () => {
    carregarDados()
  })

  // Cálculo de Urgência por Vencimento (utiliza o helper centralizado infalível)
  const calcularUrgencia = useCallback((dataStr: string): UrgenciaConta => {
    const urg = calcularUrgenciaConta(dataStr)
    return {
      dias: urg.dias,
      diasAbs: urg.diasAbs,
      nivel: urg.nivel,
      textoBadge:
        urg.dias < 0
          ? urg.diasAbs === 1
            ? '1 dia em atraso'
            : `${urg.diasAbs} dias em atraso`
          : urg.textoBadge,
      corClass: urg.corClass,
      badgeClass: urg.badgeClass,
      rowBorderClass: urg.rowBorderClass,
    }
  }, [])

  // Lista com cálculo de urgência anexado
  const contasComUrgencia = useMemo(() => {
    return receitas
      .filter((r) => !r.origem_vale && r.tipo_lancamento !== 'estorno_vale')
      .map((r) => ({
        ...r,
        urgencia: calcularUrgencia(r.data_vencimento),
      }))
  }, [receitas, calcularUrgencia])

  // Contas vencidas e a vencer para cards de topo
  const contasVencidasGerais = useMemo(() => {
    return contasComUrgencia.filter((c) => c.urgencia.dias < 0)
  }, [contasComUrgencia])

  const contasVenceHojeGerais = useMemo(() => {
    return contasComUrgencia.filter((c) => c.urgencia.dias === 0)
  }, [contasComUrgencia])

  const contasProximos7DiasGerais = useMemo(() => {
    return contasComUrgencia.filter((c) => c.urgencia.dias > 0 && c.urgencia.dias <= 7)
  }, [contasComUrgencia])

  const contasProximos15DiasGerais = useMemo(() => {
    return contasComUrgencia.filter((c) => c.urgencia.dias > 0 && c.urgencia.dias <= 15)
  }, [contasComUrgencia])

  // Totalizadores de topo (Cards) - Consideram saldo_restante quando > 0 para consistência com Contas a Receber
  const totalEmAtraso = useMemo(() => {
    return contasVencidasGerais.reduce((sum, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null && Number(c.saldo_restante) > 0
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return sum + saldo
    }, 0)
  }, [contasVencidasGerais])

  const totalAVencer15Dias = useMemo(() => {
    return contasProximos15DiasGerais.reduce((sum, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null && Number(c.saldo_restante) > 0
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return sum + saldo
    }, 0)
  }, [contasProximos15DiasGerais])

  const totalVenceHoje = useMemo(() => {
    return contasVenceHojeGerais.reduce((sum, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null && Number(c.saldo_restante) > 0
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return sum + saldo
    }, 0)
  }, [contasVenceHojeGerais])

  const totalProximos7Dias = useMemo(() => {
    return contasProximos7DiasGerais.reduce((sum, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null && Number(c.saldo_restante) > 0
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return sum + saldo
    }, 0)
  }, [contasProximos7DiasGerais])

  // Filtragem dos itens exibidos na tabela/lista
  const contasFiltradas = useMemo(() => {
    return contasComUrgencia.filter((c) => {
      // Filtro por Aba de Visualização
      if (tabAtiva === 'vencidas') {
        if (c.urgencia.dias >= 0) return false
      } else if (tabAtiva === 'vencendo_7') {
        if (c.urgencia.dias < 0 || c.urgencia.dias > 7) return false
      } else if (tabAtiva === 'vencendo_15') {
        if (c.urgencia.dias < 0 || c.urgencia.dias > 15) return false
      } else if (tabAtiva === 'futuras') {
        if (c.urgencia.dias <= 15) return false
      }

      // Filtro por Período de Vencimento (dataInicio / dataFim)
      if (dataInicio && c.data_vencimento) {
        const vDate = c.data_vencimento.slice(0, 10)
        if (vDate < dataInicio) return false
      }
      if (dataFim && c.data_vencimento) {
        const vDate = c.data_vencimento.slice(0, 10)
        if (vDate > dataFim) return false
      }

      // Filtro por Setor
      if (filtroSetor !== 'todos' && c.setor !== filtroSetor) {
        return false
      }

      // Filtro por Cliente
      if (filtroCliente !== 'todos') {
        if (filtroCliente === 'sem_cliente' && c.cliente) return false
        if (filtroCliente !== 'sem_cliente' && c.cliente !== filtroCliente) return false
      }

      // Busca textual ampla
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const clienteNome = (c.expand?.cliente?.nome || '').toLowerCase()
        const clienteDoc = (c.expand?.cliente?.cpf_cnpj || '').toLowerCase()
        const contaNome = (c.expand?.conta?.nome || '').toLowerCase()
        const desc = (c.descricao || '').toLowerCase()
        const origem = (c.origem || '').toLowerCase()
        const curso = (c.curso || '').toLowerCase()
        const setorNome = (SETORES[c.setor]?.nome || '').toLowerCase()
        const tipoPag = (c.tipo_pagamento || '').toLowerCase()

        const match =
          desc.includes(termo) ||
          origem.includes(termo) ||
          curso.includes(termo) ||
          setorNome.includes(termo) ||
          clienteNome.includes(termo) ||
          clienteDoc.includes(termo) ||
          contaNome.includes(termo) ||
          tipoPag.includes(termo)

        if (!match) return false
      }

      return true
    })
  }, [contasComUrgencia, tabAtiva, dataInicio, dataFim, filtroSetor, filtroCliente, busca])

  // Total dos itens filtrados atualmente visíveis (considerando saldo_restante para títulos com baixa parcial)
  const totalFiltrado = useMemo(() => {
    return contasFiltradas.reduce((sum, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null && Number(c.saldo_restante) > 0
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return sum + saldo
    }, 0)
  }, [contasFiltradas])

  // Abertura do modal de Quitação / Recebimento
  const handleAbrirMarcarComoRecebido = (item: ContaReceber) => {
    setItemParaReceber(item)
    const valorNumGravado =
      item.valor_recebido !== undefined && item.valor_recebido !== null
        ? Number(item.valor_recebido)
        : 0
    const valorInicial = valorNumGravado > 0 ? String(valorNumGravado) : String(item.valor ?? '')
    setValorRecebidoModal(valorInicial)
    setEditouValorManual(false)

    if (item.tipo_ajuste && item.tipo_ajuste !== 'nenhum') {
      setTipoAjusteModal(item.tipo_ajuste)
      setModoAjusteModal(item.tipo_valor_ajuste || 'reais')
      setValorAjusteInputModal(
        item.ajuste_original_input !== undefined && item.ajuste_original_input !== null
          ? String(item.ajuste_original_input)
          : item.valor_ajuste !== undefined && item.valor_ajuste !== null
            ? String(item.valor_ajuste)
            : '',
      )
    } else {
      setTipoAjusteModal('nenhum')
      setModoAjusteModal('reais')
      setValorAjusteInputModal('')
    }

    const docBoletoInicial =
      item.tipo_pagamento === 'boleto'
        ? item.numero_documento || item.identificador_titulo || ''
        : item.numero_documento || ''
    setNumeroDocumentoModal(docBoletoInicial)

    const today = new Date().toISOString().slice(0, 10)
    setDataRecebimentoModal(today)
    setContaModalId(item.conta || (contas.length > 0 ? contas[0].id : 'nenhuma'))
    setTipoPagamentoModal(item.tipo_pagamento || 'pix')
    setModalMarcarRecebidoAberto(true)
  }

  // Recalcular valor recebido em tempo real com base no tipo de ajuste e modo (R$ / %)
  const aplicarCalculoAjuste = (
    novoTipo: 'nenhum' | 'desconto' | 'juros',
    novoModo: 'reais' | 'percentual',
    novoInput: string,
    manterManual = false,
  ) => {
    if (!itemParaReceber) return
    const valorOriginal = Number(itemParaReceber.valor || 0)
    const valInput = parseFloat(novoInput.replace(',', '.'))

    if (manterManual && editouValorManual) {
      return
    }

    if (novoTipo === 'nenhum' || isNaN(valInput) || valInput <= 0) {
      setValorRecebidoModal(valorOriginal > 0 ? valorOriginal.toFixed(2) : '')
      return
    }

    let deltaEmReais = 0
    if (novoModo === 'reais') {
      deltaEmReais = valInput
    } else {
      deltaEmReais = (valorOriginal * valInput) / 100
    }

    let resultadoFinal = valorOriginal
    if (novoTipo === 'desconto') {
      resultadoFinal = Math.max(0.01, valorOriginal - deltaEmReais)
    } else if (novoTipo === 'juros') {
      resultadoFinal = valorOriginal + deltaEmReais
    }

    setValorRecebidoModal(resultadoFinal.toFixed(2))
    setEditouValorManual(false)
  }

  // Confirmação do Recebimento (Reutilizando a regra estrita de Contas a Receber)
  const handleConfirmarRecebimento = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!itemParaReceber) return

    const parsedModal =
      valorRecebidoModal.trim() !== '' ? parseFloat(valorRecebidoModal.replace(',', '.')) : NaN
    // Gravar valor_recebido como o valor digitado se > 0, senão o valor nominal da conta — nunca zero.
    const valorRecebidoNum =
      !isNaN(parsedModal) && parsedModal > 0
        ? parsedModal
        : itemParaReceber.valor > 0
          ? itemParaReceber.valor
          : 0.01

    if (isNaN(valorRecebidoNum) || valorRecebidoNum <= 0) {
      toast({
        title: 'Valor recebido inválido',
        description: 'Informe um valor numérico válido maior que zero.',
        variant: 'destructive',
      })
      return
    }

    // Regras de número do documento:
    // Se boleto: documento digitado ou existente / identificador_titulo; NUNCA conta bancária
    // Se cartao, pix, dinheiro: referenciar conta bancária / caixa
    const contaSelecionadaObj = contas.find((c) => c.id === contaModalId)
    let numeroDocFinal = ''
    if (tipoPagamentoModal === 'boleto') {
      numeroDocFinal =
        numeroDocumentoModal.trim() ||
        itemParaReceber.numero_documento ||
        itemParaReceber.identificador_titulo ||
        ''
    } else {
      const nomeContaRef = contaSelecionadaObj
        ? `${contaSelecionadaObj.nome}${contaSelecionadaObj.instituicao ? ` — ${contaSelecionadaObj.instituicao}` : ''}`
        : 'Conta Não Informada'
      const prefixoForma =
        tipoPagamentoModal === 'pix'
          ? 'PIX'
          : tipoPagamentoModal === 'cartao'
            ? 'Cartão'
            : tipoPagamentoModal === 'dinheiro'
              ? 'Dinheiro'
              : tipoPagamentoModal.toUpperCase()
      numeroDocFinal = `${prefixoForma} — ${nomeContaRef}`
    }

    setSalvandoRecebimento(true)
    try {
      const dataFinal = dataRecebimentoModal || new Date().toISOString().slice(0, 10)
      const dataRecebimentoIso = `${dataFinal} 12:00:00.000Z`
      const numeroDocLimpo = numeroDocFinal.trim()

      // Calcular valor_ajuste em reais e guardar input original
      const valorNominal = Number(itemParaReceber.valor || 0)
      const inputAjusteNum = parseFloat(valorAjusteInputModal.replace(',', '.'))
      let valorAjusteReais: number | null = null
      let ajusteOriginalInputFinal: number | null = null

      if (tipoAjusteModal !== 'nenhum' && !isNaN(inputAjusteNum) && inputAjusteNum > 0) {
        ajusteOriginalInputFinal = inputAjusteNum
        if (modoAjusteModal === 'reais') {
          valorAjusteReais = inputAjusteNum
        } else {
          valorAjusteReais = Number(((valorNominal * inputAjusteNum) / 100).toFixed(2))
        }
      } else if (Math.abs(valorRecebidoNum - valorNominal) > 0.01) {
        const dif = valorRecebidoNum - valorNominal
        if (dif > 0) {
          valorAjusteReais = Number(dif.toFixed(2))
        } else {
          valorAjusteReais = Number(Math.abs(dif).toFixed(2))
        }
      }

      await contasReceberService.atualizar(itemParaReceber.id, {
        status: 'recebido',
        data_recebimento: dataRecebimentoIso,
        valor_recebido: valorRecebidoNum,
        numero_documento: numeroDocLimpo || null,
        tipo_ajuste: tipoAjusteModal !== 'nenhum' ? tipoAjusteModal : null,
        valor_ajuste: valorAjusteReais,
        tipo_valor_ajuste: tipoAjusteModal !== 'nenhum' ? modoAjusteModal : null,
        ajuste_original_input: ajusteOriginalInputFinal,
        tipo_pagamento: tipoPagamentoModal,
        conta: contaModalId !== 'nenhuma' ? contaModalId : null,
      })

      // Gerar recibo vinculado se marcado e ainda não existir
      let reciboGerado: Recibo | null = null
      if (gerarReciboAoReceber) {
        try {
          const existente = await recibosService.buscarPorReferencia(itemParaReceber.id)
          if (!existente) {
            const clienteNome = itemParaReceber.expand?.cliente?.nome || 'Cliente / Aluno'
            const docCliente = itemParaReceber.expand?.cliente?.cpf_cnpj || ''
            reciboGerado = await recibosService.criar({
              tipo: 'Vinculado',
              origem: 'Contas a Receber',
              natureza: 'Entrada',
              referencia_id: itemParaReceber.id,
              nome_pessoa: clienteNome,
              documento: docCliente,
              valor: calcularValorReciboContaReceber({
                valor: itemParaReceber.valor,
                valor_recebido: valorRecebidoNum,
              }),
              data: dataRecebimentoIso,
              descricao: `Cobrança liquidada: ${itemParaReceber.descricao}${itemParaReceber.curso ? ` (${itemParaReceber.curso})` : ''}${numeroDocLimpo ? ` (Boleto: ${numeroDocLimpo})` : ''}`,
              forma_pagamento: tipoPagamentoModal.toUpperCase(),
              observacao: `Recibo gerado na liquidação do título no painel de Cobranças.${numeroDocLimpo ? ` Doc/Boleto: ${numeroDocLimpo}` : ''}`,
            })
          } else {
            reciboGerado = existente
          }
        } catch (recErr) {
          console.warn('Erro ao auto-gerar recibo na cobrança:', recErr)
        }
      }

      toast({
        title: 'Recebimento registrado com sucesso!',
        description: `Título "${itemParaReceber.descricao}" baixado no valor de ${formatarMoeda(valorRecebidoNum)}.${reciboGerado ? ` Recibo Nº ${reciboGerado.numero} emitido.` : ''}`,
      })
      setModalMarcarRecebidoAberto(false)
      setItemParaReceber(null)
      await carregarDados()

      if (reciboGerado) {
        setReciboSelecionado(reciboGerado)
        setReciboModalAberto(true)
      }
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao registrar recebimento',
        description: error?.message || 'Falha ao confirmar o recebimento do título.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoRecebimento(false)
    }
  }

  // Abrir modal de Aviso de Cobrança para uma conta individual ou agrupada
  const handleAbrirAvisoCobranca = (item: ContaReceber) => {
    setAvisoContaPrincipal(item)

    // Identificar todas as pendências em aberto do mesmo cliente
    let pendenciasDoMesmoCliente: ContaReceber[] = []
    let clienteEncontrado: Cliente | null = null

    if (item.cliente) {
      pendenciasDoMesmoCliente = receitas.filter(
        (r) => r.cliente === item.cliente && r.status === 'pendente',
      )
      clienteEncontrado =
        clientes.find((c) => c.id === item.cliente) ||
        (item.expand?.cliente as Cliente | null) ||
        null
    } else if (item.expand?.cliente?.id) {
      const cId = item.expand.cliente.id
      pendenciasDoMesmoCliente = receitas.filter(
        (r) => (r.cliente === cId || r.expand?.cliente?.id === cId) && r.status === 'pendente',
      )
      clienteEncontrado = item.expand.cliente as Cliente
    } else {
      pendenciasDoMesmoCliente = [item]
    }

    setAvisoPendenciasCliente(pendenciasDoMesmoCliente)
    setAvisoCliente(clienteEncontrado)
    setAvisoModalAberto(true)
  }

  // Abrir aviso de cobrança para um cliente específico selecionado no filtro
  const handleAbrirAvisoClienteFiltro = () => {
    if (filtroCliente === 'todos' || filtroCliente === 'sem_cliente') return
    const clienteObj = clientes.find((c) => c.id === filtroCliente)
    const contasCliente = receitas.filter(
      (r) => r.cliente === filtroCliente && r.status === 'pendente',
    )
    if (contasCliente.length === 0) {
      toast({
        title: 'Nenhuma pendência encontrada',
        description: 'Este cliente não possui títulos em aberto no momento.',
      })
      return
    }

    setAvisoContaPrincipal(contasCliente[0])
    setAvisoPendenciasCliente(contasCliente)
    setAvisoCliente(clienteObj || null)
    setAvisoModalAberto(true)
  }

  // Visualizar recibo vinculado (caso a conta já tenha recibo salvo)
  const handleVerReciboReceita = async (item: ContaReceber) => {
    try {
      let rec = await recibosService.buscarPorReferencia(item.id)
      if (!rec) {
        const clienteNome = item.expand?.cliente?.nome || 'Cliente / Aluno'
        const docCliente = item.expand?.cliente?.cpf_cnpj || ''
        const forma = item.tipo_pagamento ? item.tipo_pagamento.toUpperCase() : 'PIX'
        const valorRecibo = calcularValorReciboContaReceber(item)
        rec = await recibosService.criar({
          tipo: 'Vinculado',
          origem: 'Contas a Receber',
          natureza: 'Entrada',
          referencia_id: item.id,
          nome_pessoa: clienteNome,
          documento: docCliente,
          valor: valorRecibo,
          data: item.data_recebimento || item.data_vencimento || new Date().toISOString(),
          descricao: `Recebimento referente a: ${item.descricao}${item.curso ? ` (${item.curso})` : ''}`,
          forma_pagamento: forma,
          observacao: 'Recibo gerado a partir do controle de cobrança.',
        })
      }
      setReciboSelecionado(rec)
      setReciboModalAberto(true)
    } catch (err) {
      console.error('Erro ao abrir recibo:', err)
      toast({
        title: 'Erro ao abrir recibo',
        description: 'Não foi possível carregar o recibo deste lançamento.',
        variant: 'destructive',
      })
    }
  }

  // Ícone por setor
  const getSetorIcon = (s: Setor) => {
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

  const renderBadgeTipoPagamento = (tipo?: TipoPagamentoReceber) => {
    if (!tipo) return null
    const labelMap: Record<TipoPagamentoReceber, { label: string; color: string }> = {
      pix: { label: 'PIX', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
      cartao: { label: 'Cartão', color: 'bg-blue-50 text-blue-700 border-blue-200' },
      dinheiro: { label: 'Dinheiro', color: 'bg-teal-50 text-teal-700 border-teal-200' },
      boleto: { label: 'Boleto', color: 'bg-amber-50 text-amber-700 border-amber-200' },
      transferencia: { label: 'Transf.', color: 'bg-purple-50 text-purple-700 border-purple-200' },
    }
    const info = labelMap[tipo] || {
      label: tipo,
      color: 'bg-slate-50 text-slate-700 border-slate-200',
    }
    return (
      <Badge
        variant="outline"
        className={cn('text-[9px] font-semibold px-1.5 py-0 border', info.color)}
      >
        {info.label}
      </Badge>
    )
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[450px]">
        <Loader2 className="h-9 w-9 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm font-semibold text-slate-700">Carregando painel de cobranças...</p>
        <p className="text-xs text-slate-400 mt-1">
          Identificando contas em atraso e títulos a vencer na base de dados
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* 1. CABEÇALHO DO MÓDULO */}
      <div className="bg-[#151821] p-5 sm:p-6 rounded-xl border border-[#222736] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">
              Controle de Cobrança &bull; Infolegis
            </span>
            {atualizando && (
              <Badge
                variant="outline"
                className="text-[10px] bg-[#11131B] text-slate-400 border-[#222736]"
              >
                <Loader2 className="h-3 w-3 animate-spin mr-1" />
                Atualizando
              </Badge>
            )}
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-100 tracking-tight">
            Contas em Atraso & Cobrança
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Painel operacional para antecipação de cobrança e liquidação imediata de títulos
            vencidos ou com vencimento próximo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filtroCliente !== 'todos' && filtroCliente !== 'sem_cliente' && (
            <Button
              variant="default"
              size="sm"
              onClick={handleAbrirAvisoClienteFiltro}
              className="text-xs h-9 bg-[#0F4C81] hover:bg-[#0C3D68] text-white shadow-xs font-semibold"
              title="Gerar aviso de cobrança para todas as pendências do cliente filtrado"
            >
              <MessageSquare className="h-3.5 w-3.5 mr-1.5 text-amber-300" />
              Aviso para Cliente Filtrado
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => carregarDados()}
            className="text-xs h-9 border-[#E5E9F0] text-slate-700 hover:bg-slate-50 shadow-xs"
            title="Sincronizar lançamentos"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 mr-1.5 text-slate-500 ${atualizando ? 'animate-spin' : ''}`}
            />
            Sincronizar
          </Button>
          <Link to="/contas-receber">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-9 border-[#0F4C81]/30 text-[#0F4C81] hover:bg-[#0F4C81]/5 shadow-xs font-semibold"
            >
              <ArrowUpRight className="h-3.5 w-3.5 mr-1 text-[#0F4C81]" />
              Ver Todas Receitas
            </Button>
          </Link>
        </div>
      </div>

      {/* 2. CARDS DE RESUMO NO TOPO (TOTAL EM ATRASO, VENCE HOJE, PRÓXIMOS 7 DIAS, PRÓXIMOS 15 DIAS) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: TOTAL EM ATRASO (VENCIDOS PENDENTES) */}
        <Card className="border-[#222736] bg-[#151821] shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-rose-500" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <div>
              <p className="text-[11px] font-bold text-rose-400 uppercase tracking-wider">
                Total em Atraso
              </p>
              <CardTitle className="text-2xl font-black text-rose-400 mt-1 tracking-tight font-mono tabular-nums">
                {formatarMoeda(totalEmAtraso)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-3 pt-0">
            <div className="flex items-center justify-between text-xs text-slate-400 border-t border-[#222736] pt-2 mt-0.5">
              <span>Títulos vencidos:</span>
              <span className="font-bold text-rose-400 font-mono tabular-nums">
                {contasVencidasGerais.length}{' '}
                {contasVencidasGerais.length === 1 ? 'conta' : 'contas'}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: VENCE HOJE (ÂMBAR PULSANTE) */}
        <Card className="border-[#222736] bg-[#151821] shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-amber-500" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <div>
              <p className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                Vence Hoje
              </p>
              <CardTitle className="text-2xl font-black text-amber-400 mt-1 tracking-tight font-mono tabular-nums">
                {formatarMoeda(totalVenceHoje)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center shrink-0">
              <Clock className="h-5 w-5 animate-pulse" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-3 pt-0">
            <div className="flex items-center justify-between text-xs text-slate-400 border-t border-[#222736] pt-2 mt-0.5">
              <span>Atenção máxima:</span>
              <span className="font-bold text-amber-400 font-mono tabular-nums">
                {contasVenceHojeGerais.length}{' '}
                {contasVenceHojeGerais.length === 1 ? 'título hoje' : 'títulos hoje'}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: VENCE EM ATÉ 7 DIAS (URGÊNCIA PRÓXIMA) */}
        <Card className="border-[#222736] bg-[#151821] shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-amber-400" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <div>
              <p className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                Próximos 7 Dias
              </p>
              <CardTitle className="text-2xl font-black text-amber-300 mt-1 tracking-tight font-mono tabular-nums">
                {formatarMoeda(totalProximos7Dias)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center shrink-0">
              <CalendarClock className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-3 pt-0">
            <div className="flex items-center justify-between text-xs text-slate-400 border-t border-[#222736] pt-2 mt-0.5">
              <span>Cobrança preventiva:</span>
              <span className="font-bold text-amber-300 font-mono tabular-nums">
                {contasProximos7DiasGerais.length}{' '}
                {contasProximos7DiasGerais.length === 1 ? 'título' : 'títulos'}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 4: TOTAL A VENCER (ATÉ 15 DIAS) */}
        <Card className="border-[#222736] bg-[#151821] shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-[#D4AF37]" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <div>
              <p className="text-[11px] font-bold text-[#D4AF37] uppercase tracking-wider">
                Total a Vencer (15 Dias)
              </p>
              <CardTitle className="text-2xl font-black text-[#D4AF37] mt-1 tracking-tight font-mono tabular-nums">
                {formatarMoeda(totalAVencer15Dias)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 flex items-center justify-center shrink-0">
              <Calendar className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-3 pt-0">
            <div className="flex items-center justify-between text-xs text-slate-400 border-t border-[#222736] pt-2 mt-0.5">
              <span>Previsão de entrada:</span>
              <span className="font-bold text-[#D4AF37] font-mono tabular-nums">
                {contasProximos15DiasGerais.length}{' '}
                {contasProximos15DiasGerais.length === 1 ? 'título' : 'títulos'}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 3. BARRA DE FILTROS (PERÍODO COM ATALHOS + SETORES + CLIENTES + BUSCA TEXTUAL) */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs space-y-4">
        <CardContent className="p-4 sm:p-5 space-y-4">
          {/* Linha 1: Abas Rápidas de Urgência */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <Tabs
              value={tabAtiva}
              onValueChange={(v) => setTabAtiva(v as TabVisualizacao)}
              className="w-full sm:w-auto"
            >
              <TabsList className="bg-slate-100 p-1 h-auto flex flex-wrap gap-1">
                <TabsTrigger value="todas" className="text-xs font-medium py-1.5 px-3">
                  Todos em Aberto ({contasComUrgencia.length})
                </TabsTrigger>
                <TabsTrigger
                  value="vencidas"
                  className="text-xs font-semibold py-1.5 px-3 data-[state=active]:bg-rose-600 data-[state=active]:text-white"
                >
                  <AlertTriangle className="h-3.5 w-3.5 mr-1" />
                  Em Atraso ({contasVencidasGerais.length})
                </TabsTrigger>
                <TabsTrigger
                  value="vencendo_7"
                  className="text-xs font-medium py-1.5 px-3 data-[state=active]:bg-amber-500 data-[state=active]:text-white"
                >
                  <Clock className="h-3.5 w-3.5 mr-1" />
                  Próximos 7 Dias ({contasProximos7DiasGerais.length + contasVenceHojeGerais.length}
                  )
                </TabsTrigger>
                <TabsTrigger value="vencendo_15" className="text-xs font-medium py-1.5 px-3">
                  Próximos 15 Dias ({contasProximos15DiasGerais.length})
                </TabsTrigger>
                <TabsTrigger value="futuras" className="text-xs font-medium py-1.5 px-3">
                  +15 Dias
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {/* Atalhos Rápidos de Período (Todos, Mês Atual, Mês Anterior, Ano Atual) */}
            <div className="flex flex-wrap items-center gap-1 self-start sm:self-auto">
              <span className="text-[11px] font-semibold text-slate-400 uppercase mr-1">
                Período:
              </span>
              <Button
                type="button"
                variant={atalhoAtivo === 'todos' ? 'default' : 'outline'}
                size="sm"
                onClick={() => aplicarAtalho('todos')}
                className={
                  atalhoAtivo === 'todos'
                    ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-7 px-2.5 font-medium'
                    : 'text-xs h-7 px-2.5 text-slate-600 border-[#E5E9F0] hover:bg-slate-50'
                }
              >
                Histórico Geral
              </Button>
              <Button
                type="button"
                variant={atalhoAtivo === 'mes_atual' ? 'default' : 'outline'}
                size="sm"
                onClick={() => aplicarAtalho('mes_atual')}
                className={
                  atalhoAtivo === 'mes_atual'
                    ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-7 px-2.5 font-medium'
                    : 'text-xs h-7 px-2.5 text-slate-600 border-[#E5E9F0] hover:bg-slate-50'
                }
              >
                Mês Atual ({currentOption.label.split(' ')[0]})
              </Button>
              <Button
                type="button"
                variant={atalhoAtivo === 'mes_anterior' ? 'default' : 'outline'}
                size="sm"
                onClick={() => aplicarAtalho('mes_anterior')}
                className={
                  atalhoAtivo === 'mes_anterior'
                    ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-7 px-2.5 font-medium'
                    : 'text-xs h-7 px-2.5 text-slate-600 border-[#E5E9F0] hover:bg-slate-50'
                }
              >
                Mês Anterior
              </Button>
              <Button
                type="button"
                variant={atalhoAtivo === 'ano_atual' ? 'default' : 'outline'}
                size="sm"
                onClick={() => aplicarAtalho('ano_atual')}
                className={
                  atalhoAtivo === 'ano_atual'
                    ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-7 px-2.5 font-medium'
                    : 'text-xs h-7 px-2.5 text-slate-600 border-[#E5E9F0] hover:bg-slate-50'
                }
              >
                Ano Atual
              </Button>
            </div>
          </div>

          {/* Linha 2: Datas customizadas + Filtros Setor + Cliente + Busca */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            {/* Input Busca */}
            <div className="relative md:col-span-4">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por cliente, CNPJ/CPF, descrição, curso..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50 border-[#E5E9F0] h-9"
              />
            </div>

            {/* Filtro Setor */}
            <div className="md:col-span-3">
              <Select value={filtroSetor} onValueChange={setFiltroSetor}>
                <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Setor" />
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

            {/* Filtro Cliente */}
            <div className="md:col-span-2">
              <Select value={filtroCliente} onValueChange={setFiltroCliente}>
                <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Cliente" />
                </SelectTrigger>
                <SelectContent className="bg-white max-h-56">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Clientes
                  </SelectItem>
                  <SelectItem value="sem_cliente" className="text-xs">
                    Sem cliente vinculado
                  </SelectItem>
                  {clientes.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="text-xs">
                      {c.nome} ({c.tipo === 'pj' ? 'PJ' : 'PF'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Intervalo de Datas Customizado */}
            <div className="md:col-span-3 flex items-center gap-1.5">
              <Input
                type="date"
                value={dataInicio}
                onChange={(e) => {
                  setDataInicio(e.target.value)
                  setAtalhoAtivo('personalizado')
                }}
                className="text-[11px] h-9 bg-slate-50 border-[#E5E9F0] px-2"
                title="Data inicial de vencimento"
              />
              <span className="text-slate-400 text-xs">até</span>
              <Input
                type="date"
                value={dataFim}
                onChange={(e) => {
                  setDataFim(e.target.value)
                  setAtalhoAtivo('personalizado')
                }}
                className="text-[11px] h-9 bg-slate-50 border-[#E5E9F0] px-2"
                title="Data final de vencimento"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 4. TOTALIZADOR DO FILTRO SELECIONADO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between px-1 text-xs text-slate-500 gap-2">
        <p>
          Mostrando <strong className="text-slate-800">{contasFiltradas.length}</strong>{' '}
          {contasFiltradas.length === 1 ? 'título pendente' : 'títulos pendentes'}
          {tabAtiva !== 'todas' && (
            <span className="text-slate-400"> (filtro de urgência ativo)</span>
          )}
        </p>
        <div className="flex items-center gap-2">
          <span>Soma dos títulos visíveis:</span>
          <span className="font-extrabold text-slate-900 text-sm">
            {formatarMoeda(totalFiltrado)}
          </span>
        </div>
      </div>

      {/* 5. TABELA DE COBRANÇAS E CONTAS EM ATRASO */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-2.5 px-3 text-left w-36">Status / Urgência</th>
                <th className="py-2.5 px-3 text-left min-w-[130px] max-w-[180px]">
                  Cliente / Empresa
                </th>
                <th className="py-2.5 px-3 text-left min-w-[170px]">Descrição do Título</th>
                <th className="py-2.5 px-3 text-left w-28">Setor</th>
                <th className="py-2.5 px-3 text-left w-28">Vencimento</th>
                <th className="py-2.5 px-3 text-right w-24 whitespace-nowrap">Valor</th>
                <th className="py-2.5 px-3 text-center w-36">Ações de Cobrança</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {contasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <CheckCircle2 className="h-10 w-10 mx-auto mb-2 text-emerald-500 opacity-80" />
                    <p className="text-sm font-semibold text-slate-700">
                      Nenhuma conta a receber pendente para os filtros selecionados!
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Todas as cobranças foram liquidadas ou não se enquadram no período informado.
                    </p>
                  </td>
                </tr>
              ) : (
                contasFiltradas.map((r) => {
                  const setorInfo = SETORES[r.setor]
                  const clienteVinculado = r.expand?.cliente
                  const contaVinculada = r.expand?.conta
                  const isCursos = r.setor === 'cursos_treinamentos'
                  const urg = r.urgencia

                  return (
                    <tr
                      key={r.id}
                      className={cn('hover:bg-slate-50/80 transition-colors', urg.rowBorderClass)}
                    >
                      {/* Urgência / Status */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 items-start">
                          <Badge className={cn('text-[10px] px-1.5 py-0 rounded', urg.badgeClass)}>
                            {urg.nivel === 'vencida' && (
                              <AlertTriangle className="h-3 w-3 mr-1 shrink-0" />
                            )}
                            {urg.nivel === 'hoje' && <Clock className="h-3 w-3 mr-1 shrink-0" />}
                            {urg.textoBadge}
                          </Badge>
                          {urg.nivel === 'vencida' && (
                            <span className="text-[10px] font-bold text-rose-600">
                              Cobrança Atrasada
                            </span>
                          )}
                          {urg.nivel === 'hoje' && (
                            <span className="text-[10px] font-bold text-amber-600">
                              Exige Contato Hoje
                            </span>
                          )}
                          {urg.nivel === 'urgente_7' && (
                            <span className="text-[10px] font-medium text-amber-700">
                              Lembrete Preventivo
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Cliente / Empresa */}
                      <td className="py-2.5 px-3 break-words">
                        {clienteVinculado ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center justify-center h-4 w-4 rounded-full text-[9px] font-bold shrink-0 ${
                                  clienteVinculado.tipo === 'pj'
                                    ? 'bg-[#0F4C81]/15 text-[#0F4C81]'
                                    : 'bg-[#00A3A1]/15 text-[#00A3A1]'
                                }`}
                                title={
                                  clienteVinculado.tipo === 'pj'
                                    ? 'Empresa (PJ)'
                                    : 'Pessoa Física (PF)'
                                }
                              >
                                {clienteVinculado.tipo === 'pj' ? 'PJ' : 'PF'}
                              </span>
                              <span
                                className="font-bold text-slate-800 text-xs break-words"
                                title={clienteVinculado.nome}
                              >
                                {clienteVinculado.nome}
                              </span>
                            </div>
                            {clienteVinculado.cpf_cnpj && (
                              <p className="text-[11px] text-slate-400 font-mono pl-5 truncate">
                                {clienteVinculado.cpf_cnpj}
                              </p>
                            )}
                            {clienteVinculado.telefone && (
                              <p className="text-[10px] text-slate-500 pl-5 truncate">
                                Tel: {clienteVinculado.telefone}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">
                            Sem cliente cadastrado
                          </span>
                        )}
                      </td>

                      {/* Descrição do Título */}
                      <td className="py-2.5 px-3 text-slate-900 font-medium break-words">
                        <div className="space-y-0.5">
                          <p className="font-semibold text-slate-800 leading-snug">{r.descricao}</p>
                          {isCursos && (r.curso || r.origem) && (
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] font-semibold text-[#EA580C] bg-[#EA580C]/10 px-1.5 py-0.2 rounded">
                                🎓 {r.curso || r.origem}
                              </span>
                            </div>
                          )}
                          <div className="flex items-center gap-1 text-[10px] text-slate-400">
                            {r.tipo_pagamento && renderBadgeTipoPagamento(r.tipo_pagamento)}
                            {r.tipo_pagamento === 'boleto'
                              ? (() => {
                                  const docBoleto = (
                                    r.numero_documento ||
                                    r.identificador_titulo ||
                                    ''
                                  ).trim()
                                  return docBoleto ? (
                                    <span
                                      className="font-mono font-medium text-[#0F4C81] truncate max-w-[160px]"
                                      title={`Boleto: ${docBoleto}`}
                                    >
                                      &bull; {docBoleto}
                                    </span>
                                  ) : (
                                    <span className="italic text-slate-400">
                                      &bull; Boleto sem número
                                    </span>
                                  )
                                })()
                              : contaVinculada && (
                                  <span
                                    className="truncate max-w-[130px]"
                                    title={contaVinculada.nome}
                                  >
                                    &bull; {contaVinculada.nome}
                                  </span>
                                )}
                          </div>
                        </div>
                      </td>

                      {/* Setor */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold"
                          style={{
                            backgroundColor: `${setorInfo?.cor}15`,
                            color: setorInfo?.cor || '#0F4C81',
                          }}
                        >
                          {getSetorIcon(r.setor)}
                          {setorInfo?.nome || r.setor}
                        </span>
                        {!isCursos && r.origem && (
                          <span className="block text-[10px] text-slate-400 mt-0.5">
                            {r.origem}
                          </span>
                        )}
                      </td>

                      {/* Vencimento */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="space-y-0.5">
                          <p className="font-bold text-slate-800">
                            {formatarData(r.data_vencimento)}
                          </p>
                          <p className={cn('text-[11px] font-medium', urg.corClass)}>
                            {urg.textoBadge}
                          </p>
                        </div>
                      </td>

                      {/* Valor */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {(() => {
                          const saldoRest =
                            r.saldo_restante !== undefined && r.saldo_restante !== null
                              ? Number(r.saldo_restante)
                              : 0
                          const valorOriginal = Number(r.valor || 0)
                          const temParcial = saldoRest > 0 && saldoRest < valorOriginal

                          if (temParcial) {
                            return (
                              <div className="flex flex-col items-end">
                                <span className="font-extrabold text-sm sm:text-base text-amber-500 block">
                                  {formatarMoeda(saldoRest)}
                                </span>
                                <span className="text-[10px] text-slate-400 font-normal">
                                  de {formatarMoeda(valorOriginal)}
                                </span>
                                <span className="text-[9px] text-amber-500 font-semibold uppercase">
                                  Saldo Pendente
                                </span>
                              </div>
                            )
                          }

                          return (
                            <div>
                              <span className="font-extrabold text-sm sm:text-base text-slate-900 block">
                                {formatarMoeda(valorOriginal)}
                              </span>
                              <span className="text-[10px] text-amber-600 font-semibold uppercase">
                                Pendente
                              </span>
                            </div>
                          )
                        })()}
                      </td>

                      {/* Ações de Cobrança */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="default"
                            size="sm"
                            onClick={() => handleAbrirAvisoCobranca(r)}
                            className="h-7 px-2 text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold shadow-xs shrink-0"
                            title="Gerar aviso de cobrança com mensagem pronta para o cliente"
                          >
                            <MessageSquare className="h-3 w-3 mr-1 text-amber-300" />
                            Aviso
                          </Button>

                          <Button
                            size="sm"
                            onClick={() => handleAbrirMarcarComoRecebido(r)}
                            className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs shrink-0"
                            title="Registrar recebimento deste título agora"
                          >
                            <Check className="h-3 w-3 mr-1" />
                            Receber
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleVerReciboReceita(r)}
                            className="h-7 px-1.5 text-xs text-slate-600 border-[#E5E9F0] hover:bg-slate-50 font-medium shrink-0"
                            title="Visualizar ou emitir recibo"
                          >
                            <FileText className="h-3.5 w-3.5 text-slate-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 6. MODAL CONSISTENTE: CONFIRMAR RECEBIMENTO (DATA, FORMA DE PAGAMENTO, CONTA E RECIBO) */}
      <Dialog open={modalMarcarRecebidoAberto} onOpenChange={setModalMarcarRecebidoAberto}>
        <DialogContent className="sm:max-w-md bg-white border-[#E5E9F0]">
          <form onSubmit={handleConfirmarRecebimento}>
            <DialogHeader>
              <div className="flex items-center gap-2 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
                <DialogTitle className="text-base font-bold text-slate-800">
                  Confirmar Recebimento da Cobrança
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs text-slate-500">
                Confirme a data de recebimento, forma de pagamento e a conta de destino para{' '}
                <strong className="text-slate-700">"{itemParaReceber?.descricao}"</strong> (
                <span className="text-emerald-600 font-bold">
                  {formatarMoeda(itemParaReceber?.valor || 0)}
                </span>
                ).
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* AJUSTE 2: SEÇÃO DE DESCONTO OU JUROS */}
              <div className="p-3 bg-slate-50 rounded-lg border border-[#E5E9F0] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Ajuste: Desconto ou Juros / Acréscimo
                  </span>
                  {itemParaReceber && (
                    <span className="text-[11px] font-medium text-slate-500">
                      Original:{' '}
                      <strong className="text-slate-800">
                        {formatarMoeda(itemParaReceber.valor)}
                      </strong>
                    </span>
                  )}
                </div>

                {/* Seletor do tipo de ajuste: Nenhum | Desconto | Juros/Acréscimo */}
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-white rounded-md border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setTipoAjusteModal('nenhum')
                      setValorAjusteInputModal('')
                      aplicarCalculoAjuste('nenhum', modoAjusteModal, '')
                    }}
                    className={`py-1 text-xs rounded font-medium transition-colors ${
                      tipoAjusteModal === 'nenhum'
                        ? 'bg-slate-200 text-slate-800 font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Nenhum
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTipoAjusteModal('desconto')
                      aplicarCalculoAjuste('desconto', modoAjusteModal, valorAjusteInputModal)
                    }}
                    className={`py-1 text-xs rounded font-medium transition-colors ${
                      tipoAjusteModal === 'desconto'
                        ? 'bg-rose-500 text-white font-semibold'
                        : 'text-slate-600 hover:text-rose-700'
                    }`}
                  >
                    Desconto (-)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTipoAjusteModal('juros')
                      aplicarCalculoAjuste('juros', modoAjusteModal, valorAjusteInputModal)
                    }}
                    className={`py-1 text-xs rounded font-medium transition-colors ${
                      tipoAjusteModal === 'juros'
                        ? 'bg-amber-600 text-white font-semibold'
                        : 'text-slate-600 hover:text-amber-700'
                    }`}
                  >
                    Juros/Acrésc. (+)
                  </button>
                </div>

                {/* Campo de valor com alternância R$ e % */}
                {tipoAjusteModal !== 'nenhum' && (
                  <div className="space-y-2 pt-1 animate-fade-in">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Input
                          id="valorAjusteInputAtraso"
                          type="number"
                          step="0.01"
                          placeholder={modoAjusteModal === 'reais' ? 'Valor em R$' : 'Taxa em %'}
                          value={valorAjusteInputModal}
                          onChange={(e) => {
                            const val = e.target.value
                            setValorAjusteInputModal(val)
                            aplicarCalculoAjuste(tipoAjusteModal, modoAjusteModal, val)
                          }}
                          className="bg-white border-[#E5E9F0] h-8 text-xs font-medium"
                          autoFocus
                        />
                      </div>

                      {/* Alternador de Unidade: R$ / % */}
                      <div className="flex rounded-md border border-slate-200 bg-white p-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setModoAjusteModal('reais')
                            aplicarCalculoAjuste(tipoAjusteModal, 'reais', valorAjusteInputModal)
                          }}
                          className={`px-2.5 py-1 text-xs rounded font-semibold transition-colors ${
                            modoAjusteModal === 'reais'
                              ? 'bg-[#0F4C81] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          R$
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setModoAjusteModal('percentual')
                            aplicarCalculoAjuste(
                              tipoAjusteModal,
                              'percentual',
                              valorAjusteInputModal,
                            )
                          }}
                          className={`px-2.5 py-1 text-xs rounded font-semibold transition-colors ${
                            modoAjusteModal === 'percentual'
                              ? 'bg-[#0F4C81] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          %
                        </button>
                      </div>
                    </div>

                    {/* Resumo visual do cálculo */}
                    {itemParaReceber && (
                      <div className="text-[11px] p-2 rounded bg-white border border-slate-200 text-slate-700 flex flex-wrap items-center justify-between gap-1">
                        <span>
                          Valor original: <strong>{formatarMoeda(itemParaReceber.valor)}</strong>
                        </span>
                        <span className="text-slate-300">&bull;</span>
                        <span
                          className={
                            tipoAjusteModal === 'desconto'
                              ? 'text-rose-600 font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {tipoAjusteModal === 'desconto' ? 'Desconto' : 'Juros'}:{' '}
                          {tipoAjusteModal === 'desconto' ? '−' : '+'}
                          {(() => {
                            const valNum = parseFloat(valorAjusteInputModal.replace(',', '.'))
                            if (isNaN(valNum) || valNum <= 0) return 'R$ 0,00'
                            const valorOriginal = Number(itemParaReceber.valor || 0)
                            const delta =
                              modoAjusteModal === 'reais' ? valNum : (valorOriginal * valNum) / 100
                            return formatarMoeda(delta)
                          })()}
                          {modoAjusteModal === 'percentual' &&
                            valorAjusteInputModal &&
                            ` (${valorAjusteInputModal}%)`}
                        </span>
                        <span className="text-slate-300">&bull;</span>
                        <span className="text-emerald-700 font-bold">
                          A receber:{' '}
                          {formatarMoeda(parseFloat(valorRecebidoModal.replace(',', '.')) || 0)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Valor Realmente Recebido (R$) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="valorRecebidoModalAtraso"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Valor Recebido (R$) *
                  </Label>
                  {itemParaReceber && (
                    <span className="text-[10px] text-slate-400">
                      Original: {formatarMoeda(itemParaReceber.valor)}
                    </span>
                  )}
                </div>
                <Input
                  id="valorRecebidoModalAtraso"
                  type="number"
                  step="0.01"
                  placeholder="0,00"
                  value={valorRecebidoModal}
                  onChange={(e) => {
                    setValorRecebidoModal(e.target.value)
                    setEditouValorManual(true)
                  }}
                  className="bg-slate-50 border-[#E5E9F0] font-semibold text-emerald-700"
                  required
                />
                <p className="text-[10px] text-slate-400">
                  Calculado automaticamente a partir do desconto/juros ou valor original. Você pode
                  ajustar ou arredondar manualmente se necessário.
                </p>
              </div>

              {/* Tipo de Pagamento */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Tipo de Pagamento *</Label>
                <div className="grid grid-cols-3 gap-2">
                  {TIPOS_PAGAMENTO.map((tp) => (
                    <button
                      key={tp.id}
                      type="button"
                      onClick={() => setTipoPagamentoModal(tp.id)}
                      className={`py-2 px-2 rounded-lg border text-xs font-medium text-center transition-colors ${
                        tipoPagamentoModal === tp.id
                          ? 'bg-[#0F4C81] text-white border-[#0F4C81] shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-[#E5E9F0] hover:bg-slate-100'
                      }`}
                    >
                      {tp.nome}
                    </button>
                  ))}
                </div>
              </div>

              {/* Número do Documento do Boleto (quando forma de pagamento for boleto) */}
              {tipoPagamentoModal === 'boleto' && (
                <div className="space-y-1.5 animate-fade-in">
                  <Label
                    htmlFor="numeroDocumentoModalAtraso"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Número do Documento do Boleto
                  </Label>
                  <Input
                    id="numeroDocumentoModalAtraso"
                    placeholder="Ex.: 00190.00009 01234.567890..."
                    value={numeroDocumentoModal}
                    onChange={(e) => setNumeroDocumentoModal(e.target.value)}
                    className="bg-slate-50 border-[#E5E9F0] font-mono text-[11px]"
                  />
                  <p className="text-[10px] text-slate-400">
                    Número de autenticação ou identificador do boleto bancário (nunca a conta
                    bancária).
                  </p>
                </div>
              )}

              {/* Conta Bancária / Caixa */}
              <div className="space-y-1.5">
                <Label htmlFor="contaModal" className="text-xs font-semibold text-slate-700">
                  Conta em que entrou o valor *
                </Label>
                <Select value={contaModalId} onValueChange={setContaModalId}>
                  <SelectTrigger id="contaModal" className="bg-slate-50 border-[#E5E9F0]">
                    <SelectValue placeholder="Selecione a conta" />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="nenhuma" className="text-xs text-slate-400">
                      Nenhuma conta vinculada
                    </SelectItem>
                    {contas.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs">
                        {c.nome} ({c.tipo === 'caixa' ? 'Caixa' : c.instituicao})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Data em que foi recebido */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="dataRecebimentoModal"
                  className="text-xs font-semibold text-slate-700"
                >
                  Data de Recebimento Efetivo *
                </Label>
                <Input
                  id="dataRecebimentoModal"
                  type="date"
                  value={dataRecebimentoModal}
                  onChange={(e) => setDataRecebimentoModal(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0]"
                  required
                />
              </div>

              {/* Checkbox Recibo Vinculado Imediato */}
              <label className="flex items-center gap-2 pt-1 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={gerarReciboAoReceber}
                  onChange={(e) => setGerarReciboAoReceber(e.target.checked)}
                  className="rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
                />
                <span className="font-semibold text-[#0F4C81]">
                  Gerar recibo oficial imediatamente e abrir visualização para impressão
                </span>
              </label>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalMarcarRecebidoAberto(false)}
                className="text-xs border-[#E5E9F0]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvandoRecebimento}
                className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                {salvandoRecebimento ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Registrando...
                  </>
                ) : (
                  'Confirmar Recebimento'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 7. MODAL DE RECIBO OFICIAL IMPRIMÍVEL */}
      <ReciboModal
        recibo={reciboSelecionado}
        open={reciboModalAberto}
        onOpenChange={setReciboModalAberto}
      />

      {/* 8. MODAL DE AVISO DE COBRANÇA INTELIGENTE */}
      <AvisoCobrancaModal
        open={avisoModalAberto}
        onOpenChange={setAvisoModalAberto}
        contaPrincipal={avisoContaPrincipal}
        todasPendenciasCliente={avisoPendenciasCliente}
        cliente={avisoCliente}
      />
    </div>
  )
}
