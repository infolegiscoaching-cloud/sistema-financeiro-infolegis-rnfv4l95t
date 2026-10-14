import { useState, useEffect, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  Handshake,
  Search,
  Plus,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Ban,
  DollarSign,
  FileText,
  Loader2,
  Eye,
  Filter,
  Calendar,
  Layers,
  ArrowRight,
  ExternalLink,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useRealtime } from '@/hooks/use-realtime'
import { acordosService, calcularStatusParcela } from '@/services/acordos'
import {
  formatarMoeda,
  formatarData,
  formatarDataHora,
  type AcordoRenegociacao,
} from '@/types/financeiro'
import { DetalheAcordoModal } from '@/components/DetalheAcordoModal'
import { NovoAcordoModal } from '@/components/NovoAcordoModal'

export default function Renegociacoes() {
  const { toast } = useToast()

  const [acordos, setAcordos] = useState<AcordoRenegociacao[]>([])
  const [loading, setLoading] = useState(true)
  const [atualizando, setAtualizando] = useState(false)

  // Filtros
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')

  // Modais
  const [detalheModalAberto, setDetalheModalAberto] = useState(false)
  const [acordoSelecionadoId, setAcordoSelecionadoId] = useState<string | null>(null)
  const [novoAcordoModalAberto, setNovoAcordoModalAberto] = useState(false)

  const carregarAcordos = useCallback(async () => {
    setAtualizando(true)
    try {
      const lista = await acordosService.listar()
      setAcordos(lista)
    } catch (err) {
      console.error('Erro ao carregar acordos:', err)
      toast({
        title: 'Erro ao carregar acordos',
        description: 'Não foi possível buscar a lista de acordos de renegociação.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
      setAtualizando(false)
    }
  }, [toast])

  useEffect(() => {
    carregarAcordos()
  }, [carregarAcordos])

  useRealtime<AcordoRenegociacao>('acordos_renegociacao', () => carregarAcordos())
  useRealtime('contas_receber', () => carregarAcordos())

  // Filtragem
  const acordosFiltrados = useMemo(() => {
    return acordos.filter((ac) => {
      if (filtroStatus !== 'todos' && ac.status !== filtroStatus) {
        return false
      }
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchCodigo = ac.codigo.toLowerCase().includes(termo)
        const matchDevedor = ac.devedor_nome.toLowerCase().includes(termo)
        const matchCpfCnpj = (ac.devedor_cpf_cnpj || '').toLowerCase().includes(termo)
        return matchCodigo || matchDevedor || matchCpfCnpj
      }
      return true
    })
  }, [acordos, filtroStatus, busca])

  // Estatísticas do topo
  const metricas = useMemo(() => {
    const total = acordos.length
    const ativos = acordos.filter((a) => a.status === 'Ativo').length
    const emAtraso = acordos.filter((a) => a.status === 'Em atraso').length
    const concluidos = acordos.filter((a) => a.status === 'Concluído').length
    const cancelados = acordos.filter((a) => a.status === 'Cancelado').length

    const valorTotalRenegociado = acordos
      .filter((a) => a.status !== 'Cancelado')
      .reduce((sum, a) => sum + Number(a.valor_renegociado || 0), 0)

    return { total, ativos, emAtraso, concluidos, cancelados, valorTotalRenegociado }
  }, [acordos])

  const badgeStatusAcordo = (st: string) => {
    switch (st) {
      case 'Ativo':
        return 'bg-sky-400/15 text-sky-300 border-sky-400/30 font-bold'
      case 'Em atraso':
        return 'bg-rose-500 text-white font-extrabold animate-pulse'
      case 'Concluído':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold'
      case 'Cancelado':
        return 'bg-slate-200 text-slate-700 font-medium'
      default:
        return 'bg-slate-100 text-slate-600'
    }
  }

  // Contagem de parcelas pagas e pendentes
  const getContagemParcelas = (ac: AcordoRenegociacao) => {
    const parcelas = ac.parcelas_geradas || []
    const pagas = parcelas.filter((p) => p.status === 'paga').length
    const pendentes = parcelas.filter(
      (p) => p.status === 'pendente' || (p.status as any) === 'atrasada',
    ).length
    const atrasadas = parcelas.filter(
      (p) => calcularStatusParcela(p.status, p.data_vencimento) === 'atrasada',
    ).length

    return { pagas, pendentes, atrasadas, total: parcelas.length || ac.numero_parcelas }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500 font-medium">Carregando Acordos de Renegociação...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header da Página */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Handshake className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">
              Acordos de Renegociação (Módulo RENEG)
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Parcelamento de dívidas em atraso com identificadores de título no padrão{' '}
            <strong className="font-mono text-slate-700">RENEG-AAAA-XXXX</strong> para emissão
            bancária fora do sistema
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={carregarAcordos}
            disabled={atualizando}
            className="text-xs h-10 border-[#E5E9F0] text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${atualizando ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>

          <Link to="/devedores">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-10 border-[#E5E9F0] text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5 mr-1.5 text-[#0F4C81]" />
              Ir para Devedores
            </Button>
          </Link>
        </div>
      </div>

      {/* Cards de Métricas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-slate-400 uppercase">
                Total de Acordos
              </span>
              <p className="text-xl font-bold text-[#0F4C81] mt-0.5">{metricas.total}</p>
              <p className="text-[10px] text-slate-500">Registrados na base</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Handshake className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-blue-600 uppercase">
                Acordos Ativos
              </span>
              <p className="text-xl font-bold text-blue-600 mt-0.5">{metricas.ativos}</p>
              <p className="text-[10px] text-slate-500">Em andamento regular</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Clock className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-rose-600 uppercase">Em Atraso</span>
              <p className="text-xl font-bold text-rose-600 mt-0.5">{metricas.emAtraso}</p>
              <p className="text-[10px] text-rose-500 font-medium">Parcela vencida pendente</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-emerald-600 uppercase">
                Concluídos
              </span>
              <p className="text-xl font-bold text-emerald-600 mt-0.5">{metricas.concluidos}</p>
              <p className="text-[10px] text-emerald-600 font-medium">100% quitados</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-slate-500 uppercase">
                Valor Renegociado
              </span>
              <p className="text-lg font-bold text-slate-800 mt-0.5">
                {formatarMoeda(metricas.valorTotalRenegociado)}
              </p>
              <p className="text-[10px] text-slate-400">Excluindo cancelados</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
              <DollarSign className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Barra de Filtros */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative sm:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por código RENEG, nome do devedor ou CPF/CNPJ..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50 border-[#E5E9F0] h-9"
              />
            </div>

            <div>
              <Select value={filtroStatus} onValueChange={setFiltroStatus}>
                <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Status do acordo" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Status
                  </SelectItem>
                  <SelectItem value="Ativo" className="text-xs">
                    Ativo
                  </SelectItem>
                  <SelectItem value="Em atraso" className="text-xs">
                    Em atraso
                  </SelectItem>
                  <SelectItem value="Concluído" className="text-xs">
                    Concluído
                  </SelectItem>
                  <SelectItem value="Cancelado" className="text-xs">
                    Cancelado
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela de Acordos */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-600 font-semibold">
              <tr>
                <th className="py-2.5 px-3 text-left w-36">Nº do Acordo</th>
                <th className="py-2.5 px-3 text-left">Devedor</th>
                <th className="py-2.5 px-3 text-center w-28">Data</th>
                <th className="py-2.5 px-3 text-right w-28">Valor Total</th>
                <th className="py-2.5 px-3 text-center w-28">Parcelas</th>
                <th className="py-2.5 px-3 text-center w-36">Progresso</th>
                <th className="py-2.5 px-3 text-center w-28">Status</th>
                <th className="py-2.5 px-3 text-right w-24">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {acordosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Handshake className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                    Nenhum acordo de renegociação localizado.
                  </td>
                </tr>
              ) : (
                acordosFiltrados.map((ac) => {
                  const cont = getContagemParcelas(ac)
                  return (
                    <tr
                      key={ac.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        ac.status === 'Em atraso' ? 'border-l-4 border-l-rose-500' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-[#0F4C81]">
                        <span className="bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                          {ac.codigo}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-slate-800 block">{ac.devedor_nome}</span>
                        {ac.devedor_cpf_cnpj && (
                          <span className="text-[11px] text-slate-400 font-mono">
                            {ac.devedor_cpf_cnpj}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-500 whitespace-nowrap">
                        {ac.data_acordo ? formatarData(ac.data_acordo) : formatarData(ac.created)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-black text-slate-800 whitespace-nowrap">
                        {formatarMoeda(ac.valor_renegociado)}
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-600 font-semibold whitespace-nowrap">
                        {ac.numero_parcelas}x
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5 text-[11px]">
                          <span className="text-emerald-700 font-bold">{cont.pagas} pagas</span>
                          <span className="text-slate-300">&bull;</span>
                          <span
                            className={
                              cont.atrasadas > 0 ? 'text-rose-600 font-bold' : 'text-slate-500'
                            }
                          >
                            {cont.pendentes} pendentes
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <Badge className={badgeStatusAcordo(ac.status)}>{ac.status}</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setAcordoSelecionadoId(ac.id)
                            setDetalheModalAberto(true)
                          }}
                          className="h-7 px-2 text-xs text-[#0F4C81] hover:bg-[#0F4C81]/10 font-medium"
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" />
                          Detalhes
                        </Button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal de Detalhe do Acordo */}
      <DetalheAcordoModal
        open={detalheModalAberto}
        onOpenChange={setDetalheModalAberto}
        acordoId={acordoSelecionadoId}
        onAtualizado={carregarAcordos}
      />
    </div>
  )
}
