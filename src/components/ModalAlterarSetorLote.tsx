import React, { useState, useEffect, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { FolderTree, Loader2, Info } from 'lucide-react'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { CURSOS_OPCOES } from '@/types/financeiro'
import type { Setor } from '@/types/financeiro'

export interface ModalAlterarSetorLoteProps {
  open: boolean
  onClose: () => void
  onConfirmar: (dados: { setor: string; origem: string; curso?: string }) => Promise<void>
  quantidadeContas: number
  carregando?: boolean
}

export const ModalAlterarSetorLote: React.FC<ModalAlterarSetorLoteProps> = ({
  open,
  onClose,
  onConfirmar,
  quantidadeContas,
  carregando = false,
}) => {
  const { setoresLista, obterSubdivisoesDoSetor, obterCorSetor, obterNomeSetor } =
    useConfiguracoes()

  const [setorSelecionado, setSetorSelecionado] = useState<string>('')
  const [origemSelecionada, setOrigemSelecionada] = useState<string>('')
  const [cursoSelecionado, setCursoSelecionado] = useState<string>('')

  // Subdivisões do setor selecionado
  const subdivisoesDoSetor = useMemo(() => {
    if (!setorSelecionado) return []
    return obterSubdivisoesDoSetor(setorSelecionado)
  }, [setorSelecionado, obterSubdivisoesDoSetor])

  const ehCursos = setorSelecionado === 'cursos_treinamentos'
  const possuiSubdivisoes = subdivisoesDoSetor.length > 0

  // Reset do formulário ao abrir o modal
  useEffect(() => {
    if (open) {
      setSetorSelecionado('')
      setOrigemSelecionada('')
      setCursoSelecionado('')
    }
  }, [open])

  // Ajusta a origem/curso quando o setor muda
  const handleSetorChange = (novoSetor: string) => {
    setSetorSelecionado(novoSetor)
    if (novoSetor === 'cursos_treinamentos') {
      const primeiroCurso = CURSOS_OPCOES[0] || 'Curso de Inglês'
      setCursoSelecionado(primeiroCurso)
      setOrigemSelecionada(primeiroCurso)
    } else {
      setCursoSelecionado('')
      const subs = obterSubdivisoesDoSetor(novoSetor)
      if (subs.length > 0) {
        setOrigemSelecionada(subs[0])
      } else {
        setOrigemSelecionada('')
      }
    }
  }

  const handleOrigemChange = (novaOrigem: string) => {
    setOrigemSelecionada(novaOrigem)
  }

  const handleCursoChange = (novoCurso: string) => {
    setCursoSelecionado(novoCurso)
    setOrigemSelecionada(novoCurso)
  }

  const handleConfirmar = async () => {
    if (!setorSelecionado || carregando) return

    let origemFinal = origemSelecionada
    let cursoFinal: string | undefined = undefined

    if (ehCursos) {
      cursoFinal = cursoSelecionado || CURSOS_OPCOES[0]
      origemFinal = cursoFinal
    } else if (!possuiSubdivisoes) {
      // Setor sem subdivisões: origem padrão com nome do setor ou vazio seguro
      origemFinal = obterNomeSetor(setorSelecionado) || setorSelecionado
    }

    await onConfirmar({
      setor: setorSelecionado,
      origem: origemFinal,
      curso: cursoFinal,
    })
  }

  const corInfo = setorSelecionado ? obterCorSetor(setorSelecionado) : null
  const pluralContas = quantidadeContas === 1 ? 'título selecionado' : 'títulos selecionados'
  const podeAplicar = Boolean(setorSelecionado) && !carregando

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen && !carregando) {
          onClose()
        }
      }}
    >
      <DialogContent
        className="sm:max-w-[480px] p-0 overflow-hidden"
        onPointerDownOutside={(e) => {
          if (carregando) e.preventDefault()
        }}
        onEscapeKeyDown={(e) => {
          if (carregando) e.preventDefault()
        }}
      >
        <div className="bg-[#0F4C81] text-white p-5">
          <DialogHeader className="text-left space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg bg-white/10 flex items-center justify-center text-white shrink-0">
                <FolderTree className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-white">
                  Alterar Setor e Origem em Lote
                </DialogTitle>
                <DialogDescription className="text-xs text-blue-100">
                  {quantidadeContas} {pluralContas} para atualização conjunta
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="rounded-lg bg-blue-50/80 border border-blue-200/80 p-3 text-xs text-blue-950 flex items-start gap-2.5">
            <Info className="h-4 w-4 text-[#0F4C81] shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              O novo setor e origem selecionados serão aplicados a todos os{' '}
              <strong>
                {quantidadeContas} {pluralContas}
              </strong>
              . Os badges da tabela e os cards de resumo atualizarão de imediato.
            </div>
          </div>

          {/* NOVO SETOR */}
          <div className="space-y-1.5">
            <Label htmlFor="select-novo-setor" className="text-xs font-semibold text-slate-700">
              Novo setor <span className="text-rose-500">*</span>
            </Label>
            <Select
              value={setorSelecionado}
              onValueChange={handleSetorChange}
              disabled={carregando}
            >
              <SelectTrigger
                id="select-novo-setor"
                aria-label="Novo setor"
                className="w-full text-xs h-9 bg-white border-slate-300"
              >
                <SelectValue placeholder="Selecione o novo setor..." />
              </SelectTrigger>
              <SelectContent>
                {setoresLista.map((s) => (
                  <SelectItem key={s.id} value={s.id} className="text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: s.cor || '#0F4C81' }}
                      />
                      <span>{s.nome}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* CAMPO ORIGEM / SUBDIVISÃO CONDICIONAL */}
          {setorSelecionado && (
            <div className="space-y-1.5 pt-1 animate-in fade-in duration-150">
              {ehCursos ? (
                <>
                  <Label
                    htmlFor="select-curso-origem"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Curso específico (Origem) <span className="text-rose-500">*</span>
                  </Label>
                  <Select
                    value={cursoSelecionado}
                    onValueChange={handleCursoChange}
                    disabled={carregando}
                  >
                    <SelectTrigger
                      id="select-curso-origem"
                      aria-label="Curso específico (Origem)"
                      className="w-full text-xs h-9 bg-white border-slate-300"
                    >
                      <SelectValue placeholder="Selecione o curso..." />
                    </SelectTrigger>
                    <SelectContent>
                      {CURSOS_OPCOES.map((c) => (
                        <SelectItem key={c} value={c} className="text-xs">
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </>
              ) : possuiSubdivisoes ? (
                <>
                  <Label
                    htmlFor="select-subdivisao-origem"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Origem / Subdivisão
                  </Label>
                  <Select
                    value={origemSelecionada}
                    onValueChange={handleOrigemChange}
                    disabled={carregando}
                  >
                    <SelectTrigger
                      id="select-subdivisao-origem"
                      aria-label="Origem / Subdivisão"
                      className="w-full text-xs h-9 bg-white border-slate-300"
                    >
                      <SelectValue placeholder="Selecione a subdivisão..." />
                    </SelectTrigger>
                    <SelectContent>
                      {subdivisoesDoSetor.map((sub) => (
                        <SelectItem key={sub} value={sub} className="text-xs">
                          {sub}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </>
              ) : (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-500 italic">
                  Este setor não possui subdivisões cadastradas.
                </div>
              )}
            </div>
          )}

          {/* PRÉVIA DO BADGE */}
          {setorSelecionado && corInfo && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Prévia da etiqueta:</span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${corInfo.corBg}`}
                  style={{ color: corInfo.cor }}
                >
                  {obterNomeSetor(setorSelecionado)}
                </span>
                {(cursoSelecionado || origemSelecionada) && (
                  <span className="inline-flex items-center text-[10px] text-slate-600 font-medium bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                    {ehCursos
                      ? `🎓 ${cursoSelecionado}`
                      : origemSelecionada || obterNomeSetor(setorSelecionado)}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="p-4 bg-slate-50 border-t border-slate-200 flex sm:justify-between items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={carregando}
            className="text-xs h-9"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleConfirmar}
            disabled={!podeAplicar}
            className="text-xs h-9 bg-[#0F4C81] hover:bg-[#0c3c66] text-white font-semibold gap-1.5"
          >
            {carregando ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Aplicando alteração...
              </>
            ) : (
              'Aplicar alteração'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
export default ModalAlterarSetorLote
