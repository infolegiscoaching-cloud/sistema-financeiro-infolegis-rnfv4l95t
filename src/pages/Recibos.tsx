import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  FileText,
  Plus,
  Pencil,
  Trash2,
  Search,
  Filter,
  Printer,
  Loader2,
  Download,
  AlertCircle,
  Eye,
  ArrowDownLeft,
  ArrowUpRight,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  Building,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { useToast } from '@/hooks/use-toast'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { recibosService } from '@/services/recibos'
import { ReciboModal } from '@/components/ReciboModal'
import { ModalImprimirRecibosLote } from '@/components/ModalImprimirRecibosLote'
import { InfolegisLogo } from '@/components/InfolegisLogo'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import type { Recibo, TipoRecibo, OrigemRecibo, NaturezaRecibo } from '@/types/financeiro'
import { ORIGENS_RECIBO, formatarMoeda, formatarData } from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'
import { baixarPdfRecibo, getNomeArquivoRecibo } from '@/lib/pdfRecibo'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { AutocompleteNomeRecibo } from '@/components/AutocompleteNomeRecibo'
import type { SugestaoCadastroPessoa } from '@/services/buscaCadastrosRecibo'

export default function Recibos() {
  const { toast } = useToast()
  const { selectedMonth, currentOption } = useMonthFilter()
  const { emitente } = useConfiguracoes()

  const [recibos, setRecibos] = useState<Recibo[]>([])
  const [loading, setLoading] = useState(true)

  // Filtros
  const [busca, setBusca] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<string>('todos')
  const [filtroOrigem, setFiltroOrigem] = useState<string>('todos')
  const [filtroNatureza, setFiltroNatureza] = useState<string>('todos')
  const [apenasMesSelecionado, setApenasMesSelecionado] = useState(false)

  // Seleção múltipla para impressão em lote (até 3 por folha A4)
  const [recibosSelecionadosIds, setRecibosSelecionadosIds] = useState<string[]>([])
  const [modalImpressaoLoteAberto, setModalImpressaoLoteAberto] = useState(false)

  // Modais
  const [modalVisualizacaoAberto, setModalVisualizacaoAberto] = useState(false)
  const [reciboSelecionado, setReciboSelecionado] = useState<Recibo | null>(null)

  const [modalFormAberto, setModalFormAberto] = useState(false)
  const [reciboEmEdicao, setReciboEmEdicao] = useState<Recibo | null>(null)
  const [reciboParaExcluir, setReciboParaExcluir] = useState<Recibo | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [baixandoPdfId, setBaixandoPdfId] = useState<string | null>(null)

  // Formulário de Recibo Avulso / Edição
  const [formNomePessoa, setFormNomePessoa] = useState('')
  const [formDocumento, setFormDocumento] = useState('')
  const [formEndereco, setFormEndereco] = useState('')
  const [formNatureza, setFormNatureza] = useState<NaturezaRecibo>('Entrada')
  const [formValor, setFormValor] = useState('')
  const [formData, setFormData] = useState('')
  const [formDescricao, setFormDescricao] = useState('')
  const [formFormaPagamento, setFormFormaPagamento] = useState('PIX')
  const [formObservacao, setFormObservacao] = useState('')
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  const isReciboDirty = useMemo(() => {
    if (!modalFormAberto) return false
    if (!reciboEmEdicao) {
      const hoje = new Date().toISOString().split('T')[0]
      return Boolean(
        formNomePessoa.trim() ||
        formDocumento.trim() ||
        formEndereco.trim() ||
        formNatureza !== 'Entrada' ||
        formValor.trim() ||
        (formData && formData !== hoje) ||
        formDescricao.trim() ||
        formFormaPagamento !== 'PIX' ||
        formObservacao.trim(),
      )
    }
    const dataEdicao = reciboEmEdicao.data ? reciboEmEdicao.data.split('T')[0] : ''
    return (
      formNomePessoa.trim() !== (reciboEmEdicao.nome_pessoa || '').trim() ||
      formDocumento.trim() !== (reciboEmEdicao.documento || '').trim() ||
      formEndereco.trim() !== (reciboEmEdicao.endereco || '').trim() ||
      formNatureza !== (reciboEmEdicao.natureza || 'Entrada') ||
      formValor.trim() !== String(reciboEmEdicao.valor || '') ||
      formData !== dataEdicao ||
      formDescricao.trim() !== (reciboEmEdicao.descricao || '').trim() ||
      formFormaPagamento !== (reciboEmEdicao.forma_pagamento || 'PIX') ||
      formObservacao.trim() !== (reciboEmEdicao.observacao || '').trim()
    )
  }, [
    modalFormAberto,
    reciboEmEdicao,
    formNomePessoa,
    formDocumento,
    formEndereco,
    formNatureza,
    formValor,
    formData,
    formDescricao,
    formFormaPagamento,
    formObservacao,
  ])

  const tentarFecharModal = () => {
    if (isReciboDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      setModalFormAberto(false)
    }
  }

  // Carregar dados
  const carregarDados = useCallback(async () => {
    try {
      const records = await recibosService.listar()
      setRecibos(records)
    } catch (err) {
      console.error('Erro ao listar recibos:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar os recibos cadastrados.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Realtime
  useRealtime<Recibo>('recibos', () => {
    carregarDados()
  })

  // Abrir visualização imprimível
  const handleVerRecibo = (recibo: Recibo) => {
    setReciboSelecionado(recibo)
    setModalVisualizacaoAberto(true)
  }

  // Baixar PDF direto da lista de recibos
  const handleBaixarPdfDireto = async (recibo: Recibo) => {
    if (baixandoPdfId) return
    setBaixandoPdfId(recibo.id)
    try {
      const nomeArquivo = getNomeArquivoRecibo(recibo)
      await baixarPdfRecibo(recibo, emitente)
      toast({
        title: 'PDF gerado com sucesso!',
        description: `O arquivo "${nomeArquivo}" foi baixado.`,
      })
    } catch (err) {
      console.error('Erro ao baixar PDF do recibo:', err)
      toast({
        title: 'Erro ao gerar PDF',
        description:
          'Não foi possível baixar o recibo em formato PDF. Tente visualizá-lo ou usar a impressão.',
        variant: 'destructive',
      })
    } finally {
      setBaixandoPdfId(null)
    }
  }

  // Abrir modal Novo Recibo Avulso
  const handleNovoAvulso = () => {
    setReciboEmEdicao(null)
    setFormNomePessoa('')
    setFormDocumento('')
    setFormEndereco('')
    setFormNatureza('Entrada')
    setFormValor('')
    const hoje = new Date().toISOString().split('T')[0]
    setFormData(hoje)
    setFormDescricao('')
    setFormFormaPagamento('PIX')
    setFormObservacao('')
    setModalFormAberto(true)
  }

  // Callback ao selecionar cadastro no autocomplete
  const handleSelecionarCadastro = (sug: SugestaoCadastroPessoa) => {
    setFormNomePessoa(sug.nome)
    if (sug.documento) {
      setFormDocumento(sug.documento)
    }
    if (sug.enderecoFormatado) {
      setFormEndereco(sug.enderecoFormatado)
    }
  }

  // Abrir modal Editar (apenas para avulsos ou ajustes permitidos)
  const handleEditar = (recibo: Recibo) => {
    setReciboEmEdicao(recibo)
    setFormNomePessoa(recibo.nome_pessoa)
    setFormDocumento(recibo.documento || '')
    setFormEndereco(recibo.endereco || '')
    setFormNatureza(recibo.natureza || 'Entrada')
    setFormValor(recibo.valor ? String(recibo.valor) : '')
    setFormData(recibo.data ? recibo.data.split('T')[0] : '')
    setFormDescricao(recibo.descricao)
    setFormFormaPagamento(recibo.forma_pagamento || 'PIX')
    setFormObservacao(recibo.observacao || '')
    setModalFormAberto(true)
  }

  // Salvar Recibo
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formNomePessoa.trim() || !formDescricao.trim() || !formData) {
      toast({
        title: 'Campos incompletos',
        description: 'Preencha o nome da pessoa/empresa, descrição e data.',
        variant: 'destructive',
      })
      return
    }

    const valorNum = parseFloat(formValor.replace(',', '.'))
    if (isNaN(valorNum) || valorNum <= 0) {
      toast({
        title: 'Valor inválido',
        description: 'Informe um valor numérico positivo.',
        variant: 'destructive',
      })
      return
    }

    setSalvando(true)
    try {
      const payload = {
        tipo: (reciboEmEdicao?.tipo || 'Avulso') as TipoRecibo,
        origem: (reciboEmEdicao?.origem || 'Avulso') as OrigemRecibo,
        natureza: formNatureza,
        nome_pessoa: formNomePessoa.trim(),
        documento: formDocumento.trim() || undefined,
        endereco: formEndereco.trim() || undefined,
        valor: valorNum,
        data: `${formData} 12:00:00.000Z`,
        descricao: formDescricao.trim(),
        forma_pagamento: formFormaPagamento || undefined,
        observacao: formObservacao.trim() || undefined,
      }

      if (reciboEmEdicao) {
        await recibosService.atualizar(reciboEmEdicao.id, payload)
        toast({
          title: 'Recibo atualizado!',
          description: `Recibo Nº ${reciboEmEdicao.numero} alterado com sucesso.`,
        })
      } else {
        const criado = await recibosService.criar(payload)
        toast({
          title: 'Recibo emitido!',
          description: `Recibo Nº ${criado.numero} emitido com sucesso.`,
        })
        // Abre imediatamente para visualização e impressão
        setReciboSelecionado(criado)
        setModalVisualizacaoAberto(true)
      }

      setModalFormAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar recibo',
        description: error?.message || 'Falha ao gravar recibo.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Confirmar exclusão
  const handleConfirmarExclusao = async () => {
    if (!reciboParaExcluir) return
    try {
      await recibosService.excluir(reciboParaExcluir.id)
      toast({
        title: 'Recibo excluído!',
        description: `Recibo Nº ${reciboParaExcluir.numero} removido com sucesso.`,
      })
      setReciboParaExcluir(null)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Falha ao excluir recibo.',
        variant: 'destructive',
      })
    }
  }

  // Filtragem
  const recibosFiltrados = useMemo(() => {
    return recibos.filter((r) => {
      // Período
      if (apenasMesSelecionado && r.data && !r.data.startsWith(selectedMonth)) {
        return false
      }
      // Tipo (Vinculado / Avulso)
      if (filtroTipo !== 'todos' && r.tipo !== filtroTipo) {
        return false
      }
      // Origem
      if (filtroOrigem !== 'todos' && r.origem !== filtroOrigem) {
        return false
      }
      // Natureza (Entrada / Saída)
      if (filtroNatureza !== 'todos' && r.natureza !== filtroNatureza) {
        return false
      }
      // Busca
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchNum = String(r.numero).includes(termo)
        const matchNome = (r.nome_pessoa || '').toLowerCase().includes(termo)
        const matchDoc = (r.documento || '').toLowerCase().includes(termo)
        const matchDesc = (r.descricao || '').toLowerCase().includes(termo)
        const matchOrigem = (r.origem || '').toLowerCase().includes(termo)
        const matchForma = (r.forma_pagamento || '').toLowerCase().includes(termo)
        const matchValor = String(r.valor || '').includes(termo)
        if (
          !matchNum &&
          !matchNome &&
          !matchDoc &&
          !matchDesc &&
          !matchOrigem &&
          !matchForma &&
          !matchValor
        ) {
          return false
        }
      }
      return true
    })
  }, [
    recibos,
    apenasMesSelecionado,
    selectedMonth,
    filtroTipo,
    filtroOrigem,
    filtroNatureza,
    busca,
  ])

  // Métricas
  const totalGeral = useMemo(() => {
    return recibosFiltrados.reduce((acc, r) => acc + (r.valor || 0), 0)
  }, [recibosFiltrados])

  const totalEntradas = useMemo(() => {
    return recibosFiltrados
      .filter((r) => r.natureza === 'Entrada')
      .reduce((acc, r) => acc + (r.valor || 0), 0)
  }, [recibosFiltrados])

  const totalSaidas = useMemo(() => {
    return recibosFiltrados
      .filter((r) => r.natureza === 'Saída')
      .reduce((acc, r) => acc + (r.valor || 0), 0)
  }, [recibosFiltrados])

  // Lista de objetos de recibos selecionados
  const recibosSelecionadosParaLote = useMemo(() => {
    return recibos.filter((r) => recibosSelecionadosIds.includes(r.id))
  }, [recibos, recibosSelecionadosIds])

  // Handlers de seleção múltipla
  const todosFiltradosSelecionados = useMemo(() => {
    if (recibosFiltrados.length === 0) return false
    return recibosFiltrados.every((r) => recibosSelecionadosIds.includes(r.id))
  }, [recibosFiltrados, recibosSelecionadosIds])

  const algumFiltradoSelecionado = useMemo(() => {
    return recibosFiltrados.some((r) => recibosSelecionadosIds.includes(r.id))
  }, [recibosFiltrados, recibosSelecionadosIds])

  const handleToggleSelecionarTodos = () => {
    if (todosFiltradosSelecionados) {
      // Desmarca todos os filtrados
      const idsFiltrados = new Set(recibosFiltrados.map((r) => r.id))
      setRecibosSelecionadosIds((prev) => prev.filter((id) => !idsFiltrados.has(id)))
    } else {
      // Marca todos os filtrados
      const idsAtuais = new Set(recibosSelecionadosIds)
      recibosFiltrados.forEach((r) => idsAtuais.add(r.id))
      setRecibosSelecionadosIds(Array.from(idsAtuais))
    }
  }

  const handleToggleRecibo = (id: string) => {
    setRecibosSelecionadosIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const handleAbrirImpressaoLote = () => {
    if (recibosSelecionadosParaLote.length === 0) {
      toast({
        title: 'Nenhum recibo selecionado',
        description: 'Selecione ao menos 1 recibo para imprimir ou baixar em lote.',
        variant: 'destructive',
      })
      return
    }
    setModalImpressaoLoteAberto(true)
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Carregando sistema de recibos...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Header com Identidade Visual Infolegis */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#151821] p-5 rounded-xl border border-[#222736] shadow-xs">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="bg-[#0B0C11] p-1.5 rounded-lg border border-[#222736] shrink-0 shadow-2xs">
            <InfolegisLogo variant="horizontal" className="h-10 sm:h-12 w-auto" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-slate-100">Recibos Oficiais</h2>
              <Badge className="bg-[#D4AF37]/15 text-[#D4AF37] hover:bg-[#D4AF37]/20 border border-[#D4AF37]/30 text-[10px] font-semibold">
                Emitente: {emitente.cnpj}
              </Badge>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {emitente.razaoSocial} &bull; {emitente.cidadeUf} &bull; Emissão e impressão
              personalizada
            </p>
          </div>
        </div>
        <Button
          onClick={handleNovoAvulso}
          className="bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0B0C11] font-bold text-xs sm:text-sm h-10 px-4 shadow-sm shrink-0"
        >
          <Plus className="h-4 w-4 mr-2" />
          Emitir Recibo Avulso
        </Button>
      </div>

      {/* Cartão de Dados Cadastrais do Emitente para visualização rápida */}
      <div className="bg-[#151821] rounded-xl border border-[#222736] p-3.5 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-[#D4AF37]" />
          <span className="font-bold text-slate-100">
            {emitente.nomeFantasia} ({emitente.razaoSocial})
          </span>
          <span className="text-slate-500">|</span>
          <span className="font-mono text-[11px] text-slate-300">CNPJ: {emitente.cnpj}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
          <span className="flex items-center gap-1">
            <MapPin className="h-3 w-3 text-[#D4AF37]" />
            {emitente.endereco}
          </span>
          <span className="flex items-center gap-1">
            <Phone className="h-3 w-3 text-[#D4AF37]" />
            {emitente.telefones}
          </span>
          <span className="flex items-center gap-1">
            <Mail className="h-3 w-3 text-[#D4AF37]" />
            {emitente.email}
          </span>
        </div>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">
              Total de Recibos Emitidos
            </span>
            <p className="text-xl font-bold text-slate-900">{recibosFiltrados.length}</p>
            <p className="text-[11px] text-slate-500">
              {formatarMoeda(totalGeral)} em volume total
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-emerald-600 uppercase flex items-center gap-1">
              <ArrowDownLeft className="h-3.5 w-3.5" />
              Recibos de Entrada (Recebidos)
            </span>
            <p className="text-xl font-bold text-emerald-600">{formatarMoeda(totalEntradas)}</p>
            <p className="text-[11px] text-slate-500">
              {recibosFiltrados.filter((r) => r.natureza === 'Entrada').length} recibo(s)
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-rose-600 uppercase flex items-center gap-1">
              <ArrowUpRight className="h-3.5 w-3.5" />
              Recibos de Saída (Pagos)
            </span>
            <p className="text-xl font-bold text-rose-600">{formatarMoeda(totalSaidas)}</p>
            <p className="text-[11px] text-slate-500">
              {recibosFiltrados.filter((r) => r.natureza === 'Saída').length} recibo(s)
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[#0F4C81] uppercase">
              Recibos por Modalidade
            </span>
            <div className="flex items-center gap-2 mt-1">
              <Badge
                variant="outline"
                className="text-[10px] bg-blue-50 text-blue-700 border-blue-200"
              >
                Vinculados: {recibosFiltrados.filter((r) => r.tipo === 'Vinculado').length}
              </Badge>
              <Badge
                variant="outline"
                className="text-[10px] bg-slate-50 text-slate-700 border-slate-200"
              >
                Avulsos: {recibosFiltrados.filter((r) => r.tipo === 'Avulso').length}
              </Badge>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Último nº emitido:{' '}
              {recibos.length > 0 ? `#${Math.max(...recibos.map((r) => r.numero || 0))}` : '-'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Barra de Filtros e Busca */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por número, pessoa/empresa, documento, descrição ou origem..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            <Button
              variant={apenasMesSelecionado ? 'default' : 'outline'}
              size="sm"
              onClick={() => setApenasMesSelecionado(!apenasMesSelecionado)}
              className={
                apenasMesSelecionado
                  ? 'h-9 text-xs bg-[#0F4C81] text-white hover:bg-[#0C3D68]'
                  : 'h-9 text-xs border-[#E5E9F0] text-slate-600 hover:bg-slate-100'
              }
            >
              <Filter className="h-3.5 w-3.5 mr-1" />
              {apenasMesSelecionado ? `Apenas ${currentOption.label}` : 'Ver Todos os Meses'}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
            {/* Filtro Natureza */}
            <Select value={filtroNatureza} onValueChange={setFiltroNatureza}>
              <SelectTrigger className="w-[140px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                <SelectValue placeholder="Natureza" />
              </SelectTrigger>
              <SelectContent className="bg-white">
                <SelectItem value="todos" className="text-xs">
                  Todas Naturezas
                </SelectItem>
                <SelectItem value="Entrada" className="text-xs">
                  Entrada (Recebimento)
                </SelectItem>
                <SelectItem value="Saída" className="text-xs">
                  Saída (Pagamento)
                </SelectItem>
              </SelectContent>
            </Select>

            {/* Filtro Tipo */}
            <Select value={filtroTipo} onValueChange={setFiltroTipo}>
              <SelectTrigger className="w-[140px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent className="bg-white">
                <SelectItem value="todos" className="text-xs">
                  Todos os Tipos
                </SelectItem>
                <SelectItem value="Vinculado" className="text-xs">
                  Vinculado ao Sistema
                </SelectItem>
                <SelectItem value="Avulso" className="text-xs">
                  Recibo Avulso
                </SelectItem>
              </SelectContent>
            </Select>

            {/* Filtro Origem */}
            <Select value={filtroOrigem} onValueChange={setFiltroOrigem}>
              <SelectTrigger className="w-[180px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                <SelectValue placeholder="Origem" />
              </SelectTrigger>
              <SelectContent className="bg-white">
                <SelectItem value="todos" className="text-xs">
                  Todas as Origens
                </SelectItem>
                {ORIGENS_RECIBO.map((o) => (
                  <SelectItem key={o} value={o} className="text-xs">
                    {o}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Barra de Ações em Lote (quando há recibos selecionados) */}
      {recibosSelecionadosIds.length > 0 && (
        <div className="bg-[#151821] border-2 border-[#D4AF37]/50 rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg animate-fade-in text-slate-100">
          <div className="flex items-center gap-3">
            <span className="bg-[#D4AF37] text-slate-950 font-black text-xs px-2.5 py-1 rounded-md">
              {recibosSelecionadosIds.length}{' '}
              {recibosSelecionadosIds.length === 1 ? 'recibo selecionado' : 'recibos selecionados'}
            </span>
            <span className="text-xs text-slate-300">
              Layout A4 otimizado:{' '}
              <strong>
                {Math.ceil(recibosSelecionadosIds.length / 3)}{' '}
                {Math.ceil(recibosSelecionadosIds.length / 3) === 1 ? 'folha A4' : 'folhas A4'}
              </strong>{' '}
              (até 3 recibos de clientes diferentes empilhados por folha).
            </span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRecibosSelecionadosIds([])}
              className="h-8 text-xs border-[#222736] text-slate-300 hover:bg-[#1a1f2e] bg-[#0B0C11]"
            >
              Limpar seleção
            </Button>
            <Button
              onClick={handleAbrirImpressaoLote}
              size="sm"
              className="h-8 text-xs bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-bold shadow-xs"
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              Imprimir Selecionados ({recibosSelecionadosIds.length})
            </Button>
          </div>
        </div>
      )}

      {/* TABELA DE RECIBOS */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
              <tr>
                <th className="py-2.5 px-3 text-center w-10">
                  <div className="flex items-center justify-center">
                    <Checkbox
                      checked={todosFiltradosSelecionados}
                      onCheckedChange={handleToggleSelecionarTodos}
                      aria-label="Selecionar todos os recibos visíveis"
                      className="border-slate-300 data-[state=checked]:bg-[#D4AF37] data-[state=checked]:border-[#D4AF37]"
                    />
                  </div>
                </th>
                <th className="py-2.5 px-3 text-center w-16">Nº</th>
                <th className="py-2.5 px-3 text-left w-24">Data</th>
                <th className="py-2.5 px-3 text-left min-w-[140px] max-w-[200px]">
                  Pessoa / Empresa
                </th>
                <th className="py-2.5 px-3 text-left min-w-[200px]">Descrição do Objeto</th>
                <th className="py-2.5 px-3 text-center w-36">Natureza / Origem</th>
                <th className="py-2.5 px-3 text-right w-28 whitespace-nowrap">Valor (R$)</th>
                <th className="py-2.5 px-3 text-center w-48">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recibosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Nenhum recibo encontrado com os filtros selecionados.
                  </td>
                </tr>
              ) : (
                recibosFiltrados.map((item) => {
                  const isEntrada = item.natureza === 'Entrada'
                  const isAvulso = item.tipo === 'Avulso'
                  const isSelecionado = recibosSelecionadosIds.includes(item.id)

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isSelecionado ? 'bg-amber-50/70 hover:bg-amber-50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {/* Checkbox de seleção */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center">
                          <Checkbox
                            checked={isSelecionado}
                            onCheckedChange={() => handleToggleRecibo(item.id)}
                            aria-label={`Selecionar recibo Nº ${item.numero}`}
                            className="border-slate-300 data-[state=checked]:bg-[#D4AF37] data-[state=checked]:border-[#D4AF37]"
                          />
                        </div>
                      </td>

                      {/* Número */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                          #{String(item.numero).padStart(4, '0')}
                        </span>
                      </td>

                      {/* Data */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-medium">
                        {formatarData(item.data)}
                      </td>

                      {/* Pessoa / Empresa */}
                      <td className="py-2.5 px-3 font-semibold text-slate-800 break-words">
                        <div className="flex flex-col">
                          <span className="leading-snug">{item.nome_pessoa}</span>
                          {item.documento && (
                            <span className="text-[10px] text-slate-400 font-normal">
                              Doc: {item.documento}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Descrição */}
                      <td className="py-2.5 px-3 text-slate-600 break-words">
                        <span className="leading-snug block" title={item.descricao}>
                          {item.descricao}
                        </span>
                        {item.forma_pagamento && (
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            Forma: {item.forma_pagamento}
                          </span>
                        )}
                      </td>

                      {/* Natureza e Origem */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 items-center">
                          <Badge
                            className={`text-[10px] font-semibold border-0 py-0 px-2 ${
                              isEntrada
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-rose-100 text-rose-800 hover:bg-rose-100'
                            }`}
                          >
                            {isEntrada ? 'Entrada' : 'Saída'}
                          </Badge>
                          <span className="text-[10px] text-slate-400">
                            {item.origem} ({item.tipo})
                          </span>
                        </div>
                      </td>

                      {/* Valor */}
                      <td
                        className={`py-2.5 px-3 text-right font-bold whitespace-nowrap text-xs sm:text-sm ${
                          isEntrada ? 'text-emerald-600' : 'text-slate-900'
                        }`}
                      >
                        {formatarMoeda(item.valor)}
                      </td>

                      {/* Ações */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleBaixarPdfDireto(item)}
                            disabled={baixandoPdfId === item.id}
                            className="h-7 px-1.5 sm:px-2 text-[11px] text-[#1F3864] border-[#1F3864]/30 hover:bg-[#1F3864]/10 font-medium shadow-2xs shrink-0"
                            title="Baixar Recibo em PDF"
                          >
                            {baixandoPdfId === item.id ? (
                              <>
                                <Loader2 className="h-3 w-3 mr-1 animate-spin text-[#1F3864]" />
                                <span className="hidden sm:inline">Gerando...</span>
                              </>
                            ) : (
                              <>
                                <Download className="h-3 w-3 sm:mr-1 text-[#1F3864]" />
                                <span className="hidden sm:inline">Baixar PDF</span>
                              </>
                            )}
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleVerRecibo(item)}
                            className="h-7 px-1.5 sm:px-2 text-[11px] text-[#0F4C81] border-[#0F4C81]/30 hover:bg-[#0F4C81]/10 font-medium shrink-0"
                            title="Ver e Imprimir Recibo"
                          >
                            <Eye className="h-3 w-3 sm:mr-1" />
                            <span className="hidden sm:inline">Ver / Imprimir</span>
                          </Button>

                          {isAvulso && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEditar(item)}
                              className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded shrink-0"
                              title="Editar recibo avulso"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}

                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setReciboParaExcluir(item)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                            title="Excluir recibo"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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

      {/* MODAL DE VISUALIZAÇÃO E IMPRESSÃO DE RECIBO ÚNICO */}
      <ReciboModal
        recibo={reciboSelecionado}
        open={modalVisualizacaoAberto}
        onOpenChange={setModalVisualizacaoAberto}
      />

      {/* MODAL DE IMPRESSÃO EM LOTE (ATÉ 3 RECIBOS POR FOLHA A4) */}
      <ModalImprimirRecibosLote
        recibos={recibosSelecionadosParaLote}
        open={modalImpressaoLoteAberto}
        onOpenChange={setModalImpressaoLoteAberto}
      />

      {/* Diálogo de confirmação de descarte de recibo */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          setConfirmarDescarteAberto(false)
          setModalFormAberto(false)
        }}
        onCancel={() => setConfirmarDescarteAberto(false)}
      />

      {/* MODAL: EMISSÃO DE RECIBO AVULSO / EDIÇÃO */}
      <Dialog
        open={modalFormAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModal()
          } else {
            setModalFormAberto(true)
          }
        }}
      >
        <DialogContent
          preventClose={isReciboDirty}
          onCloseAttempt={tentarFecharModal}
          className="sm:max-w-xl bg-[#151821] border-[#222736] text-slate-100 max-h-[92vh] overflow-y-auto shadow-2xl"
        >
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-100">
                {reciboEmEdicao
                  ? `Editar Recibo Nº ${reciboEmEdicao.numero}`
                  : 'Emitir Recibo Avulso'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Preencha as informações do recebedor/pagador e a descrição dos serviços ou bens.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Natureza (Entrada ou Saída) */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-200">Natureza do Recibo *</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormNatureza('Entrada')}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      formNatureza === 'Entrada'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 shadow-xs'
                        : 'bg-[#0B0C11] text-slate-400 border-[#222736] hover:bg-[#1B1F2B]'
                    }`}
                  >
                    <ArrowDownLeft className="h-4 w-4 text-emerald-400" />
                    Entrada (Recebemos de...)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormNatureza('Saída')}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      formNatureza === 'Saída'
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/40 shadow-xs'
                        : 'bg-[#0B0C11] text-slate-400 border-[#222736] hover:bg-[#1B1F2B]'
                    }`}
                  >
                    <ArrowUpRight className="h-4 w-4 text-rose-400" />
                    Saída (Pagamos a...)
                  </button>
                </div>
              </div>

              {/* Nome da Pessoa / Empresa com Autocomplete */}
              <AutocompleteNomeRecibo
                valor={formNomePessoa}
                onChangeValor={setFormNomePessoa}
                onSelectCadastro={handleSelecionarCadastro}
                required
              />

              {/* CPF / CNPJ e Forma de Pagamento */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="documento" className="text-xs font-semibold text-slate-200">
                    CPF ou CNPJ <span className="text-slate-400 font-normal">(Opcional)</span>
                  </Label>
                  <Input
                    id="documento"
                    placeholder="000.000.000-00"
                    value={formDocumento}
                    onChange={(e) => setFormDocumento(e.target.value)}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] text-xs h-9"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="forma_pagamento" className="text-xs font-semibold text-slate-200">
                    Forma de Pagamento
                  </Label>
                  <Select value={formFormaPagamento} onValueChange={setFormFormaPagamento}>
                    <SelectTrigger
                      id="forma_pagamento"
                      className="bg-[#0B0C11] border-[#222736] text-slate-100 text-xs h-9 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                    >
                      <SelectValue placeholder="Selecione a forma" />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                      <SelectItem
                        value="PIX"
                        className="text-xs focus:bg-[#D4AF37]/20 focus:text-slate-100"
                      >
                        PIX
                      </SelectItem>
                      <SelectItem
                        value="Transferência Bancária"
                        className="text-xs focus:bg-[#D4AF37]/20 focus:text-slate-100"
                      >
                        Transferência Bancária
                      </SelectItem>
                      <SelectItem
                        value="Dinheiro em Espécie"
                        className="text-xs focus:bg-[#D4AF37]/20 focus:text-slate-100"
                      >
                        Dinheiro em Espécie
                      </SelectItem>
                      <SelectItem
                        value="Cartão de Crédito"
                        className="text-xs focus:bg-[#D4AF37]/20 focus:text-slate-100"
                      >
                        Cartão de Crédito
                      </SelectItem>
                      <SelectItem
                        value="Cartão de Débito"
                        className="text-xs focus:bg-[#D4AF37]/20 focus:text-slate-100"
                      >
                        Cartão de Débito
                      </SelectItem>
                      <SelectItem
                        value="Boleto Bancário"
                        className="text-xs focus:bg-[#D4AF37]/20 focus:text-slate-100"
                      >
                        Boleto Bancário
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Endereço Completo do Pagador/Recebedor (preenchido pelo autocomplete ou editável) */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="endereco"
                  className="text-xs font-semibold text-slate-200 flex items-center justify-between"
                >
                  <span>
                    Endereço Completo{' '}
                    <span className="text-slate-400 font-normal">
                      (Opcional, impresso no recibo)
                    </span>
                  </span>
                  {formEndereco && (
                    <span className="text-[10px] text-[#D4AF37] font-normal">
                      Incluído no documento
                    </span>
                  )}
                </Label>
                <Input
                  id="endereco"
                  placeholder="Rua, número, bairro, cidade/UF, CEP..."
                  value={formEndereco}
                  onChange={(e) => setFormEndereco(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] text-xs h-9"
                />
              </div>

              {/* Valor e Data */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="valor" className="text-xs font-semibold text-slate-200">
                    Valor (R$) *
                  </Label>
                  <Input
                    id="valor"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0,00"
                    value={formValor}
                    onChange={(e) => setFormValor(e.target.value)}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] text-xs h-9"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="data" className="text-xs font-semibold text-slate-200">
                    Data do Recibo *
                  </Label>
                  <Input
                    id="data"
                    type="date"
                    value={formData}
                    onChange={(e) => setFormData(e.target.value)}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] text-xs h-9 [color-scheme:dark]"
                    required
                  />
                </div>
              </div>

              {/* Descrição */}
              <div className="space-y-1.5">
                <Label htmlFor="descricao" className="text-xs font-semibold text-slate-200">
                  Referente a (Descrição detalhada) *
                </Label>
                <Textarea
                  id="descricao"
                  placeholder="Ex.: Serviços de consultoria tributária prestados no mês de setembro/2026..."
                  value={formDescricao}
                  onChange={(e) => setFormDescricao(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] text-xs resize-none"
                  rows={3}
                  required
                />
              </div>

              {/* Observação */}
              <div className="space-y-1.5">
                <Label htmlFor="observacao" className="text-xs font-semibold text-slate-200">
                  Observação adicional{' '}
                  <span className="text-slate-400 font-normal">(Opcional)</span>
                </Label>
                <Input
                  id="observacao"
                  placeholder="Ex.: Quitação integral dada na data presente"
                  value={formObservacao}
                  onChange={(e) => setFormObservacao(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] text-xs h-9"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2 border-t border-[#222736]">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModal}
                className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e] h-9"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvando}
                className="text-xs bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold h-9 shadow-xs"
              >
                {salvando ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Gerando Recibo...
                  </>
                ) : reciboEmEdicao ? (
                  'Salvar Alterações'
                ) : (
                  'Emitir e Visualizar Recibo'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de Exclusão */}
      <AlertDialog
        open={!!reciboParaExcluir}
        onOpenChange={(open) => !open && setReciboParaExcluir(null)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-rose-500">
              <AlertCircle className="h-5 w-5" />
              <AlertDialogTitle className="text-base font-bold text-slate-100">
                Confirmar Exclusão de Recibo
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-400">
              Deseja realmente excluir o recibo Nº{' '}
              <strong className="text-slate-200">{reciboParaExcluir?.numero}</strong> (
              {reciboParaExcluir?.nome_pessoa} - {formatarMoeda(reciboParaExcluir?.valor || 0)})?
              Esta ação removerá o recibo de forma definitiva.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              Excluir Recibo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
