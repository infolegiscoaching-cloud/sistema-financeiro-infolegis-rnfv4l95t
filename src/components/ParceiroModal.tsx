import { useState, useEffect, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Users,
  Percent,
  CheckCircle2,
  Layers,
  Sparkles,
  HelpCircle,
  Plus,
  Trash2,
} from 'lucide-react'
import { SETORES, type Setor, type ParceiroPrestacaoContas } from '@/types/financeiro'
import type { ParceiroInput } from '@/services/prestacaoContas'

export interface ParceiroModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  parceiroParaEditar?: ParceiroPrestacaoContas | null
  onSalvar: (dados: ParceiroInput) => Promise<void>
}

const SETORES_DISPONIVEIS: { id: Setor; nome: string; badge: string }[] = [
  { id: 'contabil', nome: 'Contábil', badge: 'bg-[#0F4C81] text-white' },
  { id: 'marketing', nome: 'Marketing', badge: 'bg-[#7C3AED] text-white' },
  {
    id: 'cursos_treinamentos',
    nome: 'Cursos e Treinamentos',
    badge: 'bg-[#EA580C] text-white',
  },
  {
    id: 'certificado_digital',
    nome: 'Certificado Digital',
    badge: 'bg-[#059669] text-white',
  },
]

export function ParceiroModal({
  open,
  onOpenChange,
  parceiroParaEditar,
  onSalvar,
}: ParceiroModalProps) {
  const [nome, setNome] = useState('')
  const [percentual, setPercentual] = useState('50')
  const [baseCalculo, setBaseCalculo] = useState<'lucro' | 'receita'>('lucro')
  const [setoresSelecionados, setSetoresSelecionados] = useState<Setor[]>(['contabil'])
  const [subsetoresSelecionados, setSubsetoresSelecionados] = useState<string[]>([])
  const [novoSubsetorTexto, setNovoSubsetorTexto] = useState('')
  const [observacao, setObservacao] = useState('')
  const [ativo, setAtivo] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  // Resetar / preencher formulário
  useEffect(() => {
    if (open) {
      setErro(null)
      if (parceiroParaEditar) {
        setNome(parceiroParaEditar.nome || '')
        setPercentual(String(parceiroParaEditar.percentual ?? 50))
        setBaseCalculo(parceiroParaEditar.base_calculo || 'lucro')
        setSetoresSelecionados((parceiroParaEditar.setores as Setor[]) || ['contabil'])
        setSubsetoresSelecionados(parceiroParaEditar.subsetores || [])
        setObservacao(parceiroParaEditar.observacao || '')
        setAtivo(parceiroParaEditar.ativo !== false)
      } else {
        setNome('')
        setPercentual('50')
        setBaseCalculo('lucro')
        setSetoresSelecionados(['contabil'])
        setSubsetoresSelecionados([])
        setObservacao('')
        setAtivo(true)
      }
      setNovoSubsetorTexto('')
    }
  }, [open, parceiroParaEditar])

  // Lista de subsetores sugeridos conforme os setores selecionados
  const subsetoresSugeridos = useMemo(() => {
    const todos = new Set<string>()
    setoresSelecionados.forEach((s) => {
      const info = SETORES[s]
      if (info?.subdivisoes) {
        info.subdivisoes.forEach((sub) => todos.add(sub))
      }
    })
    return Array.from(todos)
  }, [setoresSelecionados])

  const toggleSetor = (setorId: Setor) => {
    setSetoresSelecionados((prev) => {
      if (prev.includes(setorId)) {
        if (prev.length === 1) return prev // manter pelo menos um
        return prev.filter((s) => s !== setorId)
      } else {
        return [...prev, setorId]
      }
    })
  }

  const toggleSubsetor = (sub: string) => {
    setSubsetoresSelecionados((prev) => {
      if (prev.includes(sub)) {
        return prev.filter((s) => s !== sub)
      } else {
        return [...prev, sub]
      }
    })
  }

  const handleAdicionarSubsetorCustom = () => {
    const texto = novoSubsetorTexto.trim()
    if (!texto) return
    if (!subsetoresSelecionados.includes(texto)) {
      setSubsetoresSelecionados((prev) => [...prev, texto])
    }
    setNovoSubsetorTexto('')
  }

  const handleRemoverSubsetor = (sub: string) => {
    setSubsetoresSelecionados((prev) => prev.filter((s) => s !== sub))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErro(null)

    if (!nome.trim()) {
      setErro('O nome do parceiro é obrigatório.')
      return
    }

    const percNum = parseFloat(percentual.replace(',', '.'))
    if (isNaN(percNum) || percNum < 0 || percNum > 100) {
      setErro('Informe um percentual válido entre 0% e 100%.')
      return
    }

    if (setoresSelecionados.length === 0) {
      setErro('Selecione ao menos um setor para o cálculo do parceiro.')
      return
    }

    setSalvando(true)
    try {
      await onSalvar({
        nome: nome.trim(),
        percentual: percNum,
        base_calculo: baseCalculo,
        setores: setoresSelecionados,
        subsetores: subsetoresSelecionados,
        ativo,
        observacao: observacao.trim(),
      })
      onOpenChange(false)
    } catch (err) {
      console.error('Erro ao salvar parceiro:', err)
      setErro(err instanceof Error ? err.message : 'Não foi possível salvar o parceiro.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81]">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-800">
                {parceiroParaEditar ? 'Editar Parceiro' : 'Novo Parceiro para Repasse'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Configure as regras de repasse, percentuais e fontes de apuração do parceiro.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {erro && (
            <div className="p-3 text-xs bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">
              {erro}
            </div>
          )}

          {/* Nome e Percentual */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Nome do Parceiro <span className="text-rose-500">*</span>
              </Label>
              <Input
                placeholder="Ex: Adão, Jael, Consultoria XYZ"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                className="h-9 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Percentual (%) <span className="text-rose-500">*</span>
              </Label>
              <div className="relative">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  placeholder="50"
                  value={percentual}
                  onChange={(e) => setPercentual(e.target.value)}
                  required
                  className="h-9 text-sm pr-7"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  %
                </span>
              </div>
            </div>
          </div>

          {/* Base de Cálculo */}
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Base de Cálculo do Repasse
              </Label>
              <Badge variant="outline" className="text-[10px] bg-white font-medium">
                {baseCalculo === 'lucro' ? 'Lucro Líquido' : 'Receita Bruta Total'}
              </Badge>
            </div>

            <RadioGroup
              value={baseCalculo}
              onValueChange={(val) => setBaseCalculo(val as 'lucro' | 'receita')}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1"
            >
              <div
                onClick={() => setBaseCalculo('lucro')}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                  baseCalculo === 'lucro'
                    ? 'border-[#0F4C81] bg-white shadow-sm ring-1 ring-[#0F4C81]'
                    : 'border-slate-200 bg-white/50 hover:bg-white'
                }`}
              >
                <RadioGroupItem value="lucro" id="base-lucro" className="mt-0.5" />
                <div className="space-y-1">
                  <label
                    htmlFor="base-lucro"
                    className="text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    Lucro (Receitas − Despesas)
                  </label>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    Soma as receitas dos setores vinculados, subtrai as despesas desses setores e
                    aplica o percentual sobre o lucro apurado.
                  </p>
                </div>
              </div>

              <div
                onClick={() => setBaseCalculo('receita')}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                  baseCalculo === 'receita'
                    ? 'border-[#0F4C81] bg-white shadow-sm ring-1 ring-[#0F4C81]'
                    : 'border-slate-200 bg-white/50 hover:bg-white'
                }`}
              >
                <RadioGroupItem value="receita" id="base-receita" className="mt-0.5" />
                <div className="space-y-1">
                  <label
                    htmlFor="base-receita"
                    className="text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    Receita Total (Sem Despesas)
                  </label>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    Aplica o percentual direto sobre o total de receitas dos setores/origens
                    vinculados. Despesas são totalmente ignoradas no cálculo.
                  </p>
                </div>
              </div>
            </RadioGroup>
          </div>

          {/* Setores Vinculados */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold text-slate-800">
                Setores que Entram no Cálculo <span className="text-rose-500">*</span>
              </Label>
              <span className="text-[11px] text-slate-400">Marque ao menos 1 setor</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SETORES_DISPONIVEIS.map((s) => {
                const isSelected = setoresSelecionados.includes(s.id)
                return (
                  <div
                    key={s.id}
                    onClick={() => toggleSetor(s.id)}
                    className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[#0F4C81]/40 bg-blue-50/50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleSetor(s.id)}
                      id={`setor-${s.id}`}
                    />
                    <label
                      htmlFor={`setor-${s.id}`}
                      className="text-xs font-semibold text-slate-700 cursor-pointer flex-1"
                    >
                      {s.nome}
                    </label>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Origem / Subsetor Restrito */}
          <div className="space-y-2 pt-1 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-bold text-slate-800">
                  Restringir a Origens / Subsetores Específicos
                </Label>
                <p className="text-[11px] text-slate-500">
                  Opcional. Deixe vazio para considerar todo o faturamento dos setores marcados.
                  Ex.: para a Jael, restrinja apenas ao "Curso de Inglês".
                </p>
              </div>
            </div>

            {/* Chips de sugestões disponíveis */}
            {subsetoresSugeridos.length > 0 && (
              <div className="space-y-1">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">
                  Sugestões dos setores selecionados:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {subsetoresSugeridos.map((sub) => {
                    const ativoChip = subsetoresSelecionados.includes(sub)
                    return (
                      <button
                        type="button"
                        key={sub}
                        onClick={() => toggleSubsetor(sub)}
                        className={`text-xs px-2.5 py-1 rounded-full border transition-all ${
                          ativoChip
                            ? 'bg-[#0F4C81] text-white border-[#0F4C81] font-semibold'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {ativoChip ? `✓ ${sub}` : `+ ${sub}`}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Inclusão de subsetor customizado */}
            <div className="flex gap-2 pt-1">
              <Input
                placeholder="Digitar outro subsetor ou origem..."
                value={novoSubsetorTexto}
                onChange={(e) => setNovoSubsetorTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAdicionarSubsetorCustom()
                  }
                }}
                className="h-8 text-xs flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAdicionarSubsetorCustom}
                disabled={!novoSubsetorTexto.trim()}
                className="h-8 text-xs gap-1"
              >
                <Plus className="h-3 w-3" />
                Adicionar
              </Button>
            </div>

            {/* Lista dos subsetores selecionados */}
            {subsetoresSelecionados.length > 0 && (
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-600 block">
                  Subsetores/origens ativos no cálculo ({subsetoresSelecionados.length}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {subsetoresSelecionados.map((sub) => (
                    <Badge
                      key={sub}
                      variant="secondary"
                      className="text-xs bg-white text-slate-700 border border-slate-300 pl-2.5 pr-1 py-0.5 flex items-center gap-1"
                    >
                      <span>{sub}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoverSubsetor(sub)}
                        className="text-slate-400 hover:text-rose-600 p-0.5 rounded"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Observações */}
          <div className="space-y-1.5 pt-1">
            <Label className="text-xs font-semibold text-slate-700">Observações Internas</Label>
            <Textarea
              placeholder="Anotações sobre o contrato, vigência ou detalhes do repasse..."
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              rows={2}
              className="text-xs resize-none"
            />
          </div>

          <DialogFooter className="pt-2 border-t border-slate-100 flex items-center justify-between sm:justify-between">
            <div className="flex items-center gap-2">
              <Checkbox
                checked={ativo}
                onCheckedChange={(c) => setAtivo(c === true)}
                id="parceiro-ativo"
              />
              <label htmlFor="parceiro-ativo" className="text-xs text-slate-600 cursor-pointer">
                Parceiro ativo
              </label>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={salvando}
                className="h-9 text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={salvando}
                className="h-9 text-xs bg-[#0F4C81] hover:bg-[#0c3c66] text-white"
              >
                {salvando
                  ? 'Salvando...'
                  : parceiroParaEditar
                    ? 'Salvar Alterações'
                    : 'Criar Parceiro'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
