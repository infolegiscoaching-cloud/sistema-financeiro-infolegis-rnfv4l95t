import { useState, useEffect, useRef, useMemo } from 'react'
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Users,
  Truck,
  ArrowDownCircle,
  ArrowUpCircle,
  FileCheck2,
  RefreshCw,
  Loader2,
  Filter,
  ArrowRight,
  Info,
  Check,
  Building2,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Progress } from '@/components/ui/progress'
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
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import {
  type TipoImportacao,
  MODELOS_IMPORTACAO,
  baixarModeloExcel,
  baixarModeloCsv,
} from '@/services/importacaoModelos'
import {
  processarArquivoImportacao,
  type LinhaImportacao,
  type ResultadoParseImportacao,
  type ClienteFornecedorMapeado,
  type ContaFinanceiraMapeada,
} from '@/services/importacaoParser'
import {
  executarGravacaoImportacao,
  type ResumoImportacaoFinal,
} from '@/services/importacaoExecucao'
import { clientesService } from '@/services/clientes'
import { fornecedoresService } from '@/services/fornecedores'
import type { Cliente, Fornecedor } from '@/types/financeiro'
import { SETORES, formatarMoeda } from '@/types/financeiro'
import { normalizarClasseCorLegada } from '@/services/setores'

export default function ImportarDados() {
  const { toast } = useToast()
  const inputArquivoRef = useRef<HTMLInputElement | null>(null)

  // Tipo selecionado no topo
  const [tipoSelecionado, setTipoSelecionado] = useState<TipoImportacao>('clientes')

  // Arquivo carregado
  const [arquivoAtual, setArquivoAtual] = useState<File | null>(null)
  const [estaArrastando, setEstaArrastando] = useState(false)
  const [lendoArquivo, setLendoArquivo] = useState(false)

  // Dados existentes do banco (para detecção de duplicidades)
  const [clientesExistentes, setClientesExistentes] = useState<Cliente[]>([])
  const [fornecedoresExistentes, setFornecedoresExistentes] = useState<Fornecedor[]>([])
  const [carregandoCadastros, setCarregandoCadastros] = useState(true)

  // Prévia dos dados lidos
  const [resultadoParse, setResultadoParse] = useState<ResultadoParseImportacao | null>(null)

  // Filtro de exibição na tabela de prévia: 'todos' | 'validos' | 'erros' | 'duplicados'
  const [filtroTabela, setFiltroTabela] = useState<'todos' | 'validos' | 'erros' | 'duplicados'>(
    'todos',
  )

  // Execução da importação
  const [importando, setImportando] = useState(false)
  const [progresso, setProgresso] = useState<{ atual: number; total: number }>({
    atual: 0,
    total: 0,
  })

  // Modal com o Resumo Final
  const [modalResumoAberto, setModalResumoAberto] = useState(false)
  const [resumoFinal, setResumoFinal] = useState<ResumoImportacaoFinal | null>(null)

  // Carregar cadastros existentes para validação de duplicidade
  const carregarCadastros = async () => {
    setCarregandoCadastros(true)
    try {
      const [cls, forns] = await Promise.all([
        clientesService.listar(),
        fornecedoresService.listar(),
      ])
      setClientesExistentes(cls)
      setFornecedoresExistentes(forns)
    } catch (err) {
      console.warn('Erro ao carregar clientes/fornecedores para checagem de duplicidade:', err)
    } finally {
      setCarregandoCadastros(false)
    }
  }

  useEffect(() => {
    carregarCadastros()
  }, [])

  // Modelo do tipo selecionado
  const modeloAtual = MODELOS_IMPORTACAO[tipoSelecionado]

  // Limpar arquivo e prévia ao trocar de tipo
  const handleTrocarTipo = (novoTipo: TipoImportacao) => {
    setTipoSelecionado(novoTipo)
    setArquivoAtual(null)
    setResultadoParse(null)
    setFiltroTabela('todos')
    if (inputArquivoRef.current) inputArquivoRef.current.value = ''
  }

  // Manipular arquivo recebido
  const processarArquivo = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (ext !== 'xlsx' && ext !== 'xls' && ext !== 'csv') {
      toast({
        title: 'Formato não suportado',
        description: 'Envie um arquivo no formato Excel (.xlsx/.xls) ou texto (.csv).',
        variant: 'destructive',
      })
      return
    }

    setLendoArquivo(true)
    setArquivoAtual(file)
    try {
      // Base existente para duplicidade
      const baseExistente =
        tipoSelecionado === 'clientes'
          ? clientesExistentes.map((c) => ({
              id: c.id,
              nome: c.nome,
              cpf_cnpj: c.tipo === 'pj' ? c.cnpj || c.cpf_cnpj : c.cpf || c.cpf_cnpj,
            }))
          : tipoSelecionado === 'fornecedores'
            ? fornecedoresExistentes.map((f) => ({ id: f.id, nome: f.nome, cpf_cnpj: f.cpf_cnpj }))
            : []

      const resultado = await processarArquivoImportacao(file, tipoSelecionado, baseExistente)

      if (resultado.totalLidas === 0) {
        toast({
          title: 'Arquivo sem registros',
          description: 'A planilha ou CSV não contém dados válidos abaixo do cabeçalho.',
          variant: 'destructive',
        })
        setResultadoParse(null)
        setArquivoAtual(null)
      } else {
        setResultadoParse(resultado)
        setFiltroTabela('todos')
        toast({
          title: 'Arquivo processado!',
          description: `${resultado.totalLidas} linha(s) encontrada(s): ${resultado.linhasValidas} válida(s), ${resultado.linhasComErro} com erro.`,
        })
      }
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Falha ao ler arquivo',
        description: error?.message || 'Verifique se o arquivo está corrompido ou protegido.',
        variant: 'destructive',
      })
      setResultadoParse(null)
      setArquivoAtual(null)
    } finally {
      setLendoArquivo(false)
    }
  }

  // Eventos de Drag & Drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setEstaArrastando(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setEstaArrastando(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setEstaArrastando(false)
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processarArquivo(e.dataTransfer.files[0])
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processarArquivo(e.target.files[0])
    }
  }

  // Alterar ação de duplicidade de uma linha individualmente
  const handleAlterarAcaoDuplicidade = (numeroLinha: number, acao: 'atualizar' | 'pular') => {
    if (!resultadoParse) return
    const novasLinhas = resultadoParse.linhas.map((l) => {
      if (l.numeroLinha === numeroLinha) {
        return { ...l, acaoDuplicidade: acao }
      }
      return l
    })
    setResultadoParse({ ...resultadoParse, linhas: novasLinhas })
  }

  // Definir ação global para todas as duplicidades encontradas
  const handleAplicarAcaoGlobalDuplicidade = (acao: 'atualizar' | 'pular') => {
    if (!resultadoParse) return
    const novasLinhas = resultadoParse.linhas.map((l) => {
      if (l.ehDuplicado) {
        return { ...l, acaoDuplicidade: acao }
      }
      return l
    })
    setResultadoParse({ ...resultadoParse, linhas: novasLinhas })
    toast({
      title: 'Ação aplicada',
      description: `Todas as duplicidades foram definidas para: ${acao === 'atualizar' ? 'Atualizar registro existente' : 'Pular linha'}.`,
    })
  }

  // Filtragem da tabela de prévia
  const linhasFiltradas = useMemo(() => {
    if (!resultadoParse) return []
    if (filtroTabela === 'validos') {
      return resultadoParse.linhas.filter((l) => l.valida && !l.ehDuplicado)
    }
    if (filtroTabela === 'erros') {
      return resultadoParse.linhas.filter((l) => !l.valida)
    }
    if (filtroTabela === 'duplicados') {
      return resultadoParse.linhas.filter((l) => l.ehDuplicado)
    }
    return resultadoParse.linhas
  }, [resultadoParse, filtroTabela])

  // Confirmar e Executar Importação no PocketBase
  const handleConfirmarImportacao = async () => {
    if (!resultadoParse) return

    if (resultadoParse.linhasValidas === 0) {
      toast({
        title: 'Nenhuma linha válida',
        description: 'Corrija os erros na planilha antes de prosseguir com a importação.',
        variant: 'destructive',
      })
      return
    }

    setImportando(true)
    setProgresso({ atual: 0, total: resultadoParse.linhas.length })

    try {
      const resumo = await executarGravacaoImportacao(
        tipoSelecionado,
        resultadoParse.linhas,
        clientesExistentes,
        fornecedoresExistentes,
        (atual, total) => {
          setProgresso({ atual, total })
        },
      )

      setResumoFinal(resumo)
      setModalResumoAberto(true)

      // Recarregar cadastros em memória
      await carregarCadastros()

      // Reset da prévia
      setArquivoAtual(null)
      setResultadoParse(null)
      if (inputArquivoRef.current) inputArquivoRef.current.value = ''

      toast({
        title: 'Importação concluída!',
        description: `${resumo.totalImportadas} registro(s) importado(s) e ${resumo.totalAtualizadas} atualizado(s).`,
      })
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro durante a importação',
        description: error?.message || 'Ocorreu um erro ao gravar os dados.',
        variant: 'destructive',
      })
    } finally {
      setImportando(false)
    }
  }

  // Ícone por tipo
  const getIconeTipo = (t: TipoImportacao) => {
    switch (t) {
      case 'clientes':
        return <Users className="h-5 w-5 text-sky-400" />
      case 'fornecedores':
        return <Truck className="h-5 w-5 text-[#00A3A1]" />
      case 'contas_pagar':
        return <ArrowDownCircle className="h-5 w-5 text-rose-600" />
      case 'contas_pagas':
        return <FileCheck2 className="h-5 w-5 text-emerald-600" />
      case 'contas_receber':
        return <ArrowUpCircle className="h-5 w-5 text-emerald-600" />
      case 'contas_recebidas':
        return <CheckCircle2 className="h-5 w-5 text-sky-400" />
    }
  }

  return (
    <div className="space-y-6">
      {/* CABEÇALHO DA TELA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-xl border border-[#E5E9F0] shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-lg bg-sky-400/10 text-sky-400">
              <UploadCloud className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-[#1F3864]">Importação de Dados</h2>
              <p className="text-sm text-slate-500">
                Baixe o modelo oficial preenchido com cabeçalhos exatos e importe registros em lote
                via Excel ou CSV.
              </p>
            </div>
          </div>
        </div>

        {/* SELETOR RÁPIDO DO TIPO */}
        <div className="flex items-center gap-2">
          <Label className="text-xs font-semibold text-slate-600 shrink-0">Tipo de Dado:</Label>
          <Select
            value={tipoSelecionado}
            onValueChange={(val) => handleTrocarTipo(val as TipoImportacao)}
          >
            <SelectTrigger className="w-[220px] bg-white border-slate-200 text-xs font-semibold text-[#1F3864]">
              <SelectValue placeholder="Selecione o tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="clientes" className="text-xs font-medium">
                Clientes
              </SelectItem>
              <SelectItem value="fornecedores" className="text-xs font-medium">
                Fornecedores
              </SelectItem>
              <SelectItem value="contas_pagar" className="text-xs font-medium">
                Contas a Pagar
              </SelectItem>
              <SelectItem value="contas_pagas" className="text-xs font-medium">
                Contas Pagas (Quitadas)
              </SelectItem>
              <SelectItem value="contas_receber" className="text-xs font-medium">
                Contas a Receber
              </SelectItem>
              <SelectItem value="contas_recebidas" className="text-xs font-medium">
                Contas Recebidas (Quitadas)
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* TABS DE SELEÇÃO RÁPIDA VISUAL DOS 6 TIPOS */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {(Object.keys(MODELOS_IMPORTACAO) as TipoImportacao[]).map((t) => {
          const item = MODELOS_IMPORTACAO[t]
          const isAtivo = tipoSelecionado === t
          return (
            <button
              key={t}
              onClick={() => handleTrocarTipo(t)}
              className={`p-3.5 rounded-xl border text-left transition-all duration-200 flex flex-col justify-between ${
                isAtivo
                  ? 'bg-white border-sky-400 shadow-md ring-2 ring-sky-400/20'
                  : 'bg-white/80 border-[#E5E9F0] hover:bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="p-1.5 rounded-md bg-slate-50 border border-slate-100">
                  {getIconeTipo(t)}
                </span>
                {isAtivo && (
                  <Badge className="bg-sky-500 text-white text-[10px] px-1.5 py-0">Ativo</Badge>
                )}
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">{item.titulo}</p>
                <p className="text-[11px] text-slate-500 line-clamp-1">{item.subtitulo}</p>
              </div>
            </button>
          )
        })}
      </div>

      {/* CARD PRINCIPAL: DOWNLOAD DO MODELO + ÁREA DE UPLOAD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* BLOCO ESQUERDO: DOWNLOAD DOS MODELOS E INSTRUÇÕES */}
        <Card className="lg:col-span-5 border-[#E5E9F0] bg-white shadow-xs">
          <CardHeader className="pb-3 border-b border-[#E5E9F0]">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-md bg-teal-50 text-[#00A3A1] border border-teal-100">
                <Download className="h-4 w-4" />
              </span>
              <div>
                <CardTitle className="text-sm font-bold text-[#1F3864]">
                  Passo 1: Baixar Arquivo Modelo
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Modelos com cabeçalhos oficiais e exemplos em português
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Cadastro: {modeloAtual.titulo}</span>
                <Badge variant="outline" className="text-[10px] border-slate-300">
                  {modeloAtual.cabecalhos.length} colunas
                </Badge>
              </div>
              <p className="text-[11px] text-slate-600">{modeloAtual.subtitulo}</p>

              <div className="pt-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Colunas obrigatórias e opcionais:
                </p>
                <div className="flex flex-wrap gap-1">
                  {modeloAtual.cabecalhos.map((c) => (
                    <span
                      key={c}
                      className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono text-slate-600"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* BOTÕES DE DOWNLOAD DO MODELO */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Escolha o formato preferido para download:
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  variant="outline"
                  onClick={() => baixarModeloExcel(tipoSelecionado)}
                  className="w-full flex items-center justify-center gap-2 text-xs font-semibold h-10 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800 text-emerald-700"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Modelo Excel (.xlsx)
                </Button>
                <Button
                  variant="outline"
                  onClick={() => baixarModeloCsv(tipoSelecionado)}
                  className="w-full flex items-center justify-center gap-2 text-xs font-semibold h-10 border-sky-400/30 hover:bg-sky-400/10 text-sky-400"
                >
                  <Download className="h-4 w-4" />
                  Modelo CSV (.csv pt-BR)
                </Button>
              </div>
              <p className="text-[11px] text-slate-400 leading-tight">
                * O CSV utiliza ponto-e-vírgula (;) e codificação UTF-8 com BOM para abrir
                perfeitamente no Excel sem desconfigurar acentos.
              </p>
            </div>

            {/* DICAS DE VALIDAÇÃO */}
            <div className="p-3 bg-sky-400/10 rounded-lg border border-sky-400/30 text-xs text-sky-300 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-xs text-sky-400">
                <Info className="h-3.5 w-3.5" />
                Regras de Validação Automática:
              </div>
              <ul className="list-disc list-inside text-[11px] text-sky-300 space-y-0.5 pl-1">
                <li>
                  Valores aceitam padrão brasileiro (ex: <strong>1.234,56</strong> ou{' '}
                  <strong>1234,56</strong>).
                </li>
                <li>
                  Datas aceitam <strong>DD/MM/AAAA</strong> ou <strong>AAAA-MM-DD</strong>.
                </li>
                <li>CPF (11 dígitos) e CNPJ (14 dígitos) passam por cálculo verificador.</li>
                <li>
                  Duplicidades de CPF/CNPJ já cadastrados podem ser <strong>atualizadas</strong> ou{' '}
                  <strong>puladas</strong>.
                </li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* BLOCO DIREITO: ÁREA DE UPLOAD (DRAG & DROP) */}
        <Card className="lg:col-span-7 border-[#E5E9F0] bg-white shadow-xs">
          <CardHeader className="pb-3 border-b border-[#E5E9F0]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-md bg-sky-400/10 text-sky-400">
                  <UploadCloud className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle className="text-sm font-bold text-[#1F3864]">
                    Passo 2: Enviar Arquivo Preenchido
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Selecione ou arraste seu arquivo .xlsx ou .csv preenchido
                  </CardDescription>
                </div>
              </div>

              {arquivoAtual && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setArquivoAtual(null)
                    setResultadoParse(null)
                    if (inputArquivoRef.current) inputArquivoRef.current.value = ''
                  }}
                  className="text-xs text-slate-500 hover:text-rose-600 h-8"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1" />
                  Trocar Arquivo
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-4 space-y-4">
            {/* Input escondido */}
            <input
              type="file"
              ref={inputArquivoRef}
              onChange={handleFileChange}
              accept=".xlsx,.xls,.csv"
              className="hidden"
            />

            {/* Dropzone */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => inputArquivoRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all duration-200 flex flex-col items-center justify-center gap-3 ${
                estaArrastando
                  ? 'border-sky-400 bg-sky-400/10 scale-[1.01]'
                  : arquivoAtual
                    ? 'border-emerald-300 bg-emerald-50/40'
                    : 'border-slate-300 hover:border-sky-400 hover:bg-slate-50/70'
              }`}
            >
              {lendoArquivo ? (
                <div className="py-6 flex flex-col items-center gap-2">
                  <Loader2 className="h-10 w-10 text-sky-400 animate-spin" />
                  <p className="text-sm font-bold text-slate-700">Lendo e validando linhas...</p>
                  <p className="text-xs text-slate-500">
                    Verificando colunas, cálculos e duplicidades
                  </p>
                </div>
              ) : arquivoAtual ? (
                <div className="py-2 flex flex-col items-center gap-2">
                  <div className="p-3 rounded-full bg-emerald-100 text-emerald-700">
                    <FileCheck2 className="h-8 w-8" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">{arquivoAtual.name}</p>
                    <p className="text-xs text-slate-500">
                      {(arquivoAtual.size / 1024).toFixed(1)} KB &bull; Pronto para validação
                    </p>
                  </div>
                  <Badge className="bg-emerald-600 text-white text-xs mt-1">
                    Arquivo Carregado
                  </Badge>
                  <p className="text-[11px] text-slate-400">
                    Clique para trocar de arquivo se desejar
                  </p>
                </div>
              ) : (
                <>
                  <div className="p-4 rounded-full bg-slate-100 text-sky-400">
                    <UploadCloud className="h-8 w-8" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-700">
                      Arraste e solte o arquivo aqui, ou{' '}
                      <span className="text-sky-400 underline">procure no computador</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      Formatos aceitos: Microsoft Excel (.xlsx, .xls) ou Texto delimitado (.csv)
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 font-medium">
                    <span>Máximo de 5.000 linhas por lote</span>
                    <span>&bull;</span>
                    <span>Auto-detecção de cabeçalhos</span>
                  </div>
                </>
              )}
            </div>

            {/* RESUMO DOS RESULTADOS DA LEITURA SE HOUVER */}
            {resultadoParse && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-[11px] font-semibold text-slate-500">Total Lidas</p>
                  <p className="text-lg font-bold text-slate-800">{resultadoParse.totalLidas}</p>
                </div>
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                  <p className="text-[11px] font-semibold text-emerald-700">Linhas Válidas</p>
                  <p className="text-lg font-bold text-emerald-800">
                    {resultadoParse.linhasValidas}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200">
                  <p className="text-[11px] font-semibold text-rose-700">Linhas com Erro</p>
                  <p className="text-lg font-bold text-rose-800">{resultadoParse.linhasComErro}</p>
                </div>
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <p className="text-[11px] font-semibold text-amber-700">Duplicidades</p>
                  <p className="text-lg font-bold text-amber-800">
                    {resultadoParse.linhasDuplicadas}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* BLOCO DE PRÉVIA DOS DADOS + VALIDAÇÃO EM TABELA */}
      {resultadoParse && (
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardHeader className="pb-3 border-b border-[#E5E9F0]">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold text-[#1F3864] flex items-center gap-2">
                  <span>Passo 3: Prévia dos Dados e Validações</span>
                  <Badge variant="outline" className="text-xs">
                    {linhasFiltradas.length} de {resultadoParse.totalLidas} registros exibidos
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Confira as linhas lidas antes de gravar. Linhas com erro serão ignoradas ou
                  requerem ajuste.
                </CardDescription>
              </div>

              {/* FILTROS E AÇÕES GLOBAIS DE DUPLICIDADE */}
              <div className="flex flex-wrap items-center gap-2">
                {resultadoParse.linhasDuplicadas > 0 && (
                  <div className="flex items-center gap-1.5 p-1 bg-amber-50 border border-amber-200 rounded-lg text-xs">
                    <span className="font-semibold text-amber-800 px-1">Duplicidades:</span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleAplicarAcaoGlobalDuplicidade('atualizar')}
                      className="h-7 text-[11px] bg-white hover:bg-amber-100 text-amber-900 border-amber-300"
                    >
                      Atualizar Todos
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleAplicarAcaoGlobalDuplicidade('pular')}
                      className="h-7 text-[11px] bg-white hover:bg-amber-100 text-amber-900 border-amber-300"
                    >
                      Pular Todos
                    </Button>
                  </div>
                )}

                {/* FILTRO VISUAL */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                  <Button
                    size="sm"
                    variant={filtroTabela === 'todos' ? 'default' : 'ghost'}
                    onClick={() => setFiltroTabela('todos')}
                    className={`h-7 text-xs ${
                      filtroTabela === 'todos' ? 'bg-sky-500 text-white' : 'text-slate-600'
                    }`}
                  >
                    Todos ({resultadoParse.totalLidas})
                  </Button>
                  <Button
                    size="sm"
                    variant={filtroTabela === 'validos' ? 'default' : 'ghost'}
                    onClick={() => setFiltroTabela('validos')}
                    className={`h-7 text-xs ${
                      filtroTabela === 'validos' ? 'bg-emerald-700 text-white' : 'text-slate-600'
                    }`}
                  >
                    Válidos ({resultadoParse.linhasValidas})
                  </Button>
                  {resultadoParse.linhasComErro > 0 && (
                    <Button
                      size="sm"
                      variant={filtroTabela === 'erros' ? 'default' : 'ghost'}
                      onClick={() => setFiltroTabela('erros')}
                      className={`h-7 text-xs ${
                        filtroTabela === 'erros' ? 'bg-rose-700 text-white' : 'text-rose-600'
                      }`}
                    >
                      Com Erro ({resultadoParse.linhasComErro})
                    </Button>
                  )}
                  {resultadoParse.linhasDuplicadas > 0 && (
                    <Button
                      size="sm"
                      variant={filtroTabela === 'duplicados' ? 'default' : 'ghost'}
                      onClick={() => setFiltroTabela('duplicados')}
                      className={`h-7 text-xs ${
                        filtroTabela === 'duplicados' ? 'bg-amber-600 text-white' : 'text-amber-700'
                      }`}
                    >
                      Duplicados ({resultadoParse.linhasDuplicadas})
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {/* AVISOS DE VALIDAÇÃO GERAL */}
            {resultadoParse.linhasComErro > 0 && (
              <div className="p-4 bg-rose-50 border-b border-rose-200 flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="text-xs text-rose-800 space-y-1">
                  <p className="font-bold">
                    Atenção: {resultadoParse.linhasComErro} linha(s) com inconsistência
                    detectada(s).
                  </p>
                  <p>
                    Ao confirmar a importação, <strong>apenas as linhas válidas</strong> serão
                    gravadas no sistema. As linhas com problemas serão automaticamente ignoradas e
                    constarão no relatório de resumo com o motivo e a coluna afetada.
                  </p>
                </div>
              </div>
            )}

            {/* TABELA DE PRÉVIA */}
            <div className="overflow-x-auto max-h-[460px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold text-slate-600 w-16">Linha</th>
                    <th className="py-2.5 px-3 font-semibold text-slate-600 w-28">Status</th>
                    {tipoSelecionado === 'clientes' || tipoSelecionado === 'fornecedores' ? (
                      <>
                        <th className="py-2.5 px-3 font-semibold text-slate-600">
                          Nome / Razão Social
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-slate-600">CPF / CNPJ</th>
                        <th className="py-2.5 px-3 font-semibold text-slate-600">E-mail</th>
                        <th className="py-2.5 px-3 font-semibold text-slate-600">
                          Telefone / Whats
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-slate-600">Cidade/UF</th>
                      </>
                    ) : (
                      <>
                        <th className="py-2.5 px-3 font-semibold text-slate-600">
                          Pessoa / Favorecido
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-slate-600">Descrição</th>
                        <th className="py-2.5 px-3 font-semibold text-slate-600">Valor</th>
                        <th className="py-2.5 px-3 font-semibold text-slate-600">Vencimento</th>
                        <th className="py-2.5 px-3 font-semibold text-slate-600">Categoria</th>
                        {(tipoSelecionado === 'contas_pagas' ||
                          tipoSelecionado === 'contas_recebidas') && (
                          <>
                            <th className="py-2.5 px-3 font-semibold text-slate-600">Data Liq.</th>
                            <th className="py-2.5 px-3 font-semibold text-slate-600">Forma</th>
                          </>
                        )}
                      </>
                    )}
                    <th className="py-2.5 px-3 font-semibold text-slate-600">
                      Validação / Duplicidade
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {linhasFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        Nenhum registro encontrado para este filtro.
                      </td>
                    </tr>
                  ) : (
                    linhasFiltradas.map((linha) => {
                      const isClienteFornec =
                        tipoSelecionado === 'clientes' || tipoSelecionado === 'fornecedores'
                      const cf = linha.dadosMapeados as unknown as ClienteFornecedorMapeado
                      const ct = linha.dadosMapeados as unknown as ContaFinanceiraMapeada

                      return (
                        <tr
                          key={linha.numeroLinha}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            !linha.valida
                              ? 'bg-rose-50/40'
                              : linha.ehDuplicado
                                ? 'bg-amber-50/30'
                                : ''
                          }`}
                        >
                          {/* Número da Linha */}
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-500">
                            #{linha.numeroLinha}
                          </td>

                          {/* Status */}
                          <td className="py-2.5 px-3">
                            {!linha.valida ? (
                              <Badge className="bg-rose-100 text-rose-800 hover:bg-rose-100 text-[10px] font-bold">
                                Inválida
                              </Badge>
                            ) : linha.ehDuplicado ? (
                              <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 text-[10px] font-bold">
                                Duplicado
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 text-[10px] font-bold">
                                Válida
                              </Badge>
                            )}
                          </td>

                          {/* Dados de Clientes / Fornecedores */}
                          {isClienteFornec ? (
                            <>
                              <td className="py-2.5 px-3 font-semibold text-slate-800">
                                {cf.nome || <span className="text-rose-500">(vazio)</span>}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-600">
                                {cf.cpf_cnpj || <span className="text-slate-400">-</span>}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                {cf.email || <span className="text-slate-400">-</span>}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                {cf.telefone || cf.whatsapp || (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                {cf.cidade ? `${cf.cidade}/${cf.estado || ''}` : '-'}
                              </td>
                            </>
                          ) : (
                            <>
                              {/* Dados de Contas Financeiras */}
                              <td className="py-2.5 px-3 font-medium text-slate-800">
                                {ct.nomePessoa || (
                                  <span className="text-slate-400">Não informado</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700">
                                {ct.descricao || <span className="text-rose-500">(vazio)</span>}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                                {formatarMoeda(ct.valor)}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                {ct.dataVencimentoBr || (
                                  <span className="text-rose-500">Data inválida</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <Badge
                                  className={
                                    normalizarClasseCorLegada(SETORES[ct.categoria]?.corBadge) ||
                                    'bg-slate-500 text-white text-[10px]'
                                  }
                                >
                                  {SETORES[ct.categoria]?.nome || ct.categoria}
                                </Badge>
                              </td>
                              {(tipoSelecionado === 'contas_pagas' ||
                                tipoSelecionado === 'contas_recebidas') && (
                                <>
                                  <td className="py-2.5 px-3 text-emerald-700 font-medium">
                                    {ct.dataPagamentoRecebimentoBr || ct.dataVencimentoBr}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-600 font-medium">
                                    {ct.formaPagamentoRecebimento || 'PIX'}
                                  </td>
                                </>
                              )}
                            </>
                          )}

                          {/* Coluna de Validação / Erros / Duplicidade */}
                          <td className="py-2.5 px-3">
                            {linha.problemas.length > 0 ? (
                              <div className="space-y-0.5">
                                {linha.problemas.map((prob, pIdx) => (
                                  <div
                                    key={pIdx}
                                    className="text-[11px] text-rose-700 flex items-start gap-1 font-medium"
                                  >
                                    <XCircle className="h-3 w-3 shrink-0 mt-0.5 text-rose-500" />
                                    <span>
                                      <strong>{prob.coluna}:</strong> {prob.motivo}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : linha.ehDuplicado ? (
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-amber-800 font-semibold">
                                  Já existe ({linha.registroExistenteNome || 'mesmo documento'})
                                </span>
                                <Select
                                  value={linha.acaoDuplicidade || 'atualizar'}
                                  onValueChange={(val) =>
                                    handleAlterarAcaoDuplicidade(
                                      linha.numeroLinha,
                                      val as 'atualizar' | 'pular',
                                    )
                                  }
                                >
                                  <SelectTrigger className="h-6 w-28 text-[10px] bg-white border-amber-300">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="atualizar" className="text-xs">
                                      Atualizar
                                    </SelectItem>
                                    <SelectItem value="pular" className="text-xs">
                                      Pular
                                    </SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                            ) : (
                              <span className="text-[11px] text-emerald-700 flex items-center gap-1 font-semibold">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Pronto para importar
                              </span>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* BARRA DE AÇÃO INFERIOR PARA CONFIRMAR */}
            <div className="p-4 bg-slate-50 border-t border-[#E5E9F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-xs text-slate-600">
                <span>
                  Serão importadas <strong>{resultadoParse.linhasValidas}</strong> linha(s)
                  válida(s).
                </span>
                {resultadoParse.linhasComErro > 0 && (
                  <span className="text-rose-600 font-semibold ml-1">
                    ({resultadoParse.linhasComErro} linha(s) com erro serão descartadas).
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setArquivoAtual(null)
                    setResultadoParse(null)
                    if (inputArquivoRef.current) inputArquivoRef.current.value = ''
                  }}
                  disabled={importando}
                  className="text-xs"
                >
                  Cancelar
                </Button>

                <Button
                  onClick={handleConfirmarImportacao}
                  disabled={importando || resultadoParse.linhasValidas === 0}
                  className="bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs flex items-center gap-2"
                >
                  {importando ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Gravando no Banco ({progresso.atual}/{progresso.total})...
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      Confirmar e Importar {resultadoParse.linhasValidas} Registros
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* MODAL DE RESUMO FINAL DA IMPORTAÇÃO */}
      <Dialog open={modalResumoAberto} onOpenChange={setModalResumoAberto}>
        <DialogContent className="max-w-2xl bg-white border-[#E5E9F0]">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-[#1F3864]">
                  Resumo da Importação de Dados
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Relatório completo do processamento executado no sistema.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {resumoFinal && (
            <div className="space-y-4 py-2">
              {/* CARDS COM MÉTRICAS DO RESUMO */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                  <p className="text-[11px] font-semibold text-emerald-700">Novos Gravados</p>
                  <p className="text-xl font-bold text-emerald-800">
                    {resumoFinal.totalImportadas}
                  </p>
                </div>
                <div className="p-3 bg-sky-400/10 rounded-lg border border-sky-400/30">
                  <p className="text-[11px] font-semibold text-sky-400">Atualizados</p>
                  <p className="text-xl font-bold text-sky-400">{resumoFinal.totalAtualizadas}</p>
                </div>
                <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <p className="text-[11px] font-semibold text-amber-700">Pulados (Duplicados)</p>
                  <p className="text-xl font-bold text-amber-800">
                    {resumoFinal.totalIgnoradasDuplicadas}
                  </p>
                </div>
                <div className="p-3 bg-rose-50 rounded-lg border border-rose-200">
                  <p className="text-[11px] font-semibold text-rose-700">Ignorados (Erro)</p>
                  <p className="text-xl font-bold text-rose-800">
                    {resumoFinal.totalIgnoradasErros}
                  </p>
                </div>
              </div>

              {/* LISTA DETALHADA DOS REGISTROS */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 text-xs font-bold text-slate-700">
                  Detalhamento por Linha
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {resumoFinal.itens.map((it, idx) => (
                    <div key={idx} className="p-2.5 flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-slate-400 font-semibold">
                            #{it.numeroLinha}
                          </span>
                          <span className="font-bold text-slate-800">{it.descricao}</span>
                        </div>
                        {it.detalhe && (
                          <p className="text-[11px] text-slate-500 pl-6">{it.detalhe}</p>
                        )}
                      </div>
                      <Badge
                        className={`text-[10px] shrink-0 font-bold ${
                          it.status === 'importado'
                            ? 'bg-emerald-100 text-emerald-800'
                            : it.status === 'atualizado'
                              ? 'bg-sky-400/20 text-sky-400'
                              : it.status === 'ignorado_duplicado'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {it.status === 'importado'
                          ? 'Importado'
                          : it.status === 'atualizado'
                            ? 'Atualizado'
                            : it.status === 'ignorado_duplicado'
                              ? 'Pulado'
                              : 'Erro'}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              onClick={() => setModalResumoAberto(false)}
              className="bg-sky-500 text-white hover:bg-sky-600 text-xs font-bold"
            >
              Fechar Resumo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
