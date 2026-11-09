import { useState, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  FileText,
  FileCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  Users,
  Shield,
  UserCheck,
  Download,
  Receipt,
} from 'lucide-react'
import type { Aluno, Turma, TipoDocumentoOficial } from '@/types/financeiro'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { useAuth } from '@/contexts/AuthContext'
import {
  documentosLoteService,
  obterStatusDocumentosAluno,
  type ProgressoGeracaoLote,
  type ResultadoLote,
} from '@/services/documentosLote'
import { condicaoAtualMatricula } from '@/services/alunos'

interface GerarDocumentosLoteModalProps {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  turma?: Turma | null
  alunos: Aluno[]
  alunosPreSelecionados?: string[]
  onConcluido?: () => Promise<void> | void
}

export function GerarDocumentosLoteModal({
  aberto,
  onOpenChange,
  turma,
  alunos,
  alunosPreSelecionados,
  onConcluido,
}: GerarDocumentosLoteModalProps) {
  const { emitente, nomenclaturasBoletos, nomenclaturasMultiBoletos } = useConfiguracoes()
  const { user } = useAuth()

  // Tipos de documentos selecionados para gerar
  const [gerarFicha, setGerarFicha] = useState(true)
  const [gerarContrato, setGerarContrato] = useState(true)
  const [gerarTermo, setGerarTermo] = useState(true)

  // Alunos selecionados
  const [selecionadosIds, setSelecionadosIds] = useState<string[]>([])

  // Filtro interno no modal
  const [apenasPendentes, setApenasPendentes] = useState(false)

  // Estado do fluxo: 'config' | 'resumo' | 'executando' | 'resultado'
  const [etapa, setEtapa] = useState<'config' | 'resumo' | 'executando' | 'resultado'>('config')

  // Progresso em tempo real
  const [progresso, setProgresso] = useState<ProgressoGeracaoLote | null>(null)

  // Resultado final
  const [resultado, setResultado] = useState<ResultadoLote | null>(null)

  // Inicializa a seleção quando abre o modal
  const alunosDaTurma = useMemo(() => {
    if (turma) {
      return alunos.filter((a) => a.turma === turma.id)
    }
    return alunos
  }, [alunos, turma])

  // Alunos filtrados por pendência
  const alunosExibidos = useMemo(() => {
    if (!apenasPendentes) return alunosDaTurma
    return alunosDaTurma.filter((a) => {
      const st = obterStatusDocumentosAluno(a)
      return st.temPendente
    })
  }, [alunosDaTurma, apenasPendentes])

  // Inicializa seleção quando o modal abre ou lista muda
  useMemo(() => {
    if (!aberto) {
      setEtapa('config')
      setProgresso(null)
      setResultado(null)
      return
    }
    if (alunosPreSelecionados && alunosPreSelecionados.length > 0) {
      setSelecionadosIds(alunosPreSelecionados)
    } else {
      // Por padrão seleciona todos os alunos exibidos
      setSelecionadosIds(alunosExibidos.map((a) => a.id))
    }
  }, [aberto, alunosPreSelecionados, alunosExibidos])

  // Alunos efetivamente selecionados para o lote
  const alunosSelecionados = useMemo(() => {
    return alunosDaTurma.filter((a) => selecionadosIds.includes(a.id))
  }, [alunosDaTurma, selecionadosIds])

  // Tipos de documentos marcados
  const tiposSelecionados = useMemo<TipoDocumentoOficial[]>(() => {
    const tipos: TipoDocumentoOficial[] = []
    if (gerarFicha) tipos.push('ficha_cadastral')
    if (gerarContrato) tipos.push('contrato')
    if (gerarTermo) tipos.push('termo_boletos')
    return tipos
  }, [gerarFicha, gerarContrato, gerarTermo])

  // Estatísticas de cálculo prévio
  const estatisticasResumo = useMemo(() => {
    let totalDocsEstimados = 0
    let totalComResponsavel = 0
    let totalProprioAluno = 0
    let totalBoletos = 0

    alunosSelecionados.forEach((a) => {
      const cond = condicaoAtualMatricula(a)
      if (cond === 'menor_dependente') {
        totalComResponsavel++
      } else {
        totalProprioAluno++
      }

      if (a.meio_pagamento === 'boleto') {
        totalBoletos++
      }

      if (gerarFicha) totalDocsEstimados++
      if (gerarContrato) totalDocsEstimados++
      if (gerarTermo && a.meio_pagamento === 'boleto') totalDocsEstimados++
    })

    return {
      totalDocsEstimados,
      totalComResponsavel,
      totalProprioAluno,
      totalBoletos,
    }
  }, [alunosSelecionados, gerarFicha, gerarContrato, gerarTermo])

  const toggleSelecionarTodos = () => {
    if (selecionadosIds.length === alunosExibidos.length) {
      setSelecionadosIds([])
    } else {
      setSelecionadosIds(alunosExibidos.map((a) => a.id))
    }
  }

  const toggleAluno = (id: string) => {
    setSelecionadosIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  // Disparo da execução
  const handleExecutarLote = async () => {
    if (alunosSelecionados.length === 0 || tiposSelecionados.length === 0) return

    setEtapa('executando')
    setProgresso({
      atual: 0,
      total: estatisticasResumo.totalDocsEstimados,
      alunoAtualNome: alunosSelecionados[0]?.nome || '',
      documentoAtual: 'Iniciando processamento...',
      percentual: 0,
    })

    try {
      const configBoletos = nomenclaturasMultiBoletos || nomenclaturasBoletos
      const res = await documentosLoteService.gerarEmLote({
        alunos: alunosSelecionados,
        tiposDocumentos: tiposSelecionados,
        turmaId: turma?.id,
        turmaNome: turma?.nome,
        emitente,
        nomenclaturasConfig: configBoletos,
        usuarioNome: user?.name || user?.email || 'Administrador',
        onProgresso: (p) => setProgresso(p),
      })

      setResultado(res)
      setEtapa('resultado')

      if (onConcluido) {
        await onConcluido()
      }
    } catch (err) {
      console.error('Erro na execução do lote de documentos:', err)
      setEtapa('resultado')
    }
  }

  const fecharModal = () => {
    if (etapa === 'executando') return
    onOpenChange(false)
  }

  return (
    <Dialog open={aberto} onOpenChange={fecharModal}>
      <DialogContent className="max-w-4xl w-[95vw] h-[90vh] max-h-[90vh] p-0 flex flex-col bg-[#151821] border-[#222736] text-slate-100 overflow-hidden shadow-2xl">
        {/* Cabeçalho */}
        <DialogHeader className="p-4 sm:p-5 bg-[#0B0C11]/80 border-b border-[#222736] shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
                <FileCheck className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base sm:text-lg font-bold text-slate-100 flex items-center gap-2">
                  Geração de Documentos Oficiais em Lote
                  {turma && (
                    <Badge className="bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 text-[10px] font-semibold">
                      {turma.nome}
                    </Badge>
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-400 mt-0.5">
                  Ficha cadastral, contrato e termo de boletos com enquadramento automático de
                  contratante e beneficiário.
                </DialogDescription>
              </div>
            </div>

            {/* Indicador de etapas */}
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 font-medium">
              <span
                className={`px-2 py-0.5 rounded ${
                  etapa === 'config'
                    ? 'bg-[#D4AF37]/20 text-[#D4AF37] font-semibold'
                    : 'text-slate-500'
                }`}
              >
                1. Seleção
              </span>
              <span>&rarr;</span>
              <span
                className={`px-2 py-0.5 rounded ${
                  etapa === 'resumo' || etapa === 'executando'
                    ? 'bg-[#D4AF37]/20 text-[#D4AF37] font-semibold'
                    : 'text-slate-500'
                }`}
              >
                2. Resumo
              </span>
              <span>&rarr;</span>
              <span
                className={`px-2 py-0.5 rounded ${
                  etapa === 'resultado'
                    ? 'bg-emerald-500/20 text-emerald-400 font-semibold'
                    : 'text-slate-500'
                }`}
              >
                3. Conclusão
              </span>
            </div>
          </div>
        </DialogHeader>

        {/* ======================= ETAPA 1: SELEÇÃO E CONFIGURAÇÃO ======================= */}
        {etapa === 'config' && (
          <div className="flex-1 flex flex-col p-4 sm:p-5 overflow-hidden gap-4">
            {/* Bloco de Escolha dos Documentos */}
            <div className="p-3.5 rounded-xl bg-[#0B0C11] border border-[#222736] space-y-2.5">
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                Documentos a Gerar para os Alunos Selecionados:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex items-center gap-2.5 p-2 rounded-lg bg-[#151821] border border-[#222736] cursor-pointer hover:border-[#D4AF37]/40 transition-colors">
                  <Checkbox
                    checked={gerarFicha}
                    onCheckedChange={(c) => setGerarFicha(Boolean(c))}
                    className="data-[state=checked]:bg-[#D4AF37] data-[state=checked]:border-[#D4AF37] data-[state=checked]:text-black"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-slate-200">Ficha Cadastral</p>
                    <p className="text-[10px] text-slate-400">Dados cadastrais completos</p>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-2 rounded-lg bg-[#151821] border border-[#222736] cursor-pointer hover:border-[#D4AF37]/40 transition-colors">
                  <Checkbox
                    checked={gerarContrato}
                    onCheckedChange={(c) => setGerarContrato(Boolean(c))}
                    className="data-[state=checked]:bg-[#D4AF37] data-[state=checked]:border-[#D4AF37] data-[state=checked]:text-black"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-slate-200">Contrato de Prestação</p>
                    <p className="text-[10px] text-slate-400">Cláusulas e regras de ensino</p>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-2 rounded-lg bg-[#151821] border border-[#222736] cursor-pointer hover:border-[#D4AF37]/40 transition-colors">
                  <Checkbox
                    checked={gerarTermo}
                    onCheckedChange={(c) => setGerarTermo(Boolean(c))}
                    className="data-[state=checked]:bg-[#D4AF37] data-[state=checked]:border-[#D4AF37] data-[state=checked]:text-black"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-slate-200">Termo de Boletos</p>
                    <p className="text-[10px] text-slate-400">Planilha de parcelas (se boleto)</p>
                  </div>
                </label>
              </div>
            </div>

            {/* Barra de Filtro e Controles da Tabela */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={toggleSelecionarTodos}
                  className="text-xs h-8 border-[#222736] bg-[#0B0C11] text-slate-300 hover:text-white hover:bg-[#1a1f2e]"
                >
                  {selecionadosIds.length === alunosExibidos.length
                    ? 'Desmarcar Todos'
                    : `Marcar Todos (${alunosExibidos.length})`}
                </Button>

                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <Checkbox
                    checked={apenasPendentes}
                    onCheckedChange={(c) => setApenasPendentes(Boolean(c))}
                    className="data-[state=checked]:bg-amber-500 data-[state=checked]:border-amber-500"
                  />
                  <span>Mostrar somente quem tem documento pendente</span>
                </label>
              </div>

              <div className="text-xs text-slate-400">
                <strong className="text-[#D4AF37] font-bold">{selecionadosIds.length}</strong> de{' '}
                <strong className="text-slate-200">{alunosExibidos.length}</strong> alunos
                selecionados
              </div>
            </div>

            {/* Tabela de Alunos com Status Individual de Documentos */}
            <div className="flex-1 border border-[#222736] rounded-xl overflow-hidden bg-[#0B0C11] flex flex-col">
              <ScrollArea className="flex-1">
                <table className="w-full text-xs">
                  <thead className="bg-[#151821] text-slate-400 font-semibold sticky top-0 z-10 border-b border-[#222736]">
                    <tr>
                      <th className="py-2 px-3 text-center w-10">#</th>
                      <th className="py-2.5 px-3 text-left">Aluno / Beneficiário</th>
                      <th className="py-2.5 px-3 text-left">Contratante Financeiro</th>
                      <th className="py-2.5 px-3 text-center">Status dos Documentos</th>
                      <th className="py-2.5 px-3 text-right">Última Geração</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e2330]">
                    {alunosExibidos.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-500">
                          {apenasPendentes
                            ? 'Nenhum aluno com documentos pendentes nesta turma.'
                            : 'Nenhum aluno encontrado para os critérios selecionados.'}
                        </td>
                      </tr>
                    ) : (
                      alunosExibidos.map((aluno) => {
                        const statusDocs = obterStatusDocumentosAluno(aluno)
                        const cond = condicaoAtualMatricula(aluno)
                        const isMenor = cond === 'menor_dependente'
                        const isSelecionado = selecionadosIds.includes(aluno.id)

                        return (
                          <tr
                            key={aluno.id}
                            onClick={() => toggleAluno(aluno.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelecionado
                                ? 'bg-[#D4AF37]/5 hover:bg-[#D4AF37]/10'
                                : 'hover:bg-[#151821]'
                            }`}
                          >
                            <td
                              className="py-2 px-3 text-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Checkbox
                                checked={isSelecionado}
                                onCheckedChange={() => toggleAluno(aluno.id)}
                                className="data-[state=checked]:bg-[#D4AF37] data-[state=checked]:border-[#D4AF37] data-[state=checked]:text-black"
                              />
                            </td>

                            <td className="py-2 px-3 font-semibold text-slate-100">
                              <div className="flex items-center gap-1.5">
                                <span>{aluno.nome}</span>
                                {isMenor && (
                                  <Badge className="bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[9px] py-0 px-1 font-medium">
                                    Menor/Dep.
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-400 font-normal">
                                CPF: {aluno.cpf || '—'} &bull; Pagamento:{' '}
                                {aluno.meio_pagamento === 'boleto'
                                  ? 'Boleto'
                                  : aluno.meio_pagamento || '—'}
                              </p>
                            </td>

                            <td className="py-2 px-3 text-slate-300">
                              {isMenor ? (
                                <div>
                                  <div className="flex items-center gap-1 text-amber-300 font-medium">
                                    <Shield className="h-3 w-3" />
                                    <span>
                                      {aluno.nome_responsavel || 'Responsável não informado'}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-slate-400">
                                    CPF Resp.: {aluno.cpf_responsavel || '—'}
                                  </p>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1 text-emerald-400">
                                  <UserCheck className="h-3 w-3" />
                                  <span>O próprio Aluno</span>
                                </div>
                              )}
                            </td>

                            <td className="py-2 px-3 text-center">
                              <div className="flex items-center justify-center gap-1 flex-wrap">
                                {/* Ficha */}
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                    statusDocs.gerados.includes('ficha_cadastral')
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                      : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                  }`}
                                  title={
                                    statusDocs.gerados.includes('ficha_cadastral')
                                      ? 'Ficha cadastral já gerada'
                                      : 'Ficha cadastral pendente'
                                  }
                                >
                                  Ficha
                                </span>

                                {/* Contrato */}
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                    statusDocs.gerados.includes('contrato')
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                      : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                  }`}
                                  title={
                                    statusDocs.gerados.includes('contrato')
                                      ? 'Contrato de prestação já gerado'
                                      : 'Contrato de prestação pendente'
                                  }
                                >
                                  Contrato
                                </span>

                                {/* Termo */}
                                {aluno.meio_pagamento === 'boleto' ? (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                      statusDocs.gerados.includes('termo_boletos')
                                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                        : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                    }`}
                                    title={
                                      statusDocs.gerados.includes('termo_boletos')
                                        ? 'Termo de boletos já gerado'
                                        : 'Termo de boletos pendente'
                                    }
                                  >
                                    Termo
                                  </span>
                                ) : (
                                  <span
                                    className="px-1.5 py-0.5 rounded text-[10px] text-slate-500 border border-slate-700/50"
                                    title="Não aplicável (pagamento não é por boleto)"
                                  >
                                    Termo (N/A)
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-2 px-3 text-right text-slate-400 whitespace-nowrap font-mono text-[11px]">
                              {statusDocs.dataUltimaGeracao
                                ? new Date(statusDocs.dataUltimaGeracao).toLocaleDateString(
                                    'pt-BR',
                                    {
                                      day: '2-digit',
                                      month: '2-digit',
                                      year: 'numeric',
                                    },
                                  )
                                : 'Nunca gerado'}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </ScrollArea>
            </div>
          </div>
        )}

        {/* ======================= ETAPA 2: RESUMO ANTES DE CONFIRMAR ======================= */}
        {etapa === 'resumo' && (
          <div className="flex-1 flex flex-col p-4 sm:p-6 overflow-y-auto gap-5">
            <div className="p-4 rounded-xl bg-[#0B0C11] border border-[#222736]">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2 mb-1">
                <AlertTriangle className="h-4 w-4 text-[#D4AF37]" />
                Confirmação de Geração em Lote
              </h3>
              <p className="text-xs text-slate-400">
                Revise os números do lote antes de iniciar. Os arquivos PDF serão renderizados e
                baixados sequencialmente, e o status de cada matrícula será atualizado no banco.
              </p>
            </div>

            {/* Painéis com Resumo */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl bg-[#0B0C11] border border-[#222736]">
                <span className="text-[11px] font-semibold text-slate-400 uppercase">
                  Alunos Selecionados
                </span>
                <p className="text-2xl font-bold text-[#D4AF37] mt-1">
                  {alunosSelecionados.length}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  de {alunosDaTurma.length} matriculados na turma
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#0B0C11] border border-[#222736]">
                <span className="text-[11px] font-semibold text-slate-400 uppercase">
                  Total de Documentos
                </span>
                <p className="text-2xl font-bold text-sky-400 mt-1">
                  {estatisticasResumo.totalDocsEstimados}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">PDFs oficiais gerados</p>
              </div>

              <div className="p-4 rounded-xl bg-[#0B0C11] border border-[#222736]">
                <span className="text-[11px] font-semibold text-slate-400 uppercase">
                  Enquadramento Legal
                </span>
                <div className="text-xs space-y-1 mt-1">
                  <div className="flex justify-between text-slate-300">
                    <span>O próprio Aluno:</span>
                    <strong className="text-emerald-400">
                      {estatisticasResumo.totalProprioAluno}
                    </strong>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Responsável Legal:</span>
                    <strong className="text-amber-400">
                      {estatisticasResumo.totalComResponsavel}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Lista dos Alunos Incluídos */}
            <div className="flex-1 border border-[#222736] rounded-xl p-3 bg-[#0B0C11] space-y-2">
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                Lista de Alunos a Processar ({alunosSelecionados.length}):
              </span>
              <ScrollArea className="h-44 pr-2">
                <div className="divide-y divide-[#1e2330]">
                  {alunosSelecionados.map((a, idx) => {
                    const isMenor = condicaoAtualMatricula(a) === 'menor_dependente'
                    return (
                      <div key={a.id} className="py-1.5 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-500 font-mono text-[10px] w-5">
                            {idx + 1}.
                          </span>
                          <span className="font-semibold text-slate-200">{a.nome}</span>
                        </div>
                        <div className="text-right text-[11px]">
                          {isMenor ? (
                            <span className="text-amber-300 font-medium">
                              Contratante: {a.nome_responsavel || 'Responsável'} (Aluno
                              Beneficiário)
                            </span>
                          ) : (
                            <span className="text-emerald-400">
                              Contratante: Próprio Aluno (Maior/Indep.)
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </ScrollArea>
            </div>
          </div>
        )}

        {/* ======================= ETAPA 3: PROCESSANDO LOTE ======================= */}
        {etapa === 'executando' && progresso && (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-6">
            <div className="h-16 w-16 rounded-full bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center animate-pulse">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>

            <div className="space-y-2 max-w-md">
              <h3 className="text-lg font-bold text-slate-100">
                Gerando Documentos da Turma em Lote...
              </h3>
              <p className="text-xs text-slate-400">
                Renderizando PDF de alta qualidade e registrando status no banco de dados. Por
                favor, aguarde sem fechar a janela.
              </p>
            </div>

            <div className="w-full max-w-md space-y-2 bg-[#0B0C11] p-4 rounded-xl border border-[#222736]">
              <div className="flex justify-between text-xs text-slate-300 font-semibold">
                <span>{progresso.documentoAtual}</span>
                <span className="text-[#D4AF37]">{progresso.percentual}%</span>
              </div>
              <Progress value={progresso.percentual} className="h-2 bg-[#151821]" />
              <div className="flex justify-between text-[11px] text-slate-400 pt-1">
                <span>
                  Aluno: <strong className="text-slate-200">{progresso.alunoAtualNome}</strong>
                </span>
                <span>
                  {progresso.atual} de {progresso.total} docs
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ======================= ETAPA 4: RESULTADO FINAL ======================= */}
        {etapa === 'resultado' && resultado && (
          <div className="flex-1 flex flex-col p-4 sm:p-6 overflow-hidden gap-4">
            {/* Banner de Status */}
            <div
              className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
                resultado.totalErros === 0
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              }`}
            >
              <div className="flex items-center gap-3">
                {resultado.totalErros === 0 ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="h-6 w-6 text-amber-400 shrink-0" />
                )}
                <div>
                  <h3 className="text-sm font-bold text-slate-100">
                    {resultado.totalErros === 0
                      ? 'Geração Concluída com Sucesso!'
                      : 'Geração Concluída com Alertas / Erros Parciais'}
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Foram gerados{' '}
                    <strong className="text-white">
                      {resultado.totalDocumentosGerados} documentos
                    </strong>{' '}
                    para <strong className="text-white">{resultado.totalAlunos} alunos</strong>.
                  </p>
                </div>
              </div>
            </div>

            {/* Cards de Resumo do Resultado */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-[#0B0C11] border border-[#222736]">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">
                  Alunos Processados
                </span>
                <p className="text-xl font-bold text-slate-100 mt-1">{resultado.totalAlunos}</p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0B0C11] border border-[#222736]">
                <span className="text-[10px] font-semibold text-emerald-400 uppercase">
                  Sucesso Completo
                </span>
                <p className="text-xl font-bold text-emerald-400 mt-1">
                  {resultado.totalSucesso} alunos
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0B0C11] border border-[#222736]">
                <span className="text-[10px] font-semibold text-rose-400 uppercase">
                  Erros / Falhas
                </span>
                <p className="text-xl font-bold text-rose-400 mt-1">
                  {resultado.totalErros} alunos
                </p>
              </div>
            </div>

            {/* Relatório Item a Item */}
            <div className="flex-1 border border-[#222736] rounded-xl overflow-hidden bg-[#0B0C11] flex flex-col">
              <div className="p-3 bg-[#151821] border-b border-[#222736] text-xs font-semibold text-slate-300">
                Detalhamento por Aluno:
              </div>
              <ScrollArea className="flex-1 p-2">
                <div className="space-y-1.5">
                  {resultado.itens.map((it) => {
                    const isOk = it.status === 'sucesso'
                    return (
                      <div
                        key={it.alunoId}
                        className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                          isOk
                            ? 'bg-[#151821]/80 border-emerald-500/20 text-slate-200'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {isOk ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
                          )}
                          <div>
                            <span className="font-semibold text-slate-100">{it.alunoNome}</span>
                            {it.erro && (
                              <p className="text-[10px] text-rose-300 mt-0.5">{it.erro}</p>
                            )}
                          </div>
                        </div>

                        <div className="text-right text-[11px] font-medium text-slate-300">
                          {it.documentosConcluidos.length} de {it.documentosSolicitados.length}{' '}
                          gerados
                        </div>
                      </div>
                    )
                  })}
                </div>
              </ScrollArea>
            </div>
          </div>
        )}

        {/* Rodapé / Ações */}
        <div className="p-4 sm:p-5 bg-[#0B0C11] border-t border-[#222736] flex items-center justify-between gap-3 shrink-0">
          {etapa === 'config' && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fecharModal}
                className="text-xs border-[#222736] bg-[#151821] text-slate-300 hover:bg-[#1a1f2e]"
              >
                Cancelar
              </Button>

              <Button
                type="button"
                size="sm"
                disabled={alunosSelecionados.length === 0 || tiposSelecionados.length === 0}
                onClick={() => setEtapa('resumo')}
                className="text-xs font-semibold bg-[#D4AF37] hover:bg-[#b8952b] text-slate-950 h-9 px-4 gap-1.5 shadow-sm"
              >
                <span>Avançar para o Resumo</span>
                <span>({estatisticasResumo.totalDocsEstimados} docs) &rarr;</span>
              </Button>
            </>
          )}

          {etapa === 'resumo' && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEtapa('config')}
                className="text-xs border-[#222736] bg-[#151821] text-slate-300 hover:bg-[#1a1f2e]"
              >
                &larr; Voltar à Seleção
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={handleExecutarLote}
                className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white h-9 px-5 gap-2 shadow-sm"
              >
                <Download className="h-4 w-4" />
                Confirmar e Gerar Documentos Oficiais
              </Button>
            </>
          )}

          {etapa === 'executando' && (
            <div className="w-full text-center text-xs text-slate-400 font-medium">
              Processamento em andamento... não feche esta janela.
            </div>
          )}

          {etapa === 'resultado' && (
            <div className="w-full flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                onClick={fecharModal}
                className="text-xs font-semibold bg-[#D4AF37] hover:bg-[#b8952b] text-slate-950 px-5 h-9"
              >
                Fechar e Atualizar Lista
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
