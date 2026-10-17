import { useState, useEffect, useMemo, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import {
  CheckSquare,
  Plus,
  Search,
  Filter,
  Copy,
  Trash2,
  Edit,
  Clock,
  Calendar,
  User,
  Layers,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react'
import { tarefasService } from '@/services/tarefas'
import { TarefaModal } from '@/components/TarefaModal'
import { useToast } from '@/hooks/use-toast'
import type { Tarefa, TarefaInput, StatusTarefa } from '@/types/tarefas'

export default function Tarefas() {
  const { toast } = useToast()
  const [tarefas, setTarefas] = useState<Tarefa[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')
  const [filtroSetor, setFiltroSetor] = useState<string>('todos')
  const [modalAberto, setModalAberto] = useState(false)
  const [tarefaSelecionada, setTarefaSelecionada] = useState<Tarefa | null>(null)

  const carregarTarefas = useCallback(async () => {
    setLoading(true)
    try {
      const lista = await tarefasService.listar()
      setTarefas(lista)
    } catch (err) {
      console.error('Erro ao listar tarefas:', err)
      toast({
        title: 'Erro ao carregar tarefas',
        description: 'Não foi possível buscar a lista de tarefas.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarTarefas()
  }, [carregarTarefas])

  const setoresDisponiveis = useMemo(() => {
    const s = new Set<string>()
    tarefas.forEach((t) => {
      if (t.setor) s.add(t.setor)
    })
    const padrao = [
      'Administrativo',
      'Financeiro',
      'Comercial',
      'Cobrança',
      'Jurídico',
      'Operacional',
      'Pedagógico',
    ]
    padrao.forEach((item) => s.add(item))
    return Array.from(s).sort()
  }, [tarefas])

  const tarefasFiltradas = useMemo(() => {
    return tarefas.filter((t) => {
      if (filtroStatus !== 'todos' && t.status !== filtroStatus) return false
      if (filtroSetor !== 'todos' && t.setor !== filtroSetor) return false
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchTitulo = (t.titulo || '').toLowerCase().includes(termo)
        const matchDesc = (t.descricao || '').toLowerCase().includes(termo)
        const matchResp = (t.responsavel || '').toLowerCase().includes(termo)
        const matchSetor = (t.setor || '').toLowerCase().includes(termo)
        if (!matchTitulo && !matchDesc && !matchResp && !matchSetor) return false
      }
      return true
    })
  }, [tarefas, filtroStatus, filtroSetor, busca])

  // Métricas
  const totalTarefas = tarefas.length
  const concluidas = tarefas.filter((t) => t.status === 'concluida').length
  const emAndamento = tarefas.filter((t) => t.status === 'em_andamento').length
  const pendentes = tarefas.filter((t) => t.status === 'pendente').length

  const handleNovaTarefa = () => {
    setTarefaSelecionada(null)
    setModalAberto(true)
  }

  const handleEditarTarefa = (tarefa: Tarefa) => {
    setTarefaSelecionada(tarefa)
    setModalAberto(true)
  }

  const handleDuplicarRapido = (tarefa: Tarefa) => {
    // Abre no modal com sufixo (Cópia) e checklist resetado
    const copia: Tarefa = {
      ...tarefa,
      id: '', // Força criação
      titulo: tarefa.titulo.endsWith(' (Cópia)')
        ? `${tarefa.titulo} 2`
        : `${tarefa.titulo} (Cópia)`,
      status: 'pendente',
      itens_checklist: (tarefa.itens_checklist || []).map((it) => ({
        ...it,
        id: Math.random().toString(36).substring(2, 9),
        concluido: false,
      })),
    }
    setTarefaSelecionada(copia)
    setModalAberto(true)
  }

  const handleExcluirTarefa = async (tarefa: Tarefa) => {
    if (!confirm(`Deseja excluir a tarefa "${tarefa.titulo}"?`)) return
    try {
      await tarefasService.excluir(tarefa.id)
      toast({
        title: 'Tarefa excluída',
        description: 'A tarefa foi removida com sucesso.',
      })
      await carregarTarefas()
    } catch (err) {
      console.error('Erro ao excluir:', err)
      toast({
        title: 'Erro ao excluir',
        description: 'Não foi possível remover a tarefa.',
        variant: 'destructive',
      })
    }
  }

  const handleSalvarTarefa = async (dados: TarefaInput) => {
    try {
      if (tarefaSelecionada && tarefaSelecionada.id) {
        await tarefasService.atualizar(tarefaSelecionada.id, dados)
        toast({
          title: 'Tarefa atualizada',
          description: `"${dados.titulo}" atualizada com sucesso.`,
        })
      } else {
        await tarefasService.criar(dados)
        toast({
          title: 'Tarefa criada',
          description: `"${dados.titulo}" cadastrada com sucesso.`,
        })
      }
      await carregarTarefas()
    } catch (err) {
      console.error('Erro ao salvar tarefa:', err)
      toast({
        title: 'Erro ao salvar',
        description: 'Não foi possível gravar a tarefa no banco.',
        variant: 'destructive',
      })
      throw err
    }
  }

  const handleToggleChecklistItem = async (tarefa: Tarefa, itemId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    const novosItens = (tarefa.itens_checklist || []).map((it) =>
      it.id === itemId ? { ...it, concluido: !it.concluido } : it,
    )
    const todosConcluidos = novosItens.length > 0 && novosItens.every((it) => it.concluido)

    try {
      await tarefasService.atualizar(tarefa.id, {
        itens_checklist: novosItens,
        status: todosConcluidos ? 'concluida' : tarefa.status,
      })
      setTarefas((prev) =>
        prev.map((t) =>
          t.id === tarefa.id
            ? {
                ...t,
                itens_checklist: novosItens,
                status: todosConcluidos ? 'concluida' : t.status,
              }
            : t,
        ),
      )
    } catch (err) {
      console.error('Erro ao atualizar item do checklist:', err)
    }
  }

  const formatarData = (d?: string) => {
    if (!d) return '—'
    const limpa = d.split('T')[0]
    const partes = limpa.split('-')
    if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`
    return limpa
  }

  const badgeStatus = (st: StatusTarefa) => {
    switch (st) {
      case 'concluida':
        return (
          <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 text-[10px] font-bold">
            Concluída
          </Badge>
        )
      case 'em_andamento':
        return (
          <Badge className="bg-sky-500/10 text-sky-400 border-sky-500/30 text-[10px] font-bold">
            Em Andamento
          </Badge>
        )
      case 'cancelada':
        return (
          <Badge className="bg-rose-500/10 text-rose-400 border-rose-500/30 text-[10px] font-bold">
            Cancelada
          </Badge>
        )
      default:
        return (
          <Badge className="bg-amber-500/10 text-amber-300 border-amber-500/30 text-[10px] font-bold">
            Pendente
          </Badge>
        )
    }
  }

  return (
    <div className="space-y-6 pb-12">
      {/* CABEÇALHO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#222736]">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 shadow-sm">
              <CheckSquare className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-100">
                Tarefas com Checklist
              </h1>
              <p className="text-xs text-slate-400">
                Gestão operacional de atividades, atribuição por setor e conferência com checklist e
                duplicação.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={carregarTarefas}
            disabled={loading}
            className="h-9 text-xs bg-[#151821] border-[#222736] text-slate-300 hover:bg-[#222736] gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>

          <Button
            size="sm"
            onClick={handleNovaTarefa}
            className="h-9 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold gap-1.5 shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            Nova Tarefa
          </Button>
        </div>
      </div>

      {/* CARDS DE MÉTRICAS */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="bg-[#151821] border-[#222736] shadow-sm rounded-xl">
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total de Tarefas
            </span>
            <div className="text-2xl font-black text-slate-100 font-mono mt-1 tabular-nums">
              {totalTarefas}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-[#151821] border-[#222736] shadow-sm rounded-xl">
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Pendentes
            </span>
            <div className="text-2xl font-black text-amber-400 font-mono mt-1 tabular-nums">
              {pendentes}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-[#151821] border-[#222736] shadow-sm rounded-xl">
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
              Em Andamento
            </span>
            <div className="text-2xl font-black text-sky-400 font-mono mt-1 tabular-nums">
              {emAndamento}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-[#151821] border-[#222736] shadow-sm rounded-xl">
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Concluídas
            </span>
            <div className="text-2xl font-black text-emerald-400 font-mono mt-1 tabular-nums">
              {concluidas}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* BARRA DE FILTROS */}
      <div className="p-3.5 rounded-xl border border-[#222736] bg-[#151821] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por título, descrição, responsável ou setor..."
              className="pl-8 h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-200 focus:border-[#D4AF37]"
            />
          </div>

          <div className="flex items-center gap-2">
            <Select value={filtroStatus} onValueChange={setFiltroStatus}>
              <SelectTrigger className="h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-200 min-w-[130px] focus:border-[#D4AF37]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                <SelectItem value="todos" className="text-xs">
                  Todos os status
                </SelectItem>
                <SelectItem value="pendente" className="text-xs">
                  Pendente
                </SelectItem>
                <SelectItem value="em_andamento" className="text-xs">
                  Em Andamento
                </SelectItem>
                <SelectItem value="concluida" className="text-xs">
                  Concluída
                </SelectItem>
                <SelectItem value="cancelada" className="text-xs">
                  Cancelada
                </SelectItem>
              </SelectContent>
            </Select>

            <Select value={filtroSetor} onValueChange={setFiltroSetor}>
              <SelectTrigger className="h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-200 min-w-[130px] focus:border-[#D4AF37]">
                <SelectValue placeholder="Setor" />
              </SelectTrigger>
              <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                <SelectItem value="todos" className="text-xs">
                  Todos os setores
                </SelectItem>
                {setoresDisponiveis.map((s) => (
                  <SelectItem key={s} value={s} className="text-xs">
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* LISTAGEM DE TAREFAS */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-[#151821] rounded-xl border border-[#222736]">
          <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-[#D4AF37]" />
          <p className="text-xs">Carregando tarefas...</p>
        </div>
      ) : tarefasFiltradas.length === 0 ? (
        <div className="p-12 text-center text-slate-400 bg-[#151821] rounded-xl border border-[#222736]">
          <CheckSquare className="h-8 w-8 mx-auto mb-2 text-slate-600" />
          <p className="text-sm font-semibold text-slate-300">Nenhuma tarefa encontrada</p>
          <p className="text-xs text-slate-500 mt-1">
            Clique em "Nova Tarefa" para criar uma atividade com checklist.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tarefasFiltradas.map((tarefa) => {
            const items = Array.isArray(tarefa.itens_checklist) ? tarefa.itens_checklist : []
            const concluidosCount = items.filter((it) => it.concluido).length
            const totalCount = items.length
            const percent = totalCount > 0 ? Math.round((concluidosCount / totalCount) * 100) : 0

            return (
              <Card
                key={tarefa.id}
                onClick={() => handleEditarTarefa(tarefa)}
                className="bg-[#151821] border-[#222736] hover:border-[#D4AF37]/40 transition-all cursor-pointer rounded-xl flex flex-col justify-between shadow-sm group"
              >
                <CardHeader className="p-4 pb-2 border-b border-[#222736]/60">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        {badgeStatus(tarefa.status)}
                        {tarefa.setor && (
                          <Badge
                            variant="secondary"
                            className="bg-slate-800 text-slate-300 text-[10px] font-medium border border-slate-700"
                          >
                            {tarefa.setor}
                          </Badge>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-slate-100 group-hover:text-[#D4AF37] transition-colors line-clamp-2">
                        {tarefa.titulo}
                      </h3>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  {/* Descrição */}
                  {tarefa.descricao && (
                    <p className="text-xs text-slate-400 line-clamp-2">{tarefa.descricao}</p>
                  )}

                  {/* Checklist pré-visualização */}
                  {totalCount > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400 flex items-center gap-1 font-medium">
                          <CheckSquare className="h-3 w-3 text-[#D4AF37]" />
                          Checklist
                        </span>
                        <span className="font-mono text-slate-300 text-[10px]">
                          {concluidosCount}/{totalCount} ({percent}%)
                        </span>
                      </div>
                      <div className="w-full bg-[#0B0C11] h-1.5 rounded-full overflow-hidden border border-[#222736]">
                        <div
                          className="bg-[#D4AF37] h-full transition-all duration-300"
                          style={{ width: `${percent}%` }}
                        />
                      </div>

                      <div className="space-y-1 pt-1 max-h-24 overflow-y-auto">
                        {items.slice(0, 3).map((item) => (
                          <div
                            key={item.id}
                            onClick={(e) => handleToggleChecklistItem(tarefa, item.id, e)}
                            className="flex items-center gap-2 p-1 rounded hover:bg-[#0B0C11] text-xs transition-colors"
                          >
                            <Checkbox
                              checked={item.concluido}
                              className="h-3.5 w-3.5 data-[state=checked]:bg-[#D4AF37] data-[state=checked]:border-[#D4AF37] border-slate-600"
                            />
                            <span
                              className={`text-[11px] truncate ${
                                item.concluido ? 'line-through text-slate-500' : 'text-slate-300'
                              }`}
                            >
                              {item.texto}
                            </span>
                          </div>
                        ))}
                        {items.length > 3 && (
                          <span className="text-[10px] text-slate-500 italic block pl-1">
                            +{items.length - 3} outro(s) item(ns)...
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Metadados: Responsável e Prazo */}
                  <div className="pt-2 border-t border-[#222736]/60 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="flex items-center gap-1 truncate max-w-[120px]">
                      <User className="h-3 w-3 text-[#D4AF37]" />
                      {tarefa.responsavel || 'Sem responsável'}
                    </span>
                    <span className="flex items-center gap-1 font-mono text-[10px]">
                      <Calendar className="h-3 w-3 text-rose-400" />
                      {tarefa.prazo ? formatarData(tarefa.prazo) : 'Sem prazo'}
                    </span>
                  </div>

                  {/* AÇÕES NO CARD */}
                  <div
                    className="pt-2 flex items-center justify-end gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleDuplicarRapido(tarefa)}
                      className="h-7 px-2 text-[11px] font-semibold bg-[#151821] hover:bg-[#1a1e2b] text-[#D4AF37] border border-[#D4AF37]/30 hover:border-[#D4AF37] gap-1"
                      title="Duplicar tarefa com checklist resetado"
                    >
                      <Copy className="h-3 w-3 text-[#D4AF37]" />
                      Duplicar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEditarTarefa(tarefa)}
                      className="h-7 px-2 text-[11px] text-slate-300 hover:text-slate-100 hover:bg-[#222736] gap-1"
                    >
                      <Edit className="h-3 w-3" />
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleExcluirTarefa(tarefa)}
                      className="h-7 px-2 text-[11px] text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* MODAL DE CRIAÇÃO / EDIÇÃO DE TAREFA */}
      <TarefaModal
        open={modalAberto}
        onOpenChange={setModalAberto}
        tarefaInicial={tarefaSelecionada}
        onSalvar={handleSalvarTarefa}
        setoresDisponiveis={setoresDisponiveis}
      />
    </div>
  )
}
