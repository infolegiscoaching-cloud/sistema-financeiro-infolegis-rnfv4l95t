import { useState, useEffect, useMemo } from 'react'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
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
  X,
  ChevronDown,
} from 'lucide-react'
import { type Setor, type ParceiroPrestacaoContas } from '@/types/financeiro'
import type { ParceiroInput } from '@/services/prestacaoContas'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { formatarMensagemErroPt } from '@/lib/pocketbase/errors'

export interface ParceiroModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  parceiroParaEditar?: ParceiroPrestacaoContas | null
  onSalvar: (dados: ParceiroInput) => Promise<void>
}

export function ParceiroModal({
  open,
  onOpenChange,
  parceiroParaEditar,
  onSalvar,
}: ParceiroModalProps) {
  const { setores, setoresLista, obterSubdivisoesDoSetor, obterNomeSetor } = useConfiguracoes()
  const [nome, setNome] = useState('')
  const [percentual, setPercentual] = useState('50')
  const [baseCalculo, setBaseCalculo] = useState<'lucro' | 'receita'>('lucro')
  const [setoresSelecionados, setSetoresSelecionados] = useState<Setor[]>(['contabil'])
  const [subsetoresSelecionados, setSubsetoresSelecionados] = useState<string[]>([])
  const [novoSubsetorPorSetor, setNovoSubsetorPorSetor] = useState<Record<string, string>>({})
  const [observacao, setObservacao] = useState('')
  const [ativo, setAtivo] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  // Verificação se formulário foi alterado (isDirty)
  const isDirty = useMemo(() => {
    if (!open) return false
    if (!parceiroParaEditar) {
      return Boolean(
        nome.trim() ||
        percentual !== '50' ||
        baseCalculo !== 'lucro' ||
        setoresSelecionados.length !== 1 ||
        setoresSelecionados[0] !== 'contabil' ||
        subsetoresSelecionados.length > 0 ||
        observacao.trim() ||
        !ativo,
      )
    }

    const percOriginal = String(parceiroParaEditar.percentual ?? 50)
    const baseOriginal = parceiroParaEditar.base_calculo || 'lucro'
    const setoresOriginal = (parceiroParaEditar.setores as Setor[]) || ['contabil']
    const subOriginal = parceiroParaEditar.subsetores || []
    const obsOriginal = parceiroParaEditar.observacao || ''
    const ativoOriginal = parceiroParaEditar.ativo !== false

    const setoresMudaram =
      setoresSelecionados.length !== setoresOriginal.length ||
      !setoresSelecionados.every((s) => setoresOriginal.includes(s))

    const subMudaram =
      subsetoresSelecionados.length !== subOriginal.length ||
      !subsetoresSelecionados.every((s) => subOriginal.includes(s))

    return (
      nome.trim() !== (parceiroParaEditar.nome || '').trim() ||
      percentual !== percOriginal ||
      baseCalculo !== baseOriginal ||
      setoresMudaram ||
      subMudaram ||
      observacao.trim() !== obsOriginal.trim() ||
      ativo !== ativoOriginal
    )
  }, [
    open,
    parceiroParaEditar,
    nome,
    percentual,
    baseCalculo,
    setoresSelecionados,
    subsetoresSelecionados,
    observacao,
    ativo,
  ])

  const tentarFechar = () => {
    if (isDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      onOpenChange(false)
    }
  }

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
      setNovoSubsetorPorSetor({})
    }
  }, [open, parceiroParaEditar])
  const toggleSetor = (setorId: Setor) => {
    setSetoresSelecionados((prev) => {
      if (prev.includes(setorId)) {
        return prev.filter((s) => s !== setorId)
      } else {
        return [...prev, setorId]
      }
    })
  }

  const toggleSubsetor = (sub: string) => {
    setSubsetoresSelecionados((prev) => {
      const existe = prev.some((s) => s.toLowerCase() === sub.toLowerCase())
      if (existe) {
        return prev.filter((s) => s.toLowerCase() !== sub.toLowerCase())
      } else {
        return [...prev, sub]
      }
    })
  }

  const handleAdicionarSubsetorPorSetor = (setorId: string) => {
    const texto = (novoSubsetorPorSetor[setorId] || '').trim()
    if (!texto) return
    const existe = subsetoresSelecionados.some((s) => s.toLowerCase() === texto.toLowerCase())
    if (!existe) {
      setSubsetoresSelecionados((prev) => [...prev, texto])
    }
    setNovoSubsetorPorSetor((prev) => ({ ...prev, [setorId]: '' }))
  }

  const handleRemoverSubsetor = (sub: string) => {
    setSubsetoresSelecionados((prev) => prev.filter((s) => s.toLowerCase() !== sub.toLowerCase()))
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
      const msgAmigavel = formatarMensagemErroPt(
        err,
        parceiroParaEditar ? 'atualizar o parceiro' : 'cadastrar o parceiro',
      )
      setErro(
        msgAmigavel || (err instanceof Error ? err.message : 'Não foi possível salvar o parceiro.'),
      )
    } finally {
      setSalvando(false)
    }
  }

  return (
    <>
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          setConfirmarDescarteAberto(false)
          onOpenChange(false)
        }}
        onCancel={() => setConfirmarDescarteAberto(false)}
      />

      <Dialog
        open={open}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFechar()
          } else {
            onOpenChange(true)
          }
        }}
      >
        <DialogContent
          preventClose={isDirty}
          onCloseAttempt={tentarFechar}
          className="max-w-xl max-h-[90vh] overflow-y-auto bg-[#151821] border-[#222736] text-slate-100"
        >
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-100">
                  {parceiroParaEditar ? 'Editar Parceiro' : 'Novo Parceiro para Repasse'}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-400">
                  Configure as regras de repasse, percentuais e fontes de apuração do parceiro.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            {erro && (
              <div className="p-3 text-xs bg-rose-500/10 text-rose-300 border border-rose-500/30 rounded-lg">
                {erro}
              </div>
            )}

            {/* Nome e Percentual */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <Label className="text-xs font-semibold text-slate-300">
                  Nome do Parceiro <span className="text-rose-400">*</span>
                </Label>
                <Input
                  placeholder="Ex: Adão, Jael, Consultoria XYZ"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  required
                  className="h-9 text-sm bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37]"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-300">
                  Percentual (%) <span className="text-rose-400">*</span>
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
                    className="h-9 text-sm pr-7 bg-[#0B0C11] border-[#222736] text-slate-100 font-mono font-bold focus:border-[#D4AF37]"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    %
                  </span>
                </div>
              </div>
            </div>

            {/* Base de Cálculo */}
            <div className="space-y-2 rounded-xl border border-[#222736] bg-[#0B0C11] p-3.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Base de Cálculo do Repasse
                </Label>
                <Badge
                  variant="outline"
                  className="text-[10px] bg-[#151821] text-[#D4AF37] border-[#222736] font-medium"
                >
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
                      ? 'border-[#D4AF37] bg-[#151821] shadow-sm ring-1 ring-[#D4AF37]'
                      : 'border-[#222736] bg-[#151821]/40 hover:bg-[#151821]'
                  }`}
                >
                  <RadioGroupItem
                    value="lucro"
                    id="base-lucro"
                    className="mt-0.5 border-[#222736] text-[#D4AF37]"
                  />
                  <div className="space-y-1">
                    <label
                      htmlFor="base-lucro"
                      className="text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      Lucro (Receitas − Despesas)
                    </label>
                    <p className="text-[11px] text-slate-400 leading-tight">
                      Soma as receitas dos setores vinculados, subtrai as despesas desses setores e
                      aplica o percentual sobre o lucro apurado.
                    </p>
                  </div>
                </div>

                <div
                  onClick={() => setBaseCalculo('receita')}
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                    baseCalculo === 'receita'
                      ? 'border-[#D4AF37] bg-[#151821] shadow-sm ring-1 ring-[#D4AF37]'
                      : 'border-[#222736] bg-[#151821]/40 hover:bg-[#151821]'
                  }`}
                >
                  <RadioGroupItem
                    value="receita"
                    id="base-receita"
                    className="mt-0.5 border-[#222736] text-[#D4AF37]"
                  />
                  <div className="space-y-1">
                    <label
                      htmlFor="base-receita"
                      className="text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      Receita Total (Sem Despesas)
                    </label>
                    <p className="text-[11px] text-slate-400 leading-tight">
                      Aplica o percentual direto sobre o total de receitas dos setores/origens
                      vinculados. Despesas são totalmente ignoradas no cálculo.
                    </p>
                  </div>
                </div>
              </RadioGroup>
            </div>

            {/* Setores e Origens Vinculadas ao Cálculo */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs font-bold text-slate-200">
                    Setores que Entram no Cálculo <span className="text-rose-400">*</span>
                  </Label>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Marque os setores participantes. Dentro de cada setor marcado, você pode
                    restringir a origens específicas (ex.: Consultoria) ou deixar sem seleção de
                    origens para considerar <strong>todas as origens do setor</strong>.
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className="text-[11px] font-medium text-slate-300 bg-[#0B0C11] border-[#222736] shrink-0"
                >
                  {setoresSelecionados.length} setor(es) marcado(s)
                </Badge>
              </div>

              <div className="space-y-2.5">
                {setoresLista.map((s) => {
                  const isSelected = setoresSelecionados.includes(s.id)
                  const subdivisoesAtuais = obterSubdivisoesDoSetor(s.id)

                  // Origens padrão/dinâmicas deste setor que já estão selecionadas
                  const padroesSelecionados = subdivisoesAtuais.filter((padrao) =>
                    subsetoresSelecionados.some(
                      (sub) => sub.toLowerCase() === padrao.toLowerCase(),
                    ),
                  )

                  // Origens de outros setores para separar tags customizadas digitadas na hora
                  const outrasOrigensConhecidas = new Set<string>()
                  Object.entries(setores).forEach(([chave, info]) => {
                    if (chave !== s.id && info?.subdivisoes) {
                      info.subdivisoes.forEach((o) => outrasOrigensConhecidas.add(o.toLowerCase()))
                    }
                  })

                  // Origens customizadas atribuídas a este setor (não estão nas cadastradas de outros setores)
                  const customizadasDoSetor = subsetoresSelecionados.filter((sub) => {
                    const subLower = sub.toLowerCase()
                    const ehCadastradaDeste = subdivisoesAtuais.some(
                      (padrao) => padrao.toLowerCase() === subLower,
                    )
                    if (ehCadastradaDeste) return false
                    const ehCadastradaDeOutro = outrasOrigensConhecidas.has(subLower)
                    if (ehCadastradaDeOutro) return false
                    return true
                  })

                  const todasOrigensDesteSetorSelecionadas = [
                    ...padroesSelecionados,
                    ...customizadasDoSetor,
                  ]

                  return (
                    <div
                      key={s.id}
                      className={`rounded-xl border transition-all ${
                        isSelected
                          ? 'border-[#D4AF37]/40 bg-[#151821] shadow-sm'
                          : 'border-[#222736] bg-[#0B0C11]/50 hover:bg-[#0B0C11]'
                      }`}
                    >
                      {/* Cabeçalho do Setor (Checkbox para marcar/desmarcar) */}
                      <div
                        onClick={() => toggleSetor(s.id)}
                        className="flex items-center justify-between p-3 cursor-pointer select-none"
                      >
                        <div className="flex items-center gap-2.5">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleSetor(s.id)}
                            id={`setor-${s.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="border-[#222736] data-[state=checked]:bg-[#D4AF37] data-[state=checked]:text-slate-950"
                          />
                          <label
                            htmlFor={`setor-${s.id}`}
                            className="text-xs font-bold text-slate-200 cursor-pointer"
                          >
                            {s.nome}
                          </label>
                        </div>

                        <div className="flex items-center gap-2">
                          {isSelected ? (
                            todasOrigensDesteSetorSelecionadas.length === 0 ? (
                              <Badge
                                variant="outline"
                                className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-semibold"
                              >
                                Todas as origens inclusas
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-[10px] bg-amber-500/10 text-amber-300 border-amber-500/30 font-semibold"
                              >
                                Restrito a {todasOrigensDesteSetorSelecionadas.length} origem(ns)
                              </Badge>
                            )
                          ) : (
                            <span className="text-[10px] text-slate-500">Não incluso</span>
                          )}
                        </div>
                      </div>

                      {/* Subpainel de Origens/Subsetores quando o setor está marcado */}
                      {isSelected && (
                        <div className="px-3.5 pb-3.5 pt-1 border-t border-[#222736] space-y-2.5 bg-[#0B0C11] rounded-b-xl">
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Origens / Subsetores de {s.nome}:
                            </span>
                            <span className="text-[10px] text-slate-500 italic">
                              {todasOrigensDesteSetorSelecionadas.length === 0
                                ? 'Sem filtro específico (calcula 100% das origens deste setor)'
                                : 'Somente as origens selecionadas abaixo entram no cálculo'}
                            </span>
                          </div>

                          {/* Chips das origens padrão/dinâmicas com toggle */}
                          {subdivisoesAtuais.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {subdivisoesAtuais.map((origem) => {
                                const ativa = subsetoresSelecionados.some(
                                  (item) => item.toLowerCase() === origem.toLowerCase(),
                                )
                                return (
                                  <button
                                    type="button"
                                    key={origem}
                                    onClick={() => toggleSubsetor(origem)}
                                    className={`text-xs px-2.5 py-1 rounded-full border transition-all flex items-center gap-1.5 ${
                                      ativa
                                        ? 'bg-[#D4AF37] text-slate-950 border-[#D4AF37] font-bold shadow-xs'
                                        : 'bg-[#151821] text-slate-300 border-[#222736] hover:border-slate-500 hover:bg-[#1f2430]'
                                    }`}
                                    title={
                                      ativa
                                        ? 'Clique para remover do cálculo'
                                        : 'Clique para incluir no cálculo'
                                    }
                                  >
                                    <span>{origem}</span>
                                    {ativa ? (
                                      <X className="h-3 w-3 text-slate-950 hover:text-rose-900" />
                                    ) : (
                                      <Plus className="h-3 w-3 text-slate-400" />
                                    )}
                                  </button>
                                )
                              })}
                            </div>
                          )}

                          {/* Origens customizadas já adicionadas */}
                          {customizadasDoSetor.length > 0 && (
                            <div className="pt-1">
                              <span className="text-[10px] font-semibold text-slate-400 block mb-1">
                                Origens adicionais personalizadas:
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {customizadasDoSetor.map((cust) => (
                                  <Badge
                                    key={cust}
                                    variant="secondary"
                                    className="text-xs bg-amber-500/10 text-amber-300 border border-amber-500/30 pl-2.5 pr-1 py-0.5 flex items-center gap-1"
                                  >
                                    <span>{cust}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoverSubsetor(cust)}
                                      className="text-amber-300 hover:text-rose-300 hover:bg-amber-500/20 p-0.5 rounded transition-colors"
                                      title="Remover esta origem"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Input para adicionar nova origem ao setor */}
                          <div className="flex gap-2 pt-1">
                            <Input
                              placeholder={`Digitar nova origem para ${s.nome}...`}
                              value={novoSubsetorPorSetor[s.id] || ''}
                              onChange={(e) =>
                                setNovoSubsetorPorSetor((prev) => ({
                                  ...prev,
                                  [s.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  handleAdicionarSubsetorPorSetor(s.id)
                                }
                              }}
                              className="h-8 text-xs flex-1 bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37]"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleAdicionarSubsetorPorSetor(s.id)}
                              disabled={!(novoSubsetorPorSetor[s.id] || '').trim()}
                              className="h-8 text-xs gap-1 bg-[#151821] border-[#222736] hover:bg-[#1f2430] text-slate-200"
                            >
                              <Plus className="h-3 w-3" />
                              Adicionar Origem
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* Resumo consolidado de origens ativas em todos os setores */}
              {subsetoresSelecionados.length > 0 && (
                <div className="p-3 rounded-xl bg-[#0B0C11] border border-[#222736] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-300 block">
                      Origens ativas no cálculo ({subsetoresSelecionados.length}):
                    </span>
                    <button
                      type="button"
                      onClick={() => setSubsetoresSelecionados([])}
                      className="text-[10px] text-rose-400 hover:text-rose-300 underline font-medium"
                    >
                      Limpar todas (considerar todas as origens dos setores)
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {subsetoresSelecionados.map((sub) => (
                      <Badge
                        key={sub}
                        variant="secondary"
                        className="text-xs bg-[#151821] text-slate-200 border border-[#222736] pl-2.5 pr-1 py-0.5 flex items-center gap-1 shadow-2xs"
                      >
                        <span>{sub}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoverSubsetor(sub)}
                          className="text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 p-0.5 rounded transition-colors"
                          title="Remover"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Observações */}
            <div className="space-y-1.5 pt-1">
              <Label className="text-xs font-semibold text-slate-300">Observações Internas</Label>
              <Textarea
                placeholder="Anotações sobre o contrato, vigência ou detalhes do repasse..."
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                rows={2}
                className="text-xs resize-none bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37]"
              />
            </div>

            <DialogFooter className="pt-2 border-t border-[#222736] flex items-center justify-between sm:justify-between">
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={ativo}
                  onCheckedChange={(c) => setAtivo(c === true)}
                  id="parceiro-ativo"
                  className="border-[#222736] data-[state=checked]:bg-[#D4AF37] data-[state=checked]:text-slate-950"
                />
                <label htmlFor="parceiro-ativo" className="text-xs text-slate-300 cursor-pointer">
                  Parceiro ativo
                </label>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={tentarFechar}
                  disabled={salvando}
                  className="h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-300 hover:bg-[#11131B]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={salvando}
                  className="h-9 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold"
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
    </>
  )
}
