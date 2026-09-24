import { useState, useMemo, useRef, useEffect } from 'react'
import { Filter, Check, ChevronDown, X, Layers, Search, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { SetorInfo } from '@/types/financeiro'

export interface FiltroSetorSubsetorValue {
  setores: string[] // IDs dos setores selecionados (vazio = todos)
  subsetores: string[] // Nomes dos subsetores/origens selecionados (vazio = todos)
}

export interface FiltroSetorSubsetorPopoverProps {
  setoresDisponiveis: SetorInfo[]
  obterSubdivisoesDoSetor: (setorId: string) => string[]
  obterNomeSetor: (setorId: string) => string
  obterCorSetor?: (setorId: string) => { cor: string; corBg: string; corBadge: string }
  origensLançamentosExtras?: string[] // Subsetores encontrados nos lançamentos reais para não faltar nenhuma origem
  valor: FiltroSetorSubsetorValue
  onChange: (novoValor: FiltroSetorSubsetorValue) => void
  disabled?: boolean
}

export function FiltroSetorSubsetorPopover({
  setoresDisponiveis,
  obterSubdivisoesDoSetor,
  obterNomeSetor,
  origensLançamentosExtras = [],
  valor,
  onChange,
  disabled = false,
}: FiltroSetorSubsetorPopoverProps) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')

  // Estado temporário (draft) para confirmação via botão ou cancelamento ao fechar
  const [tempSetores, setTempSetores] = useState<string[]>(valor.setores)
  const [tempSubsetores, setTempSubsetores] = useState<string[]>(valor.subsetores)

  // Ao abrir o Popover, sincronizar estado temporário com o valor atual
  useEffect(() => {
    if (aberto) {
      setTempSetores(valor.setores)
      setTempSubsetores(valor.subsetores)
      setBusca('')
    }
  }, [aberto, valor])

  // Mapear setores e suas subdivisões
  const dadosSetoresComSubdivisoes = useMemo(() => {
    return setoresDisponiveis.map((s) => {
      const subdivisoesCadastradas = obterSubdivisoesDoSetor(s.id) || []
      // Mesclar eventuais origens encontradas nos lançamentos deste setor
      const todasSub = Array.from(new Set([...subdivisoesCadastradas]))
      return {
        id: s.id,
        nome: s.nome || obterNomeSetor(s.id) || s.id,
        cor: s.cor,
        corBg: s.corBg,
        corBadge: s.corBadge,
        subdivisoes: todasSub,
      }
    })
  }, [setoresDisponiveis, obterSubdivisoesDoSetor, obterNomeSetor])

  // Subsetores disponíveis conforme os setores temporariamente selecionados:
  // Se nenhum setor selecionado, exibe subsetores de todos os setores ativos
  const subsetoresElegiveis = useMemo(() => {
    const setoresBase =
      tempSetores.length > 0
        ? dadosSetoresComSubdivisoes.filter((s) => tempSetores.includes(s.id))
        : dadosSetoresComSubdivisoes

    const mapa = new Map<string, { nome: string; setorNome: string; setorId: string }>()

    for (const s of setoresBase) {
      for (const sub of s.subdivisoes) {
        const chaveNorm = sub.trim().toLowerCase()
        if (!mapa.has(chaveNorm)) {
          mapa.set(chaveNorm, {
            nome: sub.trim(),
            setorNome: s.nome,
            setorId: s.id,
          })
        }
      }
    }

    // Se houver origens nos lançamentos que batem com esses setores
    for (const extra of origensLançamentosExtras) {
      const extraTrim = (extra || '').trim()
      if (extraTrim) {
        const chaveNorm = extraTrim.toLowerCase()
        if (!mapa.has(chaveNorm)) {
          mapa.set(chaveNorm, {
            nome: extraTrim,
            setorNome: 'Outras Origens',
            setorId: 'outras',
          })
        }
      }
    }

    return Array.from(mapa.values())
  }, [tempSetores, dadosSetoresComSubdivisoes, origensLançamentosExtras])

  // Filtro de busca na lista de setores e subsetores
  const buscaNorm = busca.trim().toLowerCase()

  const setoresFiltradosPorBusca = useMemo(() => {
    if (!buscaNorm) return dadosSetoresComSubdivisoes
    return dadosSetoresComSubdivisoes.filter((s) => s.nome.toLowerCase().includes(buscaNorm))
  }, [dadosSetoresComSubdivisoes, buscaNorm])

  const subsetoresFiltradosPorBusca = useMemo(() => {
    if (!buscaNorm) return subsetoresElegiveis
    return subsetoresElegiveis.filter(
      (sub) =>
        sub.nome.toLowerCase().includes(buscaNorm) ||
        sub.setorNome.toLowerCase().includes(buscaNorm),
    )
  }, [subsetoresElegiveis, buscaNorm])

  // Handlers
  const toggleSetor = (setorId: string) => {
    setTempSetores((prev) => {
      const jaExiste = prev.includes(setorId)
      let novos: string[]
      if (jaExiste) {
        novos = prev.filter((id) => id !== setorId)
      } else {
        novos = [...prev, setorId]
      }

      // Ao desmarcar um setor, opcionalmente removemos subsetores que pertenciam exclusivamente a ele
      if (jaExiste && novos.length > 0) {
        const dadosDesmarcado = dadosSetoresComSubdivisoes.find((s) => s.id === setorId)
        if (dadosDesmarcado) {
          const subsDesmarcado = dadosDesmarcado.subdivisoes.map((x) => x.toLowerCase())
          // Verifica se outro setor ainda selecionado possui essa mesma subdivisão
          const outrosSelecionados = dadosSetoresComSubdivisoes.filter((s) => novos.includes(s.id))
          const subsAindaValidos = new Set(
            outrosSelecionados.flatMap((s) => s.subdivisoes.map((x) => x.toLowerCase())),
          )

          setTempSubsetores((atuais) =>
            atuais.filter((item) => {
              const itemNorm = item.toLowerCase()
              if (!subsDesmarcado.includes(itemNorm)) return true
              return subsAindaValidos.has(itemNorm)
            }),
          )
        }
      }

      return novos
    })
  }

  const selecionarTodosSetores = () => {
    // Vazio significa "todos"
    setTempSetores([])
  }

  const toggleSubsetor = (subNome: string) => {
    setTempSubsetores((prev) => {
      const subNorm = subNome.trim().toLowerCase()
      const existe = prev.some((s) => s.trim().toLowerCase() === subNorm)
      if (existe) {
        return prev.filter((s) => s.trim().toLowerCase() !== subNorm)
      } else {
        return [...prev, subNome.trim()]
      }
    })
  }

  const limparSubsetores = () => {
    setTempSubsetores([])
  }

  const limparTudo = () => {
    setTempSetores([])
    setTempSubsetores([])
  }

  const handleAplicar = () => {
    onChange({
      setores: tempSetores,
      subsetores: tempSubsetores,
    })
    setAberto(false)
  }

  // Quantidade de filtros ativos
  const totalFiltrosAtivos = valor.setores.length + valor.subsetores.length

  // Rótulo do botão acionador
  const labelBotao = useMemo(() => {
    if (valor.setores.length === 0 && valor.subsetores.length === 0) {
      return 'Todos os Setores e Subsetores'
    }

    const partes: string[] = []
    if (valor.setores.length > 0) {
      if (valor.setores.length === 1) {
        partes.push(obterNomeSetor(valor.setores[0]))
      } else {
        partes.push(`${valor.setores.length} setores`)
      }
    }

    if (valor.subsetores.length > 0) {
      if (valor.subsetores.length === 1) {
        partes.push(valor.subsetores[0])
      } else {
        partes.push(`${valor.subsetores.length} origens`)
      }
    }

    return partes.join(' • ')
  }, [valor, obterNomeSetor])

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            'h-9 px-3 text-xs font-semibold gap-2 border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs transition-all',
            totalFiltrosAtivos > 0 &&
              'border-[#0F4C81]/50 bg-blue-50/50 text-[#0F4C81] ring-1 ring-[#0F4C81]/20 font-bold',
          )}
          title="Filtrar apuração por Setor e Subsetor"
        >
          <Filter
            className={cn(
              'h-3.5 w-3.5',
              totalFiltrosAtivos > 0 ? 'text-[#0F4C81]' : 'text-slate-500',
            )}
          />
          <span className="truncate max-w-[200px] sm:max-w-[260px]">{labelBotao}</span>

          {totalFiltrosAtivos > 0 && (
            <Badge
              variant="secondary"
              className="h-4 px-1 text-[10px] font-bold bg-[#0F4C81] text-white rounded-full leading-none shrink-0"
            >
              {totalFiltrosAtivos}
            </Badge>
          )}

          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform duration-200',
              aberto && 'rotate-180',
            )}
          />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-[340px] sm:w-[420px] p-0 bg-white border-slate-200 shadow-xl rounded-xl z-50 text-slate-800"
      >
        {/* Cabeçalho do Popover */}
        <div className="p-3.5 border-b border-slate-100 bg-slate-50/70 rounded-t-xl flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-800 leading-none">
                Filtrar Setores e Subsetores
              </h4>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Cruza receitas e despesas vinculadas a cada divisão
              </p>
            </div>
          </div>

          {(tempSetores.length > 0 || tempSubsetores.length > 0) && (
            <button
              type="button"
              onClick={limparTudo}
              className="text-[11px] text-rose-600 hover:text-rose-700 hover:underline font-semibold flex items-center gap-1"
            >
              <RotateCcw className="h-3 w-3" />
              Limpar
            </button>
          )}
        </div>

        {/* Campo de Busca Rápida */}
        <div className="p-3 border-b border-slate-100">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar setor ou subsetor/origem..."
              className="h-8 text-xs pl-8 pr-7 bg-slate-50/70 border-slate-200 focus:bg-white"
            />
            {busca && (
              <button
                type="button"
                onClick={() => setBusca('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Corpo com Duas Seções: 1. Setores, 2. Subsetores/Origens */}
        <div className="p-3 space-y-4 max-h-[360px] overflow-y-auto">
          {/* SEÇÃO 1: SETORES */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                1. Setores
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selecionarTodosSetores}
                  className={cn(
                    'text-[10px] font-medium transition-colors',
                    tempSetores.length === 0
                      ? 'text-[#0F4C81] font-bold underline'
                      : 'text-slate-500 hover:text-slate-800',
                  )}
                >
                  Todos ({dadosSetoresComSubdivisoes.length})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {setoresFiltradosPorBusca.length === 0 ? (
                <span className="text-xs text-slate-400 italic col-span-2 py-1">
                  Nenhum setor corresponde à busca.
                </span>
              ) : (
                setoresFiltradosPorBusca.map((s) => {
                  const marcado = tempSetores.includes(s.id)
                  return (
                    <label
                      key={s.id}
                      onClick={() => toggleSetor(s.id)}
                      className={cn(
                        'flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer select-none transition-all',
                        marcado
                          ? 'border-[#0F4C81]/40 bg-blue-50/50 text-[#0F4C81] font-semibold shadow-2xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700',
                      )}
                    >
                      <Checkbox
                        checked={marcado}
                        onCheckedChange={() => toggleSetor(s.id)}
                        onClick={(e) => e.stopPropagation()}
                        id={`filtro-setor-${s.id}`}
                        className="h-3.5 w-3.5"
                      />
                      <span className="truncate flex-1" title={s.nome}>
                        {s.nome}
                      </span>
                    </label>
                  )
                })
              )}
            </div>
            {tempSetores.length === 0 && (
              <p className="text-[10px] text-slate-400 italic">
                Nenhum setor marcado isoladamente — todos os setores ativos são incluídos na
                apuração.
              </p>
            )}
          </div>

          {/* SEÇÃO 2: SUBSETORES / ORIGENS */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  2. Subsetores & Origens
                </span>
                <span className="text-[10px] text-slate-400 block">
                  {tempSetores.length > 0
                    ? `Restritos aos ${tempSetores.length} setor(es) marcado(s)`
                    : 'De todos os setores cadastrados'}
                </span>
              </div>

              {tempSubsetores.length > 0 ? (
                <button
                  type="button"
                  onClick={limparSubsetores}
                  className="text-[10px] text-rose-600 hover:underline font-medium"
                >
                  Limpar ({tempSubsetores.length})
                </button>
              ) : (
                <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                  Todos inclusos
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {subsetoresFiltradosPorBusca.length === 0 ? (
                <span className="text-xs text-slate-400 italic py-1">
                  Nenhum subsetor disponível para o filtro atual.
                </span>
              ) : (
                subsetoresFiltradosPorBusca.map((item) => {
                  const subNorm = item.nome.trim().toLowerCase()
                  const ativo = tempSubsetores.some((s) => s.trim().toLowerCase() === subNorm)

                  return (
                    <button
                      key={`${item.setorId}-${item.nome}`}
                      type="button"
                      onClick={() => toggleSubsetor(item.nome)}
                      className={cn(
                        'text-xs px-2.5 py-1 rounded-full border transition-all flex items-center gap-1.5 text-left',
                        ativo
                          ? 'bg-[#0F4C81] text-white border-[#0F4C81] font-semibold shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50',
                      )}
                      title={`Pertence a: ${item.setorNome}`}
                    >
                      <span className="truncate max-w-[170px]">{item.nome}</span>
                      {ativo ? (
                        <Check className="h-3 w-3 shrink-0 text-white" />
                      ) : (
                        <span className="text-[9px] text-slate-400 uppercase font-medium">
                          {item.setorNome.slice(0, 3)}
                        </span>
                      )}
                    </button>
                  )
                })
              )}
            </div>

            {tempSubsetores.length === 0 && (
              <p className="text-[10px] text-slate-400 italic">
                Sem seleção específica de subsetores — todas as origens/subdivisões dos setores
                selecionados entram no cálculo.
              </p>
            )}
          </div>
        </div>

        {/* Rodapé com Botões de Ação */}
        <div className="p-3 bg-slate-50 border-t border-slate-100 rounded-b-xl flex items-center justify-between">
          <div className="text-[11px] text-slate-500">
            {tempSetores.length === 0 && tempSubsetores.length === 0 ? (
              <span>Visualizando tudo</span>
            ) : (
              <span>
                {tempSetores.length > 0 && `${tempSetores.length} setor(es)`}
                {tempSetores.length > 0 && tempSubsetores.length > 0 && ' • '}
                {tempSubsetores.length > 0 && `${tempSubsetores.length} subsetor(es)`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setAberto(false)}
              className="h-8 text-xs text-slate-600 hover:bg-slate-200/60"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleAplicar}
              className="h-8 text-xs bg-[#0F4C81] hover:bg-[#0c3c66] text-white font-semibold px-3.5 shadow-sm gap-1.5"
            >
              <Check className="h-3.5 w-3.5" />
              Aplicar Filtros
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
