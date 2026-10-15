import { useState, useEffect, useRef } from 'react'
import {
  buscarCadastrosPorNome,
  type SugestaoCadastroPessoa,
} from '@/services/buscaCadastrosRecibo'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Loader2, User, Building, GraduationCap, MapPin, Check } from 'lucide-react'

interface AutocompleteNomeReciboProps {
  valor: string
  onChangeValor: (val: string) => void
  onSelectCadastro: (sugestao: SugestaoCadastroPessoa) => void
  disabled?: boolean
  required?: boolean
  placeholder?: string
}

export function AutocompleteNomeRecibo({
  valor,
  onChangeValor,
  onSelectCadastro,
  disabled = false,
  required = false,
  placeholder = 'Ex.: João da Silva, Delta Consultoria Ltda...',
}: AutocompleteNomeReciboProps) {
  const [sugestoes, setSugestoes] = useState<SugestaoCadastroPessoa[]>([])
  const [carregando, setCarregando] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [itemAtivoIndex, setItemAtivoIndex] = useState(-1)

  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ignorarProximaBuscaRef = useRef(false)

  // Dispara busca com debounce ao digitar
  useEffect(() => {
    if (ignorarProximaBuscaRef.current) {
      ignorarProximaBuscaRef.current = false
      return
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }

    const termo = valor.trim()
    if (termo.length < 2) {
      setSugestoes([])
      setAberto(false)
      setItemAtivoIndex(-1)
      setCarregando(false)
      return
    }

    setCarregando(true)
    debounceTimerRef.current = setTimeout(async () => {
      try {
        const resultados = await buscarCadastrosPorNome(termo)
        setSugestoes(resultados)
        setAberto(resultados.length > 0)
        setItemAtivoIndex(-1)
      } catch (err) {
        console.error('Erro no autocomplete de recibos:', err)
        setSugestoes([])
      } finally {
        setCarregando(false)
      }
    }, 280)

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
    }
  }, [valor])

  // Fecha dropdown ao clicar fora
  useEffect(() => {
    const handleClickFora = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setAberto(false)
      }
    }
    document.addEventListener('mousedown', handleClickFora)
    return () => document.removeEventListener('mousedown', handleClickFora)
  }, [])

  const selecionarOpcao = (sug: SugestaoCadastroPessoa) => {
    ignorarProximaBuscaRef.current = true
    onChangeValor(sug.nome)
    onSelectCadastro(sug)
    setAberto(false)
    setSugestoes([])
    setItemAtivoIndex(-1)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setAberto(false)
      return
    }

    if (!aberto || sugestoes.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setItemAtivoIndex((prev) => (prev < sugestoes.length - 1 ? prev + 1 : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setItemAtivoIndex((prev) => (prev > 0 ? prev - 1 : sugestoes.length - 1))
    } else if (e.key === 'Enter') {
      if (itemAtivoIndex >= 0 && itemAtivoIndex < sugestoes.length) {
        e.preventDefault()
        selecionarOpcao(sugestoes[itemAtivoIndex])
      }
    }
  }

  const renderIconeOrigem = (origem: SugestaoCadastroPessoa['origem']) => {
    switch (origem) {
      case 'cliente':
        return <Building className="h-3.5 w-3.5 text-sky-400 shrink-0" />
      case 'fornecedor':
        return <User className="h-3.5 w-3.5 text-amber-400 shrink-0" />
      case 'aluno':
        return <GraduationCap className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
    }
  }

  const renderBadgeOrigem = (origem: SugestaoCadastroPessoa['origem']) => {
    switch (origem) {
      case 'cliente':
        return (
          <Badge
            variant="outline"
            className="text-[9px] uppercase px-1.5 py-0 bg-sky-500/10 text-sky-300 border-sky-500/30 font-medium"
          >
            Cliente
          </Badge>
        )
      case 'fornecedor':
        return (
          <Badge
            variant="outline"
            className="text-[9px] uppercase px-1.5 py-0 bg-amber-500/10 text-amber-300 border-amber-500/30 font-medium"
          >
            Fornecedor
          </Badge>
        )
      case 'aluno':
        return (
          <Badge
            variant="outline"
            className="text-[9px] uppercase px-1.5 py-0 bg-emerald-500/10 text-emerald-300 border-emerald-500/30 font-medium"
          >
            Aluno
          </Badge>
        )
    }
  }

  return (
    <div ref={containerRef} className="space-y-1.5 relative">
      <Label htmlFor="nome_pessoa" className="text-xs font-semibold text-slate-200">
        Nome da Pessoa ou Empresa *
      </Label>

      <div className="relative">
        <Input
          ref={inputRef}
          id="nome_pessoa"
          placeholder={placeholder}
          value={valor}
          onChange={(e) => onChangeValor(e.target.value)}
          onFocus={() => {
            if (sugestoes.length > 0) setAberto(true)
          }}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          required={required}
          autoComplete="off"
          className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] pr-8 text-xs h-9"
        />

        {carregando && (
          <div className="absolute right-2.5 top-2.5 text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-[#D4AF37]" />
          </div>
        )}
      </div>

      {/* Lista Suspensa (Dropdown de Sugestões com visual escuro grafite e dourado) */}
      {aberto && sugestoes.length > 0 && (
        <div
          role="listbox"
          className="absolute z-50 left-0 right-0 top-full mt-1 bg-[#0B0C11] border border-[#222736] rounded-lg shadow-2xl max-h-64 overflow-y-auto divide-y divide-[#1e2330] animate-in fade-in-50 duration-150"
        >
          <div className="px-3 py-1.5 bg-[#151821] text-[10px] font-semibold text-slate-400 flex items-center justify-between border-b border-[#222736]">
            <span>Cadastros correspondentes ({sugestoes.length})</span>
            <span className="text-[9.5px] text-slate-500">Pressione Enter ou clique</span>
          </div>

          {sugestoes.map((sug, idx) => {
            const isHovered = idx === itemAtivoIndex
            return (
              <button
                key={sug.id}
                type="button"
                onClick={() => selecionarOpcao(sug)}
                onMouseEnter={() => setItemAtivoIndex(idx)}
                className={`w-full text-left px-3 py-2.5 transition-colors flex flex-col gap-1 ${
                  isHovered
                    ? 'bg-[#151821] border-l-2 border-l-[#D4AF37] text-slate-100'
                    : 'text-slate-200 hover:bg-[#151821]/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {renderIconeOrigem(sug.origem)}
                    <span className="font-semibold text-xs text-slate-100 truncate">
                      {sug.nomeExibicao}
                    </span>
                  </div>
                  <div className="shrink-0 flex items-center gap-1">
                    {renderBadgeOrigem(sug.origem)}
                    {isHovered && <Check className="h-3 w-3 text-[#D4AF37]" />}
                  </div>
                </div>

                {/* Linha com Documento e Endereço */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400 pl-5">
                  {sug.documento && (
                    <span className="font-mono text-[10.5px] text-slate-300">
                      CPF/CNPJ: <strong className="text-slate-200">{sug.documento}</strong>
                    </span>
                  )}
                  {sug.enderecoFormatado && (
                    <span className="flex items-center gap-1 truncate max-w-[360px] text-slate-400">
                      <MapPin className="h-3 w-3 text-[#D4AF37]/80 shrink-0" />
                      <span className="truncate">{sug.enderecoFormatado}</span>
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
