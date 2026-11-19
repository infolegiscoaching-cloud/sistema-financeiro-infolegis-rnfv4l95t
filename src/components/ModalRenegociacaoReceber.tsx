import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Loader2, Handshake } from 'lucide-react'
import { formatarMoeda } from '@/types/financeiro'
import type { ContaReceber } from '@/types/financeiro'
import { gerarParcelasRenegociacao } from '@/utils/geradorRenegociacaoReceber'

interface ModalRenegociacaoReceberProps {
  aberto: boolean
  contas: ContaReceber[]
  processando: boolean
  onFechar: () => void
  onConfirmar: (dados: {
    valorAtualizado: number
    quantidadeParcelas: number
    primeiroVencimento: string
    primeiroNumeroDocumento: string
    descricao: string
  }) => void
}

/**
 * Tela/modal de Renegociação de Contas a Receber.
 * Campos: valor atualizado total (editável), quantidade de parcelas,
 * primeiro vencimento, 1º número do documento (opcional) e descrição.
 */
export function ModalRenegociacaoReceber({
  aberto,
  contas,
  processando,
  onFechar,
  onConfirmar,
}: ModalRenegociacaoReceberProps) {
  const valorOriginalTotal = contas.reduce((acc, c) => acc + Number(c.valor || 0), 0)

  const [valorAtualizado, setValorAtualizado] = useState<string>('')
  const [quantidadeParcelas, setQuantidadeParcelas] = useState<string>('2')
  const [primeiroVencimento, setPrimeiroVencimento] = useState<string>('')
  const [primeiroNumeroDocumento, setPrimeiroNumeroDocumento] = useState<string>('')
  const [descricao, setDescricao] = useState<string>('')

  // Pré-preenche ao abrir com as contas selecionadas
  useEffect(() => {
    if (aberto && contas.length > 0) {
      setValorAtualizado(valorOriginalTotal.toFixed(2))
      setQuantidadeParcelas('2')
      const hoje = new Date().toISOString().slice(0, 10)
      setPrimeiroVencimento(hoje)
      setPrimeiroNumeroDocumento('')
      setDescricao(
        contas.length === 1
          ? `Renegociação de "${contas[0].descricao}"`
          : `Renegociação de ${contas.length} contas`,
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, contas])

  const valorNum = parseFloat(valorAtualizado.replace(',', '.'))
  const parcelasNum = parseInt(quantidadeParcelas, 10)
  const dadosValidos =
    !isNaN(valorNum) &&
    valorNum > 0 &&
    !isNaN(parcelasNum) &&
    parcelasNum >= 1 &&
    parcelasNum <= 120 &&
    Boolean(primeiroVencimento)

  const previaParcelas =
    aberto && dadosValidos
      ? gerarParcelasRenegociacao({
          valorTotal: valorNum,
          quantidadeParcelas: parcelasNum,
          primeiroVencimento,
          primeiroNumeroDocumento,
        })
      : []

  const somaParcelas = previaParcelas.reduce((acc, p) => acc + p.valor, 0)
  const diferenca = valorNum - somaParcelas

  const handleConfirmar = () => {
    if (!dadosValidos || processando) return
    onConfirmar({
      valorAtualizado: valorNum,
      quantidadeParcelas: parcelasNum,
      primeiroVencimento,
      primeiroNumeroDocumento: primeiroNumeroDocumento.trim(),
      descricao: descricao.trim(),
    })
  }

  return (
    <Dialog open={aberto} onOpenChange={(open) => !open && !processando && onFechar()}>
      <DialogContent className="max-w-2xl bg-[#151821] border-[#222736] text-slate-100 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-100">
            <Handshake className="h-5 w-5 text-[#D4AF37]" />
            Renegociar Contas a Receber
          </DialogTitle>
          <DialogDescription className="text-slate-400">
            {contas.length === 1
              ? 'Renegociação da conta selecionada.'
              : `Renegociação de ${contas.length} contas selecionadas.`}{' '}
            As contas originais ficarão com status <strong>Renegociada</strong> e novas parcelas
            serão geradas.
          </DialogDescription>
        </DialogHeader>

        {/* Resumo das contas de origem */}
        <div className="rounded-lg border border-[#222736] bg-[#0F131C] p-3 space-y-1.5 max-h-36 overflow-y-auto">
          {contas.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between text-xs text-slate-300 gap-2"
            >
              <span className="truncate flex-1">
                {c.descricao}
                {c.numero_documento ? (
                  <span className="text-slate-500"> — {c.numero_documento}</span>
                ) : null}
              </span>
              <span className="font-semibold text-slate-100 shrink-0">
                {formatarMoeda(Number(c.valor || 0))}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#222736]">
            <span className="font-semibold text-[#D4AF37]">Valor original da dívida</span>
            <span className="font-bold text-[#D4AF37]">{formatarMoeda(valorOriginalTotal)}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="reneg-valor" className="text-xs text-slate-300">
              Valor atualizado total (juros, multas, descontos)
            </Label>
            <Input
              id="reneg-valor"
              type="number"
              min="0.01"
              step="0.01"
              value={valorAtualizado}
              onChange={(e) => setValorAtualizado(e.target.value)}
              className="bg-[#0F131C] border-[#222736] text-slate-100"
              placeholder="0,00"
            />
            {valorOriginalTotal > 0 && !isNaN(valorNum) && valorNum !== valorOriginalTotal && (
              <p className="text-[11px] text-slate-500">
                Diferença de {formatarMoeda(Math.abs(valorNum - valorOriginalTotal))}{' '}
                {valorNum > valorOriginalTotal ? '(acréscimo)' : '(desconto)'} sobre o original.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reneg-parcelas" className="text-xs text-slate-300">
              Quantidade de parcelas
            </Label>
            <Input
              id="reneg-parcelas"
              type="number"
              min="1"
              max="120"
              step="1"
              value={quantidadeParcelas}
              onChange={(e) => setQuantidadeParcelas(e.target.value)}
              className="bg-[#0F131C] border-[#222736] text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reneg-vencimento" className="text-xs text-slate-300">
              Primeiro vencimento
            </Label>
            <Input
              id="reneg-vencimento"
              type="date"
              value={primeiroVencimento}
              onChange={(e) => setPrimeiroVencimento(e.target.value)}
              className="bg-[#0F131C] border-[#222736] text-slate-100"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="reneg-doc" className="text-xs text-slate-300">
              Primeiro número do documento (opcional)
            </Label>
            <Input
              id="reneg-doc"
              value={primeiroNumeroDocumento}
              onChange={(e) => setPrimeiroNumeroDocumento(e.target.value)}
              className="bg-[#0F131C] border-[#222736] text-slate-100"
              placeholder="Ex.: REN-2026-001 (parcelas recebem /02, /03…)"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="reneg-descricao" className="text-xs text-slate-300">
              Descrição — condições e observações do acordo
            </Label>
            <Textarea
              id="reneg-descricao"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={3}
              className="bg-[#0F131C] border-[#222736] text-slate-100"
              placeholder="Ex.: Acordo com desconto de multa e juros; pagamento em 3 parcelas mensais."
            />
          </div>
        </div>

        {/* Prévia das parcelas */}
        {previaParcelas.length > 0 && (
          <div className="rounded-lg border border-[#222736] bg-[#0F131C] p-3">
            <p className="text-xs font-semibold text-slate-300 mb-2">
              Prévia das parcelas ({previaParcelas.length})
            </p>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {previaParcelas.map((p) => (
                <div
                  key={p.numero}
                  className="flex items-center justify-between text-[11px] text-slate-400 gap-2"
                >
                  <span>
                    {p.numero}/{p.total} — venc. {p.dataVencimento.split('-').reverse().join('/')}
                    {p.numeroDocumento ? ` — doc ${p.numeroDocumento}` : ''}
                  </span>
                  <span className="font-semibold text-slate-200">{formatarMoeda(p.valor)}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between text-xs mt-2 pt-2 border-t border-[#222736]">
              <span className="text-slate-300">Soma das parcelas</span>
              <span className="font-bold text-emerald-400">{formatarMoeda(somaParcelas)}</span>
            </div>
            {Math.abs(diferenca) > 0.001 && (
              <p className="text-[11px] text-amber-400 mt-1">
                Diferença de {formatarMoeda(Math.abs(diferenca))} será ajustada na última parcela.
              </p>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={onFechar}
            disabled={processando}
            className="border-[#222736] text-slate-300 hover:bg-[#1B1F2B]"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleConfirmar}
            disabled={!dadosValidos || processando}
            className="bg-[#D4AF37] hover:bg-[#B8952E] text-slate-950 font-semibold"
          >
            {processando ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Renegociando…
              </>
            ) : (
              'Confirmar Renegociação'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
