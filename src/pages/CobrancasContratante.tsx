import { useState, useEffect, useMemo } from 'react'
import Layout from '@/components/Layout'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Users,
  Search,
  Filter,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  RefreshCw,
  FileText,
  BellRing,
  UserCheck,
  Building,
  GraduationCap,
} from 'lucide-react'
import type { Aluno, ContaReceber, Cliente } from '@/types/financeiro'
import {
  agruparPorContratante,
  carregarDadosCobrancasContratantes,
  type GrupoContratante,
  type FiltrosCobrancasContratante,
} from '@/services/cobrancasContratantes'
import { DetalheContratanteModal } from '@/components/DetalheContratanteModal'
import { GerarDocumentoContratanteModal } from '@/components/GerarDocumentoContratanteModal'
import { AvisoCobrancaModal } from '@/components/AvisoCobrancaModal'
import { useToast } from '@/hooks/use-toast'

function formatarMoeda(val: number): string {
  return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export default function CobrancasContratante() {
  const { toast } = useToast()

  const [carregando, setCarregando] = useState(true)
  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [contas, setContas] = useState<ContaReceber[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])

  // Filtros
  const [termoBusca, setTermoBusca] = useState('')
  const [situacaoFiltro, setSituacaoFiltro] = useState<
    'todas' | 'em_aberto' | 'vencidas' | 'pagas'
  >('todas')
  const [dataInicioFiltro, setDataInicioFiltro] = useState('')
  const [dataFimFiltro, setDataFimFiltro] = useState('')

  // Modais
  const [grupoSelecionado, setGrupoSelecionado] = useState<GrupoContratante | null>(null)
  const [modalDetalheAberto, setModalDetalheAberto] = useState(false)
  const [modalDocumentoAberto, setModalDocumentoAberto] = useState(false)

  // Modal de Cobrança WhatsApp
  const [modalAvisoAberto, setModalAvisoAberto] = useState(false)
  const [contaAvisoPrincipal, setContaAvisoPrincipal] = useState<ContaReceber | null>(null)
  const [pendenciasAviso, setPendenciasAviso] = useState<ContaReceber[]>([])
  const [clienteAviso, setClienteAviso] = useState<Cliente | null>(null)

  // Carregar dados
  const carregarDados = async () => {
    try {
      setCarregando(true)
      const res = await carregarDadosCobrancasContratantes()
      setAlunos(res.alunos)
      setContas(res.contasReceber)
      setClientes(res.clientes)
    } catch (err) {
      toast({
        title: 'Erro ao carregar dados',
        description: err instanceof Error ? err.message : 'Falha na conexão com o banco.',
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregarDados()
  }, [])

  // Agrupamento computado
  const filtrosAtuais: FiltrosCobrancasContratante = useMemo(() => {
    return {
      busca: termoBusca,
      situacao: situacaoFiltro,
      dataInicio: dataInicioFiltro || undefined,
      dataFim: dataFimFiltro || undefined,
    }
  }, [termoBusca, situacaoFiltro, dataInicioFiltro, dataFimFiltro])

  const { grupos, metricas } = useMemo(() => {
    return agruparPorContratante(alunos, contas, clientes, filtrosAtuais)
  }, [alunos, contas, clientes, filtrosAtuais])

  // Abrir detalhe
  const abrirDetalhe = (grupo: GrupoContratante) => {
    setGrupoSelecionado(grupo)
    setModalDetalheAberto(true)
  }

  // Abrir geração de documentos
  const abrirGerarDocumentos = (grupo: GrupoContratante) => {
    setGrupoSelecionado(grupo)
    setModalDocumentoAberto(true)
  }

  // Disparo de cobrança no WhatsApp
  const handleAbrirCobrancaWhatsApp = (
    contaPrincipal: ContaReceber,
    todasContas: ContaReceber[],
    grupo?: GrupoContratante,
  ) => {
    const grp = grupo || grupoSelecionado
    setContaAvisoPrincipal(contaPrincipal)
    setPendenciasAviso(todasContas)

    // Se temos cliente cadastrado ou montamos cliente sintético com dados do contratante
    if (grp?.clienteObj) {
      setClienteAviso(grp.clienteObj)
    } else if (grp) {
      setClienteAviso({
        id: grp.clienteId || 'temp',
        collectionId: 'clientes',
        collectionName: 'clientes',
        nome: grp.nomeContratante,
        cpf: grp.cpfContratante,
        cpf_cnpj: grp.cpfContratante,
        telefone: grp.telefoneContratante,
        email: grp.emailContratante,
        tipo: 'pf',
        created: '',
        updated: '',
      } as unknown as Cliente)
    } else {
      setClienteAviso(null)
    }

    setModalAvisoAberto(true)
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
                Cobranças por Contratante
              </h1>
              <Badge variant="outline" className="border-amber-500/40 text-amber-300 text-xs">
                Responsável Financeiro
              </Badge>
            </div>
            <p className="text-sm text-zinc-400 mt-1">
              Visão consolidada por contratante: quando o responsável possui mais de um aluno, as
              cobranças e títulos são agrupados com a identificação de cada beneficiário.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={carregarDados}
              disabled={carregando}
              className="border-zinc-800 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800/60 gap-1.5"
            >
              <RefreshCw className={`w-4 h-4 ${carregando ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
          </div>
        </div>

        {/* Cartões de Indicadores Gerais */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="bg-zinc-900 border-zinc-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Contratantes
                </span>
                <Users className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl font-bold text-zinc-100 mt-2">{metricas.totalContratantes}</p>
              <p className="text-xs text-zinc-500 mt-1">
                {metricas.totalAlunosAtendidos} aluno(s) atendido(s)
              </p>
            </CardContent>
          </Card>

          <Card className="bg-zinc-900 border-zinc-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Total em Aberto
                </span>
                <Clock className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl font-bold text-amber-400 mt-2">
                {formatarMoeda(metricas.totalEmAbertoGeral)}
              </p>
              <p className="text-xs text-zinc-500 mt-1">Saldo pendente em cursos e treinamentos</p>
            </CardContent>
          </Card>

          <Card className="bg-zinc-900 border-zinc-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Total Vencido
                </span>
                <AlertTriangle className="w-4 h-4 text-rose-400" />
              </div>
              <p className="text-2xl font-bold text-rose-400 mt-2">
                {formatarMoeda(metricas.totalVencidoGeral)}
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                {metricas.contratantesComAtraso} contratante(s) com atraso
              </p>
            </CardContent>
          </Card>

          <Card className="bg-zinc-900 border-zinc-800">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Pago no Período
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-bold text-emerald-400 mt-2">
                {formatarMoeda(metricas.totalPagoGeral)}
              </p>
              <p className="text-xs text-zinc-500 mt-1">Recebimentos confirmados</p>
            </CardContent>
          </Card>
        </div>

        {/* Barra de Filtros */}
        <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[300px]">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <Input
                placeholder="Buscar por responsável, aluno ou CPF..."
                value={termoBusca}
                onChange={(e) => setTermoBusca(e.target.value)}
                className="pl-9 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-500"
              />
            </div>

            <Select
              value={situacaoFiltro}
              onValueChange={(val: 'todas' | 'em_aberto' | 'vencidas' | 'pagas') =>
                setSituacaoFiltro(val)
              }
            >
              <SelectTrigger className="w-[160px] bg-zinc-950 border-zinc-800 text-zinc-100">
                <SelectValue placeholder="Situação" />
              </SelectTrigger>
              <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-100">
                <SelectItem value="todas">Todas as Situações</SelectItem>
                <SelectItem value="em_aberto">Com Saldo em Aberto</SelectItem>
                <SelectItem value="vencidas">Apenas Vencidas</SelectItem>
                <SelectItem value="pagas">Apenas Pagas</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span>Vencimento:</span>
              <Input
                type="date"
                value={dataInicioFiltro}
                onChange={(e) => setDataInicioFiltro(e.target.value)}
                className="w-[130px] bg-zinc-950 border-zinc-800 text-zinc-100 text-xs h-9"
              />
              <span>até</span>
              <Input
                type="date"
                value={dataFimFiltro}
                onChange={(e) => setDataFimFiltro(e.target.value)}
                className="w-[130px] bg-zinc-950 border-zinc-800 text-zinc-100 text-xs h-9"
              />
              {(dataInicioFiltro || dataFimFiltro || termoBusca || situacaoFiltro !== 'todas') && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setTermoBusca('')
                    setSituacaoFiltro('todas')
                    setDataInicioFiltro('')
                    setDataFimFiltro('')
                  }}
                  className="text-xs text-zinc-400 hover:text-zinc-200"
                >
                  Limpar
                </Button>
              )}
            </div>
          </div>

          <span className="text-xs text-zinc-400 font-medium">
            Exibindo <strong>{grupos.length}</strong> contratante(s)
          </span>
        </div>

        {/* Lista de Cartões de Contratantes */}
        {carregando ? (
          <div className="p-12 text-center text-zinc-500 text-sm">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-400" />
            Carregando cobranças agrupadas por responsável...
          </div>
        ) : grupos.length === 0 ? (
          <div className="p-12 text-center rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-500 text-sm">
            Nenhum contratante ou cobrança encontrada para os critérios informados.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {grupos.map((grupo) => {
              const temVencidas = grupo.totalVencido > 0
              const temAberto = grupo.totalEmAberto > 0

              return (
                <Card
                  key={grupo.chave}
                  className={`bg-zinc-900 border transition-all hover:border-zinc-700 ${
                    temVencidas
                      ? 'border-rose-500/40 hover:border-rose-500/70'
                      : temAberto
                        ? 'border-amber-500/40 hover:border-amber-500/70'
                        : 'border-zinc-800'
                  }`}
                >
                  <CardContent className="p-5 flex flex-col justify-between h-full space-y-4">
                    {/* Topo do Cartão: Nome + Tipo */}
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <h3
                            className="font-bold text-base text-zinc-100 truncate"
                            title={grupo.nomeContratante}
                          >
                            {grupo.nomeContratante}
                          </h3>
                          <p className="text-xs text-zinc-400 font-mono mt-0.5">
                            CPF: {grupo.cpfContratante || 'Não informado'}
                          </p>
                        </div>

                        <Badge
                          variant="outline"
                          className={
                            grupo.tipoContratante === 'responsavel'
                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 text-[10px]'
                              : 'border-zinc-700 bg-zinc-800/80 text-zinc-300 text-[10px]'
                          }
                        >
                          {grupo.tipoContratante === 'responsavel'
                            ? 'Responsável'
                            : 'Próprio Aluno'}
                        </Badge>
                      </div>

                      {/* Lista de Alunos Beneficiários */}
                      <div className="mt-3 pt-2.5 border-t border-zinc-800/80">
                        <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
                          <span className="flex items-center gap-1 font-medium">
                            <GraduationCap className="w-3.5 h-3.5 text-amber-400" />
                            Alunos Vinculados ({grupo.totalAlunosVinculados}):
                          </span>
                        </div>

                        <div className="space-y-1">
                          {grupo.alunos.map((a) => (
                            <div
                              key={a.id}
                              className="px-2 py-1 rounded bg-zinc-950/60 border border-zinc-800 text-[11px] flex items-center justify-between"
                            >
                              <span className="text-zinc-200 font-medium truncate">{a.nome}</span>
                              <span className="text-zinc-500 text-[10px] ml-1 shrink-0">
                                {a.cursoNome ? a.cursoNome.split(' ')[0] : 'Curso'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Bloco de Métricas do Contratante */}
                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-zinc-950 border border-zinc-800/80 text-center">
                      <div>
                        <span className="text-[10px] uppercase text-zinc-400 font-semibold block">
                          Em Aberto
                        </span>
                        <span className="text-xs font-bold text-amber-400 block mt-0.5">
                          {formatarMoeda(grupo.totalEmAberto)}
                        </span>
                        <span className="text-[10px] text-zinc-500 block">
                          {grupo.qtdTitulosEmAberto} título(s)
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] uppercase text-zinc-400 font-semibold block">
                          Vencido
                        </span>
                        <span
                          className={`text-xs font-bold block mt-0.5 ${
                            grupo.totalVencido > 0 ? 'text-rose-400' : 'text-zinc-400'
                          }`}
                        >
                          {formatarMoeda(grupo.totalVencido)}
                        </span>
                        <span className="text-[10px] text-zinc-500 block">
                          {grupo.qtdTitulosVencidos} vencido(s)
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] uppercase text-zinc-400 font-semibold block">
                          Pago
                        </span>
                        <span className="text-xs font-bold text-emerald-400 block mt-0.5">
                          {formatarMoeda(grupo.totalPagoPeriodo)}
                        </span>
                        <span className="text-[10px] text-zinc-500 block">
                          {grupo.qtdTitulosPagos} pago(s)
                        </span>
                      </div>
                    </div>

                    {/* Botões de Ação do Cartão */}
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        onClick={() => abrirDetalhe(grupo)}
                        className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium text-xs h-8 gap-1.5"
                      >
                        Ver Detalhes / Cobranças
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>

                      <Button
                        onClick={() => abrirGerarDocumentos(grupo)}
                        variant="outline"
                        size="sm"
                        title="Gerar carnê de boletos / contrato"
                        className="border-amber-500/40 text-amber-300 hover:bg-amber-500/10 h-8 px-2.5"
                      >
                        <FileText className="w-3.5 h-3.5" />
                      </Button>

                      {grupo.totalEmAberto > 0 && (
                        <Button
                          onClick={() => {
                            const pendentes = grupo.cobrancas
                              .filter((c) => c.saldoEfetivo > 0)
                              .map((c) => c.conta)
                            if (pendentes.length > 0) {
                              handleAbrirCobrancaWhatsApp(pendentes[0], pendentes, grupo)
                            }
                          }}
                          size="sm"
                          title="Cobrança via WhatsApp"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 px-2.5"
                        >
                          <BellRing className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}

        {/* Modal de Detalhe das Cobranças do Contratante */}
        <DetalheContratanteModal
          open={modalDetalheAberto}
          onOpenChange={setModalDetalheAberto}
          grupo={grupoSelecionado}
          onAbrirCobrancaWhatsApp={(conta, todas) =>
            handleAbrirCobrancaWhatsApp(conta, todas, grupoSelecionado || undefined)
          }
          onAbrirGerarDocumento={() => {
            setModalDocumentoAberto(true)
          }}
        />

        {/* Modal de Geração de Documentos / Carnê com regra de Contratante e Beneficiário */}
        <GerarDocumentoContratanteModal
          open={modalDocumentoAberto}
          onOpenChange={setModalDocumentoAberto}
          grupo={grupoSelecionado}
          alunosCompletos={alunos}
        />

        {/* Modal de Disparo de Cobrança WhatsApp (Reuso do componente padrão) */}
        <AvisoCobrancaModal
          open={modalAvisoAberto}
          onOpenChange={setModalAvisoAberto}
          contaPrincipal={contaAvisoPrincipal}
          todasPendenciasCliente={pendenciasAviso}
          cliente={clienteAviso}
        />
      </div>
    </Layout>
  )
}
