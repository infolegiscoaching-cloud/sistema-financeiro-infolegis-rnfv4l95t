import { useState, useEffect, useMemo } from 'react'
import {
  History,
  User,
  Building,
  Phone,
  Mail,
  MapPin,
  Calendar,
  DollarSign,
  GraduationCap,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  ExternalLink,
  Search,
  Pencil,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import pb from '@/lib/pocketbase/client'
import {
  formatarMoeda,
  formatarData,
  type Cliente,
  type Aluno,
  type ContaReceber,
} from '@/types/financeiro'
import { obterHojeLocalIso } from '@/utils/datasFinanceiras'
import { obterStatusConta } from '@/utils/statusConta'
import { StatusContaBadge } from '@/components/StatusContaBadge'

export interface ModalHistoricoClienteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cliente: Cliente | null
  /** Ao clicar no botão de lápis (edição) de uma parcela ou lançamento, fecha o histórico e abre a edição */
  onEditarContaReceber?: (conta: ContaReceber) => void
}

export type StatusValorItem = 'pago' | 'vencido' | 'a_vencer'

export interface ItemHistoricoCliente {
  id: string
  tipo: 'matricula' | 'parcela' | 'lancamento'
  data: string // YYYY-MM-DD ou ISO
  titulo: string
  descricao: string
  detalhes?: string
  valor: number
  statusValor: StatusValorItem
  statusOriginal?: string
  origem: string
  identificadorTitulo?: string
  raw?: unknown
}

