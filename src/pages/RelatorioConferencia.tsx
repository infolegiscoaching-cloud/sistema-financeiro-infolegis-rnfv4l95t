import { Fragment, useState, useEffect, useMemo, useCallback } from 'react'
import {
  ClipboardCheck,
  Users,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  RefreshCw,
  Loader2,
  FileSpreadsheet,
  FileDown,
  FileText,
  FileSignature,
  FileCheck2,
  ChevronDown,
  ChevronRight,
  ShieldAlert,
  UserX,
  CalendarClock,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { useAuth } from '@/contexts/AuthContext'
import { turmasService } from '@/services/turmas'
import {
  relatorioConferenciaService,
  exportarCsvConferencia,
  rotuloCondicaoCurto,
  ROTULOS_DOCUMENTO,
  type LinhaConferencia,
  type FiltrosConferencia,
  type TipoInconsistenciaConferencia,
} from '@/services/relatorioConferencia'
import { formatarData, type Aluno, type Turma } from '@/types/financeiro'
import { DetalheMatriculaModal } from '@/components/DetalheMatriculaModal'
import { DocumentosMatriculaModal } from '@/components/DocumentosMatriculaModal'
import { cn } from '@/lib/utils'

const ID_TABELA_PDF = 'tabela-relatorio-conferencia'

const CONFIG_INCONSISTENCIA: Record<
  TipoInconsistenciaConferencia,
  { rotuloCurto: string; icone: React.ComponentType<{ className?: string }>; classes: string }
> = {
  menor_sem_responsavel: {
    rotuloCurto: 'Menor/dependente sem responsável',
    icone: UserX,
    classes: 'bg-rose-500/15 text-rose-400 border border-rose-500/30',
  },
  contrato_divergente: {
    rotuloCurto: 'Contratante divergente',
    icone: ShieldAlert,
    classes: 'bg-amber-500/15 text-amber-400 border border-amber-500/30',
  },
  pendente_prazo: {
    rotuloCurto: 'Pendente além do prazo',
    icone: CalendarClock,
    classes: 'bg-orange-500/15 text-orange-400 border border-orange-500/30',
  },
}

function BadgeDocumento({ tipo, gerado }: { tipo: string; gerado: boolean }) {
  const rotulo = ROTULOS_DOCUMENTO[tipo] || tipo
  return (
    <Badge
      variant="outline"
      className={cn(
        'text-[10px] py-0 px-2 font-semibold inline-flex items-center gap-1',
        gerado
          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
          : 'bg-slate-500/10 text-slate-400 border-slate-500/30',
      )}
    >
      {gerado ? <FileCheck2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
      {rotulo}
      {gerado ? ' Gerado' : ' Pendente'}
    </Badge>
  )
}

export default function RelatorioConferencia() {
  const { toast } = useToast()
  const { user } = useAuth()
  const { prazoPendenteConferenciaDias, emitente } = useConfiguracoes()

  const [turmas, setTurmas] = useState<Turma[]>([])
  const [linhas, setLinhas] = useState<LinhaConferencia[]>([])
  const [loading, setLoading] = useState(true)
  const [atualizando, setAtualizando] = useState(false)
  const [somenteInconsistencias, setSomenteInconsistencias] = useState(false)

  // Filtros
  const [busca, setBusca] = useState('')
  const [filtroTurmaId, setFiltroTurmaId] = useState<string>('todas')
  const [filtroSituacao, setFiltroSituacao] = useState<string>('todas')
  const [filtroCondicao, setFiltroCondicao] = useState<string>('todas')

  // Modais
  const [alunoDetalhes, setAlunoDetalhes] = useState<LinhaConferencia | null>(null)
  const [modalDetalhesAberto, setModalDetalhesAberto] = useState(false)
  const [alunoDocumentos, setAlunoDocumentos] = useState<LinhaConferencia | null>(null)
  const [modalDocumentosAberto, setModalDocumentosAberto] = useState(false)
  const [linhaExpandida, setLinhaExpandida] = useState<string | null>(null)

  const carregarDados = useCallback(async () => {
    setAtualizando(true)
    try {
      const listaTurmas = await turmasService.listar({ sort: '-created' })
      setTurmas(listaTurmas)

      const filtros: FiltrosConferencia = {
        turmaId: filtroTurmaId !== 'todas' ? filtroTurmaId : '',
        situacao: filtroSituacao as FiltrosConferencia['situacao'],
        condicao: filtroCondicao as FiltrosConferencia['condicao'],
        prazoPendenteDias: prazoPendenteConferenciaDias,
      }
      const linhasGeradas = await relatorioConferenciaService.gerar(filtros)
      setLinhas(linhasGeradas)
    } catch (err) {
      console.error('Erro ao gerar o Relatório de Conferência:', err)
      toast({
        title: 'Erro ao gerar o relatório',
        description: 'Não foi possível carregar as matrículas para conferência.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
      setAtualizando(false)
    }
  }, [toast, filtroTurmaId, filtroSituacao, filtroCondicao, prazoPendenteConferenciaDias])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Linhas filtradas pela busca livre (nome do aluno, contratante ou turma)
  const linhasFiltradas = useMemo(() => {
    let resultado = linhas
    if (busca.trim()) {
      const termo = busca.toLowerCase()
      resultado = resultado.filter(
        (l) =>
          (l.aluno.nome || '').toLowerCase().includes(termo) ||
          l.nomeContratante.toLowerCase().includes(termo) ||
          l.turmaNome.toLowerCase().includes(termo),
      )
    }
    if (somenteInconsistencias) {
      resultado = resultado.filter((l) => l.inconsistencias.length > 0)
    }
    return resultado
  }, [linhas, busca, somenteInconsistencias])

  const resumo = useMemo(() => {
    const totalInconsistencias = linhasFiltradas.reduce(
      (acc, l) => acc + l.inconsistencias.length,
      0,
    )
    const totalSemDocumentos = linhasFiltradas.filter(
      (l) => l.documentosGerados.length === 0,
    ).length
    const totalComPendencia = linhasFiltradas.filter((l) => l.documentosPendentes.length > 0).length
    return {
      totalMatriculas: linhasFiltradas.length,
      totalInconsistencias,
      totalSemDocumentos,
      totalComPendencia,
    }
  }, [linhasFiltradas])

  const handleExportarCsv = () => {
    if (linhasFiltradas.length === 0) {
      toast({
        title: 'Nada para exportar',
        description: 'Não há linhas no relatório com os filtros atuais.',
        variant: 'destructive',
      })
      return
    }
    try {
      exportarCsvConferencia(linhasFiltradas, 'Relatorio_Conferencia_Cadastral')
      toast({
        title: 'CSV exportado com sucesso',
        description: 'O download do arquivo foi iniciado.',
      })
    } catch (err) {
      console.error('Erro ao exportar CSV:', err)
      toast({
        title: 'Erro ao exportar CSV',
        description: 'Não foi possível gerar o arquivo CSV.',
        variant: 'destructive',
      })
    }
  }

  const handleExportarPdf = async () => {
    if (linhasFiltradas.length === 0) {
      toast({
        title: 'Nada para exportar',
        description: 'Não há linhas no relatório com os filtros atuais.',
        variant: 'destructive',
      })
      return
    }
    setExportandoPdf(true)
    try {
      const { exportarRelatorioTabularPdf } = await import('@/lib/pdfRelatoriosTabulares')
      await exportarRelatorioTabularPdf({
        tituloRelatorio: 'Relatório de Conferência Cadastral e Contratual',
        subtitulo: `Matrículas conferidas &bull; Total: ${resumo.totalMatriculas} &bull; Inconsistências: ${resumo.totalInconsistencias}`,
        emitente,
        tabelaElementId: ID_TABELA_PDF,
        nomeArquivoBase: 'Relatorio_Conferencia_Cadastral',
        orientacao: 'landscape',
      })
      toast({
        title: 'PDF exportado com sucesso',
        description: 'O download do relatório foi concluído.',
      })
    } catch (err) {
      console.error('Erro ao exportar PDF do relatório:', err)
      toast({
        title: 'Erro ao gerar PDF',
        description: 'Não foi possível gerar o arquivo PDF. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setExportandoPdf(false)
    }
  }

  const handleGerar = async () => {
    setGerando(true)
    try {
      await carregarDados()
      await relatorioConferenciaService.registrarExecucao({
        filtros: {
          turmaId: filtroTurmaId !== 'todas' ? filtroTurmaId : '',
          situacao: filtroSituacao as FiltrosConferencia['situacao'],
          condicao: filtroCondicao as FiltrosConferencia['condicao'],
          prazoPendenteDias: prazoPendenteConferenciaDias,
        },
        linhas: linhasFiltradas,
        usuarioNome: user?.name || user?.email || 'Usuário',
        usuarioEmail: user?.email || '',
      })
      toast({
        title: 'Relatório gerado',
        description: 'Execução registrada no histórico de conferências.',
      })
    } catch (err) {
      console.error('Erro ao registrar execução do relatório:', err)
      toast({
        title: 'Erro ao registrar execução',
        description: 'O relatório foi gerado, mas o registro de execução falhou.',
        variant: 'destructive',
      })
    } finally {
      setGerando(false)
    }
  }

  const abrirDetalhes = (linha: LinhaConferencia) => {
    setAlunoDetalhes(linha)
    setModalDetalhesAberto(true)
  }

  const alunoDocumentosDaLinha = (aluno: Aluno): LinhaConferencia | null => {
    if (alunoDetalhes && alunoDetalhes.aluno.id === aluno.id) return alunoDetalhes
    return linhas.find((l) => l.aluno.id === aluno.id) ?? null
  }

  const [exportandoPdf, setExportandoPdf] = useState(false)
  const [gerando, setGerando] = useState(false)

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#D4AF37] animate-spin mb-3" />
        <p className="text-sm text-slate-400 font-medium">
          Carregando conferência cadastral e contratual...
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#151821] p-5 rounded-xl border border-[#222736]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 flex items-center justify-center">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-100">
              Relatório de Conferência Cadastral e Contratual
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Conferência das matrículas: documentos gerados e pendentes, contratante correto e
            inconsistências cadastrais
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={carregarDados}
            disabled={atualizando}
            className="text-xs h-10 border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#151821] hover:text-slate-100"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5 mr-1.5', atualizando && 'animate-spin text-[#D4AF37]')}
            />
            Atualizar
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportarCsv}
            className="text-xs h-10 border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#151821] hover:text-slate-100"
          >
            <FileSpreadsheet className="h-4 w-4 mr-1.5 text-emerald-400" />
            Exportar CSV
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportarPdf}
            disabled={exportandoPdf}
            className="text-xs h-10 border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#151821] hover:text-slate-100"
          >
            {exportandoPdf ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin text-[#D4AF37]" />
            ) : (
              <FileDown className="h-4 w-4 mr-1.5 text-rose-400" />
            )}
            Exportar PDF
          </Button>

          <Button
            size="sm"
            onClick={handleGerar}
            disabled={gerando}
            className="bg-[#D4AF37] hover:bg-[#b8952b] text-slate-950 font-bold text-xs sm:text-sm h-10 px-4 shadow-sm"
          >
            {gerando ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <ClipboardCheck className="h-4 w-4 mr-2" />
            )}
            Gerar Relatório
          </Button>
        </div>
      </div>

      {/* Cards de resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#222736] bg-[#151821] shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Matrículas Conferidas
              </span>
              <p className="text-2xl font-black text-slate-100 mt-1 tabular-nums font-mono">
                {resumo.totalMatriculas}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">No escopo dos filtros atuais</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#222736] bg-[#151821] shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-rose-400 uppercase tracking-wider">
                Inconsistências
              </span>
              <p className="text-2xl font-black text-rose-400 mt-1 tabular-nums font-mono">
                {resumo.totalInconsistencias}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Somatória de todos os tipos</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#222736] bg-[#151821] shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                Sem Documentos
              </span>
              <p className="text-2xl font-black text-amber-400 mt-1 tabular-nums font-mono">
                {resumo.totalSemDocumentos}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Nenhum documento gerado ainda</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center">
              <FileSignature className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#222736] bg-[#151821] shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-orange-400 uppercase tracking-wider">
                Com Pendências
              </span>
              <p className="text-2xl font-black text-orange-400 mt-1 tabular-nums font-mono">
                {resumo.totalComPendencia}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Prazo configurado: {prazoPendenteConferenciaDias} dias
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-orange-500/10 text-orange-400 border border-orange-500/20 flex items-center justify-center">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filtros */}
      <Card className="border-[#222736] bg-[#151821] shadow-sm">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <Input
                placeholder="Buscar por aluno, contratante ou turma..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-200 placeholder:text-slate-500 h-9"
              />
            </div>

            <div>
              <Select value={filtroTurmaId} onValueChange={setFiltroTurmaId}>
                <SelectTrigger className="w-full h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-200">
                  <SelectValue placeholder="Filtrar por Turma" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                  <SelectItem value="todas" className="text-xs">
                    Todas as Turmas ({turmas.length})
                  </SelectItem>
                  {turmas.map((t) => (
                    <SelectItem key={t.id} value={t.id} className="text-xs">
                      {t.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Select value={filtroSituacao} onValueChange={setFiltroSituacao}>
                <SelectTrigger className="w-full h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-200">
                  <SelectValue placeholder="Situação da matrícula" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                  <SelectItem value="todas" className="text-xs">
                    Todas as Situações
                  </SelectItem>
                  <SelectItem value="matriculado" className="text-xs text-sky-400">
                    Matriculados
                  </SelectItem>
                  <SelectItem value="pendente" className="text-xs text-amber-400">
                    Pendentes de confirmação
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#222736] mt-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                Condição
              </span>
              <Select value={filtroCondicao} onValueChange={setFiltroCondicao}>
                <SelectTrigger className="w-[260px] h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-200">
                  <SelectValue placeholder="Condição da matrícula" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                  <SelectItem value="todas" className="text-xs">
                    Todas as condições
                  </SelectItem>
                  <SelectItem value="maior_independente" className="text-xs text-emerald-400">
                    Aluno maior e independente
                  </SelectItem>
                  <SelectItem value="menor_dependente" className="text-xs text-amber-400">
                    Menor/dependente com responsável financeiro
                  </SelectItem>
                </SelectContent>
              </Select>

              <button
                type="button"
                onClick={() => setSomenteInconsistencias((v) => !v)}
                className={cn(
                  'h-8 px-3 rounded-md border text-xs font-semibold transition-colors',
                  somenteInconsistencias
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                    : 'bg-[#0B0C11] text-slate-400 border-[#222736] hover:text-slate-200',
                )}
              >
                {somenteInconsistencias ? '✓ ' : ''}Somente inconsistências
              </button>
            </div>
            <span className="text-slate-400">
              Listando <strong className="text-slate-200">{linhasFiltradas.length}</strong>{' '}
              matrícula(s)
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Tabela principal */}
      <Card className="border-[#222736] shadow-sm bg-[#151821] overflow-hidden">
        <div className="overflow-x-auto">
          <table id={ID_TABELA_PDF} className="w-full text-xs">
            <thead className="bg-[#11131B] border-b border-[#222736] text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-2.5 px-3 text-left min-w-[150px]">Aluno</th>
                <th className="py-2.5 px-3 text-left min-w-[150px]">Contratante</th>
                <th className="py-2.5 px-3 text-left w-28">Turma</th>
                <th className="py-2.5 px-3 text-center w-36">Documentos</th>
                <th className="py-2.5 px-3 text-center w-32">Último Documento</th>
                <th className="py-2.5 px-3 text-left min-w-[220px]">Inconsistências</th>
                <th className="py-2.5 px-3 text-center w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222736]">
              {linhasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    Nenhuma matrícula localizada com os filtros selecionados.
                  </td>
                </tr>
              ) : (
                linhasFiltradas.map((linha) => {
                  const temInconsistencia = linha.inconsistencias.length > 0
                  const expandida = linhaExpandida === linha.aluno.id
                  return (
                    <Fragment key={linha.aluno.id}>
                      <tr
                        onClick={() => abrirDetalhes(linha)}
                        className={cn(
                          'cursor-pointer hover:bg-[#1a1f2b] transition-colors',
                          temInconsistencia && 'border-l-4 border-l-rose-500 bg-rose-500/5',
                        )}
                      >
                        <td className="py-2.5 px-3 font-semibold text-slate-200 break-words">
                          <div className="leading-snug">{linha.aluno.nome}</div>
                          <span className="text-[11px] font-normal text-slate-400 block">
                            {rotuloCondicaoCurto(linha.condicao)}
                            {linha.aluno.status === 'pendente' && (
                              <Badge className="ml-1.5 bg-amber-500/10 text-amber-400 border border-amber-500/30 text-[9px] py-0">
                                Pendente
                              </Badge>
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-300 break-words">
                          <div className="leading-snug">{linha.nomeContratante}</div>
                          {linha.cpfContratante && (
                            <span className="text-[11px] font-mono text-slate-500 block">
                              {linha.cpfContratante}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-400 break-words">
                          {linha.turmaNome}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {(['ficha_cadastral', 'contrato', 'termo_boletos'] as const).map(
                              (tipo) => {
                                if (
                                  tipo === 'termo_boletos' &&
                                  linha.aluno.meio_pagamento !== 'boleto'
                                ) {
                                  return null
                                }
                                const gerado = linha.documentosGerados.includes(tipo)
                                return <BadgeDocumento key={tipo} tipo={tipo} gerado={gerado} />
                              },
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap text-slate-300">
                          {linha.dataUltimoDocumento
                            ? formatarData(linha.dataUltimoDocumento)
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          {linha.inconsistencias.length === 0 ? (
                            <Badge className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px]">
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              Sem inconsistências
                            </Badge>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {linha.inconsistencias.map((inc, idx) => {
                                const cfg = CONFIG_INCONSISTENCIA[inc.tipo]
                                const Icone = cfg.icone
                                return (
                                  <Badge
                                    key={`${linha.aluno.id}-${inc.tipo}-${idx}`}
                                    className={cn('text-[10px] py-0 px-2 gap-1', cfg.classes)}
                                  >
                                    <Icone className="h-3 w-3" />
                                    {cfg.rotuloCurto}
                                  </Badge>
                                )
                              })}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setLinhaExpandida(expandida ? null : linha.aluno.id)
                            }}
                            className="text-slate-400 hover:text-[#D4AF37]"
                            aria-label="Detalhes da linha"
                          >
                            {expandida ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                        </td>
                      </tr>
                      {expandida && linha.inconsistencias.length > 0 && (
                        <tr className="bg-[#0B0C11]">
                          <td colSpan={7} className="py-3 px-6">
                            <div className="space-y-1.5">
                              {linha.inconsistencias.map((inc, idx) => {
                                const cfg = CONFIG_INCONSISTENCIA[inc.tipo]
                                const Icone = cfg.icone
                                return (
                                  <div key={idx} className="flex items-start gap-2 text-[11px]">
                                    <Icone className="h-3.5 w-3.5 mt-0.5 text-[#D4AF37] shrink-0" />
                                    <div>
                                      <span className="font-semibold text-slate-200">
                                        {inc.rotulo}:
                                      </span>{' '}
                                      <span className="text-slate-400">{inc.detalhe}</span>
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal de documentos da matrícula */}
      <DocumentosMatriculaModal
        aberto={modalDocumentosAberto}
        onOpenChange={setModalDocumentosAberto}
        aluno={alunoDocumentos?.aluno ?? null}
      />

      {/* Modal de detalhe da matrícula */}
      <DetalheMatriculaModal
        aluno={alunoDetalhes?.aluno ?? null}
        aberto={modalDetalhesAberto}
        onOpenChange={(aberto) => {
          setModalDetalhesAberto(aberto)
          if (!aberto) setAlunoDetalhes(null)
        }}
        onMatriculaAtualizada={async () => {
          await carregarDados()
        }}
        onAbrirDocumentos={(aluno) => {
          setAlunoDocumentos(alunoDocumentosDaLinha(aluno))
          setModalDocumentosAberto(true)
        }}
      />
    </div>
  )
}
