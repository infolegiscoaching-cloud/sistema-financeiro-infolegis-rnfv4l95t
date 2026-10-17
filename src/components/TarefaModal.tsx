import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  CheckSquare,
  Copy,
  Plus,
  Trash2,
  Calendar,
  User,
  Layers,
  Save,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import type { Tarefa, TarefaInput, ItemChecklist, StatusTarefa } from '@/types/tarefas'

interface TarefaModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tarefaInicial?: Tarefa | null
  onSalvar: (dados: TarefaInput) => Promise<void>
  setoresDisponiveis?: string[]
}

export function TarefaModal({
  open,
  onOpenChange,
  tarefaInicial,
  onSalvar,
  setoresDisponiveis = [
    'Administrativo',
    'Financeiro',
    'Comercial',
    'Cobrança',
    'Jurídico',
    'Operacional',
    'Pedagógico',
  ],
}: TarefaModalProps) {
  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [setor, setSetor] = useState('')
  const [responsavel, setResponsavel] = useState('')
  const [dataInicio, setDataInicio] = useState('')
  const [prazo, setPrazo] = useState('')
  const [status, setStatus] = useState<StatusTarefa>('pendente')
  const [itensChecklist, setItensChecklist] = useState<ItemChecklist[]>([])
  const [novoItemTexto, setNovoItemTexto] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [modoEdicaoId, setModoEdicaoId] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      if (tarefaInicial) {
        setModoEdicaoId(tarefaInicial.id)
        setTitulo(tarefaInicial.titulo || '')
        setDescricao(tarefaInicial.descricao || '')
        setSetor(tarefaInicial.setor || '')
        setResponsavel(tarefaInicial.responsavel || '')
        setDataInicio(tarefaInicial.data_inicio ? tarefaInicial.data_inicio.split('T')[0] : '')
        setPrazo(tarefaInicial.prazo ? tarefaInicial.prazo.split('T')[0] : '')
        setStatus(tarefaInicial.status || 'pendente')
        const items = Array.isArray(tarefaInicial.itens_checklist)
          ? tarefaInicial.itens_checklist
          : []
        setItensChecklist(
          items.map((it) => ({
            id: it.id || Math.random().toString(36).substring(2, 9),
            texto: it.texto || '',
            concluido: !!it.concluido,
          })),
        )
      } else {
        setModoEdicaoId(null)
        setTitulo('')
        setDescricao('')
        setSetor('')
        setResponsavel('')
        setDataInicio(new Date().toISOString().split('T')[0])
        setPrazo('')
        setStatus('pendente')
        setItensChecklist([])
      }
      setNovoItemTexto('')
      setSalvando(false)
    }
  }, [open, tarefaInicial])

  const handleAdicionarItemChecklist = () => {
    const textoLimpo = novoItemTexto.trim()
    if (!textoLimpo) return
    const novoItem: ItemChecklist = {
      id: Math.random().toString(36).substring(2, 9),
      texto: textoLimpo,
      concluido: false,
    }
    setItensChecklist((prev) => [...prev, novoItem])
    setNovoItemTexto('')
  }

  const handleToggleChecklist = (id: string) => {
    setItensChecklist((prev) =>
      prev.map((it) => (it.id === id ? { ...it, concluido: !it.concluido } : it)),
    )
  }

  const handleRemoverItemChecklist = (id: string) => {
    setItensChecklist((prev) => prev.filter((it) => it.id !== id))
  }

  // MUDANÇA 2: Ação "Duplicar Tarefa"
  // Título com sufixo " (Cópia)", copia descrição, setor, responsável e prazos,
  // mantém todos os itens do checklist resetados para pendente (concluido: false),
  // original permanece intacta e a cópia abre em modo edição/novo para ajustar antes de salvar.
  const handleDuplicar = () => {
    setModoEdicaoId(null) // Transforma em um novo registro ao salvar
    setTitulo((prev) => {
      const base = prev.trim() || 'Nova Tarefa'
      return base.endsWith(' (Cópia)') ? `${base} 2` : `${base} (Cópia)`
    })
    setStatus('pendente')
    setItensChecklist((prev) =>
      prev.map((it) => ({
        id: Math.random().toString(36).substring(2, 9),
        texto: it.texto,
        concluido: false, // Resetado para pendente conforme especificado
      })),
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!titulo.trim()) return

    setSalvando(true)
    try {
      const payload: TarefaInput = {
        titulo: titulo.trim(),
        descricao: descricao.trim() || undefined,
        setor: setor || undefined,
        responsavel: responsavel.trim() || undefined,
        data_inicio: dataInicio || undefined,
        prazo: prazo || undefined,
        status,
        itens_checklist: itensChecklist,
      }
      await onSalvar(payload)
      onOpenChange(false)
    } finally {
      setSalvando(false)
    }
  }

  const itensConcluidos = itensChecklist.filter((it) => it.concluido).length
  const totalItens = itensChecklist.length
  const progressoPercentual = totalItens > 0 ? Math.round((itensConcluidos / totalItens) * 100) : 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[#151821] border-[#222736] text-slate-100 p-6">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
              <CheckSquare className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-100">
                {modoEdicaoId ? 'Editar Tarefa com Checklist' : 'Nova Tarefa com Checklist'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Gerencie atividades operacionais, atribuições e itens de conferência.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {/* TÍTULO */}
          <div className="space-y-1.5">
            <Label htmlFor="tarefa-titulo" className="text-xs font-semibold text-slate-300">
              Título da Tarefa *
            </Label>
            <Input
              id="tarefa-titulo"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex: Conciliar fechamento de despesas e guias"
              required
              className="bg-[#0B0C11] border-[#222736] text-slate-100 focus:border-[#D4AF37] text-sm font-medium"
            />
          </div>

          {/* DESCRIÇÃO */}
          <div className="space-y-1.5">
            <Label htmlFor="tarefa-descricao" className="text-xs font-semibold text-slate-300">
              Descrição / Observações
            </Label>
            <Textarea
              id="tarefa-descricao"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Detalhes, passos ou instruções para a execução..."
              rows={3}
              className="bg-[#0B0C11] border-[#222736] text-slate-200 focus:border-[#D4AF37] text-xs resize-none"
            />
          </div>

          {/* SETOR, RESPONSÁVEL E STATUS */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-300 flex items-center gap-1">
                <Layers className="h-3 w-3 text-[#D4AF37]" />
                Setor
              </Label>
              <Select value={setor} onValueChange={setSetor}>
                <SelectTrigger className="bg-[#0B0C11] border-[#222736] text-slate-200 text-xs focus:border-[#D4AF37]">
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                  {setoresDisponiveis.map((s) => (
                    <SelectItem key={s} value={s} className="text-xs focus:bg-[#222736]">
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="tarefa-responsavel"
                className="text-xs font-semibold text-slate-300 flex items-center gap-1"
              >
                <User className="h-3 w-3 text-[#D4AF37]" />
                Responsável
              </Label>
              <Input
                id="tarefa-responsavel"
                value={responsavel}
                onChange={(e) => setResponsavel(e.target.value)}
                placeholder="Ex: João Silva"
                className="bg-[#0B0C11] border-[#222736] text-slate-200 text-xs focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-300 flex items-center gap-1">
                <Clock className="h-3 w-3 text-[#D4AF37]" />
                Status
              </Label>
              <Select value={status} onValueChange={(v) => setStatus(v as StatusTarefa)}>
                <SelectTrigger className="bg-[#0B0C11] border-[#222736] text-slate-200 text-xs focus:border-[#D4AF37]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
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
            </div>
          </div>

          {/* PRAZOS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label
                htmlFor="tarefa-inicio"
                className="text-xs font-semibold text-slate-300 flex items-center gap-1"
              >
                <Calendar className="h-3 w-3 text-[#D4AF37]" />
                Data de Início
              </Label>
              <Input
                id="tarefa-inicio"
                type="date"
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
                className="bg-[#0B0C11] border-[#222736] text-slate-200 text-xs focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="tarefa-prazo"
                className="text-xs font-semibold text-slate-300 flex items-center gap-1"
              >
                <Calendar className="h-3 w-3 text-rose-400" />
                Prazo Limite
              </Label>
              <Input
                id="tarefa-prazo"
                type="date"
                value={prazo}
                onChange={(e) => setPrazo(e.target.value)}
                className="bg-[#0B0C11] border-[#222736] text-slate-200 text-xs focus:border-[#D4AF37]"
              />
            </div>
          </div>

          {/* CHECKLIST */}
          <div className="space-y-2 pt-2 border-t border-[#222736]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-[#D4AF37]" />
                <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Checklist da Tarefa
                </span>
              </div>
              {totalItens > 0 && (
                <Badge
                  variant="outline"
                  className="bg-[#0B0C11] text-xs font-mono border-[#222736] text-slate-300"
                >
                  {itensConcluidos} / {totalItens} concluídos ({progressoPercentual}%)
                </Badge>
              )}
            </div>

            {/* BARRA DE PROGRESSO DO CHECKLIST */}
            {totalItens > 0 && (
              <div className="w-full bg-[#0B0C11] h-1.5 rounded-full overflow-hidden border border-[#222736]">
                <div
                  className="bg-[#D4AF37] h-full transition-all duration-300"
                  style={{ width: `${progressoPercentual}%` }}
                />
              </div>
            )}

            {/* ADICIONAR NOVO ITEM */}
            <div className="flex items-center gap-2 pt-1">
              <Input
                value={novoItemTexto}
                onChange={(e) => setNovoItemTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAdicionarItemChecklist()
                  }
                }}
                placeholder="Adicionar item ao checklist (pressione Enter)..."
                className="bg-[#0B0C11] border-[#222736] text-slate-200 text-xs focus:border-[#D4AF37]"
              />
              <Button
                type="button"
                size="sm"
                onClick={handleAdicionarItemChecklist}
                className="h-9 px-3 bg-[#222736] hover:bg-[#2b3145] text-slate-200 text-xs font-semibold gap-1 border border-[#32394d]"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar
              </Button>
            </div>

            {/* LISTA DE ITENS DO CHECKLIST */}
            <div className="space-y-1.5 max-h-48 overflow-y-auto pt-1 pr-1">
              {itensChecklist.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-2 text-center bg-[#0B0C11] rounded-lg border border-[#222736]/50">
                  Nenhum item adicionado ao checklist ainda.
                </p>
              ) : (
                itensChecklist.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between p-2 rounded-lg border transition-colors ${
                      item.concluido
                        ? 'bg-emerald-950/20 border-emerald-900/30 text-slate-400'
                        : 'bg-[#0B0C11] border-[#222736] text-slate-200'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 flex-1 cursor-pointer select-none">
                      <Checkbox
                        checked={item.concluido}
                        onCheckedChange={() => handleToggleChecklist(item.id)}
                        className="data-[state=checked]:bg-[#D4AF37] data-[state=checked]:border-[#D4AF37] border-slate-600"
                      />
                      <span
                        className={`text-xs ${
                          item.concluido ? 'line-through text-slate-500' : 'text-slate-200'
                        }`}
                      >
                        {item.texto}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoverItemChecklist(item.id)}
                      className="text-slate-500 hover:text-rose-400 p-1 transition-colors"
                      title="Remover item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* RODAPÉ DO MODAL: BOTÃO DUPLICAR TAREFA + CANCELAR / SALVAR */}
          <DialogFooter className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-4 border-t border-[#222736]">
            {/* MUDANÇA 2: Botão "Duplicar Tarefa" no tema escuro (#151821, borda fina) com dourado #D4AF37 */}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDuplicar}
                className="h-9 px-3.5 text-xs font-semibold bg-[#151821] hover:bg-[#1a1e2b] text-[#D4AF37] border border-[#D4AF37]/40 hover:border-[#D4AF37] transition-all gap-1.5 shadow-sm"
                title="Duplica a tarefa mantendo checklist pendente para nova execução"
              >
                <Copy className="h-3.5 w-3.5 text-[#D4AF37]" />
                Duplicar Tarefa
              </Button>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="h-9 text-xs text-slate-400 hover:text-slate-200 hover:bg-[#222736]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={salvando || !titulo.trim()}
                className="h-9 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold gap-1.5 shadow-sm"
              >
                {salvando ? (
                  <>
                    <Clock className="h-3.5 w-3.5 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    {modoEdicaoId ? 'Salvar Alterações' : 'Salvar Tarefa'}
                  </>
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