export function ModalHistoricoCliente({
  open,
  onOpenChange,
  cliente,
  onEditarContaReceber,
}: ModalHistoricoClienteProps) {
  const [carregando, setCarregando] = useState(false)
  const [itens, setItens] = useState<ItemHistoricoCliente[]>([])
  const [busca, setBusca] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<'todos' | 'matricula' | 'parcela' | 'lancamento'>(
    'todos',
  )
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'pago' | 'vencido' | 'a_vencer'>(
    'todos',
  )

  useEffect(() => {
    if (!open || !cliente) {
      setItens([])
      setBusca('')
      return
    }

    let ativo = true

    async function carregarHistorico() {
      if (!cliente) return
      setCarregando(true)

      try {
        const cpfLimpo = (cliente.cpf || cliente.cpf_cnpj || '').replace(/\D/g, '')
        const nomeCli = cliente.nome?.trim() || ''

        // 1. Buscar Lançamentos vinculados diretamente ao cliente ID
        const promessasContas: Promise<ContaReceber[]>[] = [
          pb.collection('contas_receber').getFullList<ContaReceber>({
            filter: `cliente = "${cliente.id}"`,
            sort: '-data_vencimento',
          }),
        ]

        // Se tiver nome, buscar também lançamentos com a descrição mencionando o nome do cliente
        if (nomeCli.length >= 4) {
          const nomeEscapado = nomeCli.replace(/"/g, '\\"')
          promessasContas.push(
            pb
              .collection('contas_receber')
              .getFullList<ContaReceber>({
                filter: `cliente != "${cliente.id}" && descricao ~ "${nomeEscapado}"`,
                sort: '-data_vencimento',
              })
              .catch(() => [] as ContaReceber[]),
          )
        }

        // 2. Buscar registros na coleção de Alunos (matrículas do aluno)
        const promessasAlunos: Promise<Aluno[]>[] = []
        if (cpfLimpo.length === 11) {
          promessasAlunos.push(
            pb
              .collection('alunos')
              .getFullList<Aluno>({
                filter: `cpf ~ "${cpfLimpo}"`,
                expand: 'turma',
              })
              .catch(() => [] as Aluno[]),
          )
        }
        if (nomeCli) {
          const nomeEscapado = nomeCli.replace(/"/g, '\\"')
          promessasAlunos.push(
            pb
              .collection('alunos')
              .getFullList<Aluno>({
                filter: `nome = "${nomeEscapado}"`,
                expand: 'turma',
              })
              .catch(() => [] as Aluno[]),
          )
        }

        const [contasDiretas, contasPorDesc = []] = await Promise.all(promessasContas)
        const listasAlunos = await Promise.all(promessasAlunos)

        if (!ativo) return

        // Unificar e desduplicar contas a receber
        const mapContas = new Map<string, ContaReceber>()
        for (const c of [...contasDiretas, ...contasPorDesc]) {
          mapContas.set(c.id, c)
        }
        const todasContas = Array.from(mapContas.values())

        // Unificar e desduplicar alunos
        const mapAlunos = new Map<string, Aluno>()
        for (const lista of listasAlunos) {
          for (const a of lista) {
            mapAlunos.set(a.id, a)
          }
        }
        const todosAlunos = Array.from(mapAlunos.values())

        const hojeIso = obterHojeLocalIso()
        const listaHistorico: ItemHistoricoCliente[] = []

        // Mapear Alunos -> Itens de Matrícula
        for (const al of todosAlunos) {
          const turmaNome = al.expand?.turma?.nome || 'Turma geral'
          const curso = al.expand?.turma?.curso || 'Cursos e Treinamentos'
          const dataMatricula = al.data_ingresso || al.created || hojeIso
          const dataMatriculaStr = dataMatricula.slice(0, 10)

          // Se teve taxa de matrícula separada
          if (al.valor_matricula && al.valor_matricula > 0) {
            const statusMatricula: StatusValorItem = al.matricula_paga ? 'pago' : 'a_vencer'
            listaHistorico.push({
              id: `matr-taxa-${al.id}`,
              tipo: 'matricula',
              data: al.data_pagamento_matricula
                ? al.data_pagamento_matricula.slice(0, 10)
                : dataMatriculaStr,
              titulo: `Taxa de Matrícula — ${turmaNome}`,
              descricao: `Curso / Treinamento: ${curso} (Meio: ${al.meio_pagamento_matricula || 'PIX'})`,
              detalhes: `Status: ${al.matricula_paga ? 'Paga' : 'Pendente de pagamento'}`,
              valor: Number(al.valor_matricula),
              statusValor: statusMatricula,
              origem: 'Matrícula de Aluno',
              raw: al,
            })
          }

          // Registro global da matrícula contratada
          let statusGeralMatricula: StatusValorItem = 'a_vencer'
          const stStr = String(al.status || '').toLowerCase()
          if (
            stStr === 'concluido' ||
            stStr === 'formado' ||
            (al.forma_pagamento === 'a_vista' && al.status === 'matriculado')
          ) {
            statusGeralMatricula = 'pago'
          } else if (stStr === 'cancelado' || stStr === 'desistente' || stStr === 'trancado') {
            statusGeralMatricula = 'vencido'
          }

          listaHistorico.push({
            id: `matr-${al.id}`,
            tipo: 'matricula',
            data: dataMatriculaStr,
            titulo: `Matrícula: ${turmaNome}`,
            descricao: `Contrato de curso: ${curso} | Forma: ${al.forma_pagamento === 'parcelado' ? `${al.numero_parcelas || 1}x parcelado` : 'À vista'} (Meio: ${al.meio_pagamento || 'PIX'})`,
            detalhes: `Status cadastral do aluno: ${al.status?.toUpperCase() || 'MATRICULADO'}`,
            valor: Number(al.valor || 0),
            statusValor: statusGeralMatricula,
            origem: 'Contrato do Aluno',
            raw: al,
          })
        }

        // Mapear Contas a Receber -> Itens de Lançamento / Parcelas
        for (const cr of todasContas) {
          const venc = cr.data_vencimento
            ? cr.data_vencimento.slice(0, 10)
            : cr.created?.slice(0, 10) || hojeIso
          const valor = Number(cr.valor || 0)
          const statusDerivado = obterStatusConta({
            status: cr.status,
            dataVencimento: cr.data_vencimento,
            tipo: 'receber',
          })
          const isPago = statusDerivado.isQuitado

          let statusValor: StatusValorItem = 'a_vencer'
          if (statusDerivado.situacao === 'recebido' || statusDerivado.situacao === 'pago') {
            statusValor = 'pago'
          } else if (statusDerivado.situacao === 'vencido') {
            statusValor = 'vencido'
          } else {
            statusValor = 'a_vencer'
          }

          // Identificar se é parcela ou lançamento avulso
          const isParcela =
            cr.tipo_lancamento?.startsWith('curso_parcelado') ||
            /Parcela \d+\/\d+/i.test(cr.descricao) ||
            Boolean(cr.identificador_titulo)

          const tipoItem: 'parcela' | 'lancamento' = isParcela ? 'parcela' : 'lancamento'

          listaHistorico.push({
            id: `cr-${cr.id}`,
            tipo: tipoItem,
            data: isPago && cr.data_recebimento ? cr.data_recebimento.slice(0, 10) : venc,
            titulo: cr.descricao,
            descricao: `Origem / Setor: ${cr.origem || cr.setor || 'Financeiro'}${cr.curso ? ` | Curso: ${cr.curso}` : ''}${cr.tipo_pagamento ? ` | Forma: ${cr.tipo_pagamento.toUpperCase()}` : ''}`,
            detalhes: isPago
              ? `Recebido em ${formatarData(cr.data_recebimento || venc)}`
              : `Vencimento: ${formatarData(venc)} (${statusValor === 'vencido' ? 'Em atraso' : 'A vencer'})`,
            valor,
            statusValor,
            statusOriginal: cr.status,
            origem: cr.curso || cr.origem || 'Contas a Receber',
            identificadorTitulo: cr.identificador_titulo,
            raw: cr,
          })
        }

        // Ordenar tudo cronologicamente decrescente (mais recente primeiro)
        listaHistorico.sort((a, b) => {
          if (a.data !== b.data) {
            return b.data.localeCompare(a.data)
          }
          return b.valor - a.valor
        })

        setItens(listaHistorico)
      } catch (err) {
        console.error('Erro ao carregar histórico do cliente:', err)
      } finally {
        if (ativo) setCarregando(false)
      }
    }

    carregarHistorico()

    return () => {
      ativo = false
    }
  }, [open, cliente])

  // Métricas consolidadas
  const metricas = useMemo(() => {
    let totalPago = 0
    let totalVencido = 0
    let totalAVencer = 0

    for (const item of itens) {
      // Considera parcelas e lançamentos nas contas financeiras para evitar somar matrícula contratual 2x com suas parcelas
      if (item.tipo === 'parcela' || item.tipo === 'lancamento') {
        if (item.statusValor === 'pago') totalPago += item.valor
        else if (item.statusValor === 'vencido') totalVencido += item.valor
        else if (item.statusValor === 'a_vencer') totalAVencer += item.valor
      }
    }

    return {
      totalPago,
      totalVencido,
      totalAVencer,
      totalGeral: totalPago + totalVencido + totalAVencer,
    }
  }, [itens])

  // Filtragem
  const itensFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return itens.filter((it) => {
      if (filtroTipo !== 'todos' && it.tipo !== filtroTipo) return false
      if (filtroStatus !== 'todos' && it.statusValor !== filtroStatus) return false
      if (termo) {
        const matchTitulo = it.titulo.toLowerCase().includes(termo)
        const matchDesc = it.descricao.toLowerCase().includes(termo)
        const matchData = it.data.includes(termo)
        const matchId = it.identificadorTitulo?.toLowerCase().includes(termo)
        if (!matchTitulo && !matchDesc && !matchData && !matchId) return false
      }
      return true
    })
  }, [itens, busca, filtroTipo, filtroStatus])

  if (!cliente) return null

  const isPJ = cliente.tipo === 'pj'
  const documento = isPJ ? cliente.cnpj || cliente.cpf_cnpj : cliente.cpf || cliente.cpf_cnpj

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[92vh] flex flex-col bg-[#151821] border-[#222736] text-slate-100 p-0 overflow-hidden shadow-2xl">
        {/* CABEÇALHO DO MODAL: DADOS DO CLIENTE */}
        <div className="p-4 sm:p-5 border-b border-[#222736] bg-[#0B0C11]/80">
          <DialogHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30">
                  <History className="h-3.5 w-3.5" />
                  Histórico Geral do Cliente / Aluno
                </span>
                <Badge
                  variant="outline"
                  className={
                    isPJ
                      ? 'bg-blue-500/10 text-blue-400 border-blue-500/30 font-semibold text-[10px]'
                      : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-semibold text-[10px]'
                  }
                >
                  {isPJ ? (
                    <>
                      <Building className="h-3 w-3 mr-1" />
                      Empresa (PJ)
                    </>
                  ) : (
                    <>
                      <User className="h-3 w-3 mr-1" />
                      Pessoa Física (PF) / Aluno
                    </>
                  )}
                </Badge>
              </div>

              {cliente.situacao_cadastral && (
                <Badge
                  variant="outline"
                  className={
                    cliente.situacao_cadastral.toUpperCase().includes('ATIVA')
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 text-[10px] font-semibold'
                      : 'bg-amber-500/10 text-amber-400 border-amber-500/30 text-[10px] font-semibold'
                  }
                >
                  Receita: {cliente.situacao_cadastral}
                </Badge>
              )}
            </div>

            <DialogTitle className="text-xl sm:text-2xl font-bold text-slate-100 flex items-center gap-2">
              {cliente.nome}
            </DialogTitle>

            <DialogDescription className="text-xs text-slate-400 sr-only">
              Linha do tempo completa de matrículas, contratos, parcelas e lançamentos financeiros
              do cliente.
            </DialogDescription>

            {/* Informações Básicas do Cadastro (faixa escura corrigida) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 text-xs text-slate-300 bg-[#151821] p-3 rounded-lg border border-[#222736]">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#D4AF37] shrink-0" />
                <div>
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wide">
                    {isPJ ? 'CNPJ' : 'CPF'}
                  </p>
                  <p className="font-mono font-semibold text-slate-100">
                    {documento || 'Não informado'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#00A3A1] shrink-0" />
                <div>
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wide">
                    Telefone / WhatsApp
                  </p>
                  <p className="font-medium text-slate-100">
                    {cliente.telefone || cliente.whatsapp || 'Não informado'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-slate-400 shrink-0" />
                <div className="truncate">
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wide">
                    E-mail
                  </p>
                  <p className="font-medium text-slate-100 truncate" title={cliente.email || ''}>
                    {cliente.email || 'Não informado'}
                  </p>
                </div>
              </div>

              {cliente.endereco && (
                <div className="sm:col-span-3 flex items-start gap-2 pt-1 border-t border-[#222736]">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span className="text-[11px] text-slate-300 leading-tight">
                    {cliente.endereco}
                    {cliente.cidade || cliente.estado
                      ? ` — ${[cliente.cidade, cliente.estado].filter(Boolean).join('/')}`
                      : ''}
                  </span>
                </div>
              )}
            </div>
          </DialogHeader>
        </div>

        {/* CARDS DE RESUMO FINANCEIRO */}
        <div className="grid grid-cols-3 divide-x divide-[#222736] border-b border-[#222736] bg-[#0B0C11]/50 text-xs">
          <div className="p-3 text-center sm:text-left sm:px-5">
            <span className="text-[10px] uppercase font-semibold text-emerald-400 flex items-center justify-center sm:justify-start gap-1">
              <CheckCircle2 className="h-3 w-3" />
              Total Pago
            </span>
            <p className="text-base sm:text-lg font-bold text-emerald-400 mt-0.5">
              {formatarMoeda(metricas.totalPago)}
            </p>
          </div>

          <div className="p-3 text-center sm:text-left sm:px-5">
            <span className="text-[10px] uppercase font-semibold text-rose-400 flex items-center justify-center sm:justify-start gap-1">
              <AlertTriangle className="h-3 w-3" />
              Total Vencido
            </span>
            <p className="text-base sm:text-lg font-bold text-rose-400 mt-0.5">
              {formatarMoeda(metricas.totalVencido)}
            </p>
          </div>

          <div className="p-3 text-center sm:text-left sm:px-5">
            <span className="text-[10px] uppercase font-semibold text-amber-400 flex items-center justify-center sm:justify-start gap-1">
              <Clock className="h-3 w-3" />
              Total a Vencer
            </span>
            <p className="text-base sm:text-lg font-bold text-amber-400 mt-0.5">
              {formatarMoeda(metricas.totalAVencer)}
            </p>
          </div>
        </div>

        {/* BARRA DE FILTROS E BUSCA */}
        <div className="p-3 sm:px-5 border-b border-[#222736] bg-[#151821] flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between text-xs">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Filtrar por descrição, título, data ou curso..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="pl-8 h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus-visible:ring-[#D4AF37]/50"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Filtro por tipo de item */}
            <div className="flex items-center rounded-lg border border-[#222736] p-0.5 bg-[#0B0C11] text-[11px]">
              <button
                type="button"
                onClick={() => setFiltroTipo('todos')}
                className={`px-2 py-1 rounded font-medium transition-colors ${
                  filtroTipo === 'todos'
                    ? 'bg-[#D4AF37] text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Todos ({itens.length})
              </button>
              <button
                type="button"
                onClick={() => setFiltroTipo('matricula')}
                className={`px-2 py-1 rounded font-medium transition-colors ${
                  filtroTipo === 'matricula'
                    ? 'bg-[#D4AF37] text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Matrículas
              </button>
              <button
                type="button"
                onClick={() => setFiltroTipo('parcela')}
                className={`px-2 py-1 rounded font-medium transition-colors ${
                  filtroTipo === 'parcela'
                    ? 'bg-[#D4AF37] text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Parcelas
              </button>
              <button
                type="button"
                onClick={() => setFiltroTipo('lancamento')}
                className={`px-2 py-1 rounded font-medium transition-colors ${
                  filtroTipo === 'lancamento'
                    ? 'bg-[#D4AF37] text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Lançamentos
              </button>
            </div>

            {/* Filtro por Status do Valor */}
            <div className="flex items-center rounded-lg border border-[#222736] p-0.5 bg-[#0B0C11] text-[11px]">
              <button
                type="button"
                onClick={() => setFiltroStatus('todos')}
                className={`px-2 py-1 rounded font-medium transition-colors ${
                  filtroStatus === 'todos'
                    ? 'bg-slate-700 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Status: Todos
              </button>
              <button
                type="button"
                onClick={() => setFiltroStatus('pago')}
                className={`px-2 py-1 rounded font-medium transition-colors ${
                  filtroStatus === 'pago'
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'text-emerald-400 hover:bg-emerald-500/10'
                }`}
              >
                Pagos
              </button>
              <button
                type="button"
                onClick={() => setFiltroStatus('vencido')}
                className={`px-2 py-1 rounded font-medium transition-colors ${
                  filtroStatus === 'vencido'
                    ? 'bg-rose-600 text-white font-semibold'
                    : 'text-rose-400 hover:bg-rose-500/10'
                }`}
              >
                Vencidos
              </button>
              <button
                type="button"
                onClick={() => setFiltroStatus('a_vencer')}
                className={`px-2 py-1 rounded font-medium transition-colors ${
                  filtroStatus === 'a_vencer'
                    ? 'bg-amber-600 text-white font-semibold'
                    : 'text-amber-400 hover:bg-amber-500/10'
                }`}
              >
                A vencer
              </button>
            </div>
          </div>
        </div>

        {/* CORPO ROLÁVEL: HISTÓRICO COMPLETO EM ORDEM CRONOLÓGICA */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#0B0C11]/30">
          {carregando ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-lg border border-[#222736] bg-[#151821] space-y-2"
                >
                  <div className="flex justify-between items-center">
                    <Skeleton className="h-4 w-40 bg-slate-800" />
                    <Skeleton className="h-4 w-20 bg-slate-800" />
                  </div>
                  <Skeleton className="h-3 w-64 bg-slate-800" />
                  <Skeleton className="h-3 w-32 bg-slate-800" />
                </div>
              ))}
            </div>
          ) : itensFiltrados.length === 0 ? (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <History className="h-10 w-10 mx-auto text-slate-600" />
              <p className="text-sm font-semibold text-slate-300">
                Nenhum histórico encontrado para os filtros selecionados.
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Não há matrículas ou lançamentos vinculados a este cliente com os critérios atuais.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {itensFiltrados.map((item) => {
                const badgeTipo =
                  item.tipo === 'matricula' ? (
                    <Badge
                      variant="outline"
                      className="bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/30 font-semibold text-[10px] px-2 py-0.5"
                    >
                      <GraduationCap className="h-3 w-3 mr-1" />
                      Matrícula
                    </Badge>
                  ) : item.tipo === 'parcela' ? (
                    <Badge
                      variant="outline"
                      className="bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-semibold text-[10px] px-2 py-0.5"
                    >
                      <FileText className="h-3 w-3 mr-1" />
                      Parcela
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="bg-slate-800 text-slate-300 border-slate-700 font-semibold text-[10px] px-2 py-0.5"
                    >
                      <DollarSign className="h-3 w-3 mr-1" />
                      Lançamento
                    </Badge>
                  )

                const badgeStatus =
                  item.tipo === 'matricula' ? (
                    item.statusValor === 'pago' ? (
                      <Badge className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold hover:bg-emerald-500/20">
                        <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-400" />
                        Pago
                      </Badge>
                    ) : item.statusValor === 'vencido' ? (
                      <Badge className="bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-semibold hover:bg-rose-500/20">
                        <AlertTriangle className="h-3 w-3 mr-1 text-rose-400" />
                        Vencido
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold hover:bg-amber-500/20">
                        <Clock className="h-3 w-3 mr-1 text-amber-400" />
                        A vencer
                      </Badge>
                    )
                  ) : (
                    <StatusContaBadge
                      status={item.statusOriginal}
                      dataVencimento={item.data}
                      tipo="receber"
                    />
                  )

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-lg border transition-all ${
                      item.statusValor === 'vencido'
                        ? 'border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/15'
                        : item.statusValor === 'pago'
                          ? 'border-[#222736] bg-[#151821] hover:bg-emerald-500/5'
                          : 'border-[#222736] bg-[#151821] hover:bg-[#1f2433]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {badgeTipo}
                          {item.identificadorTitulo && (
                            <span className="font-mono text-[10px] bg-[#0B0C11] text-slate-300 px-1.5 py-0.5 rounded border border-[#222736]">
                              {item.identificadorTitulo}
                            </span>
                          )}
                          <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-slate-500" />
                            {formatarData(item.data)}
                          </span>
                        </div>

                        <h4 className="text-xs sm:text-sm font-semibold text-slate-100 leading-snug break-words">
                          {item.titulo}
                        </h4>

                        <p className="text-xs text-slate-300 leading-snug break-words">
                          {item.descricao}
                        </p>

                        {item.detalhes && (
                          <p className="text-[11px] text-slate-400 font-medium">{item.detalhes}</p>
                        )}
                      </div>

                      {/* Lado direito: Valor, Status do Valor e Ação de Edição */}
                      <div className="sm:text-right shrink-0 flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-1.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#222736]">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-sm sm:text-base font-bold ${
                              item.statusValor === 'vencido'
                                ? 'text-rose-400'
                                : item.statusValor === 'pago'
                                  ? 'text-emerald-400'
                                  : 'text-slate-100'
                            }`}
                          >
                            {formatarMoeda(item.valor)}
                          </span>

                          {/* Botão de edição (lápis) quando for conta a receber e o handler for fornecido */}
                          {onEditarContaReceber &&
                            (item.tipo === 'parcela' || item.tipo === 'lancamento') &&
                            item.raw && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  onOpenChange(false)
                                  onEditarContaReceber(item.raw as ContaReceber)
                                }}
                                className="h-7 w-7 text-slate-400 hover:text-[#D4AF37] hover:bg-[#D4AF37]/10 rounded shrink-0"
                                title="Editar receita (abrir edição em Contas a Receber)"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                        </div>
                        <div>{badgeStatus}</div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* RODAPÉ DO MODAL */}
        <div className="p-3 sm:px-5 border-t border-[#222736] bg-[#0B0C11] flex items-center justify-between text-xs">
          <span className="text-slate-400 text-[11px]">
            Mostrando <strong className="text-slate-200">{itensFiltrados.length}</strong> de{' '}
            <strong className="text-slate-200">{itens.length}</strong> itens no histórico
          </span>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 text-xs bg-[#151821] hover:bg-[#1f2433] text-slate-200 border-[#222736]"
          >
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
