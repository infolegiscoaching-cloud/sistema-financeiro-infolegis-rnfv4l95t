import { useState, useEffect } from 'react'
import { Printer, X, CheckCircle2, Download, Loader2, Layers } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Recibo } from '@/types/financeiro'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { baixarPdfMultiplosRecibos } from '@/lib/pdfRecibo'
import { useToast } from '@/hooks/use-toast'
import { ReciboCardItem } from '@/components/ReciboCardItem'

interface ModalImprimirRecibosLoteProps {
  recibos: Recibo[]
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ModalImprimirRecibosLote({
  recibos,
  open,
  onOpenChange,
}: ModalImprimirRecibosLoteProps) {
  const { emitente } = useConfiguracoes()
  const { toast } = useToast()
  const [gerandoPdf, setGerandoPdf] = useState(false)

  // Sinaliza ao body que há um modal de recibo aberto para isolamento absoluto em @media print
  useEffect(() => {
    if (open && recibos && recibos.length > 0) {
      document.body.setAttribute('data-recibo-aberto', 'true')
    } else {
      document.body.removeAttribute('data-recibo-aberto')
    }
    return () => {
      document.body.removeAttribute('data-recibo-aberto')
    }
  }, [open, recibos])

  if (!recibos || recibos.length === 0) return null

  // Agrupa em blocos de até 3 recibos por folha A4
  const paginas: Recibo[][] = []
  for (let i = 0; i < recibos.length; i += 3) {
    paginas.push(recibos.slice(i, i + 3))
  }

  const handleImprimir = () => {
    document.body.setAttribute('data-recibo-aberto', 'true')
    window.print()
  }

  const handleBaixarPdf = async () => {
    if (gerandoPdf) return
    setGerandoPdf(true)
    try {
      const dataHoje = new Date().toISOString().slice(0, 10)
      const nomeArquivo = `Recibos-Lote-${dataHoje}-${recibos.length}itens.pdf`
      await baixarPdfMultiplosRecibos(recibos, emitente, nomeArquivo)
      toast({
        title: 'PDF em lote gerado com sucesso!',
        description: `O arquivo "${nomeArquivo}" com ${recibos.length} recibos (${paginas.length} folha(s) A4) foi baixado.`,
      })
    } catch (err) {
      console.error('Erro ao gerar PDF em lote de recibos:', err)
      toast({
        title: 'Erro ao gerar PDF',
        description:
          'Não foi possível gerar o PDF em lote. Tente novamente ou utilize a impressão direta do navegador.',
        variant: 'destructive',
      })
    } finally {
      setGerandoPdf(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#151821] border-[#222736] text-slate-100 p-0 overflow-hidden shadow-2xl print:border-none print:shadow-none print:max-w-full print:bg-white print:text-slate-900 transition-all sm:max-w-4xl max-h-[92vh] flex flex-col">
        {/* Barra superior de ações (oculta na impressão) */}
        <div className="px-6 py-3.5 bg-[#0B0C11]/90 border-b border-[#222736] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shrink-0 print:hidden">
          <DialogHeader className="p-0 space-y-0 text-left">
            <DialogTitle className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#D4AF37]" />
              Impressão Otimizada de Recibos &bull; {recibos.length}{' '}
              {recibos.length === 1 ? 'recibo selecionado' : 'recibos selecionados'} (
              {paginas.length} {paginas.length === 1 ? 'folha A4' : 'folhas A4'})
            </DialogTitle>
          </DialogHeader>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              onClick={handleBaixarPdf}
              disabled={gerandoPdf}
              size="sm"
              variant="outline"
              className="border-[#D4AF37]/30 text-[#D4AF37] hover:bg-[#D4AF37]/10 bg-[#151821] text-xs h-8 px-3 font-semibold shadow-2xs"
            >
              {gerandoPdf ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin text-[#D4AF37]" />
                  Gerando PDF ({recibos.length})...
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5 mr-1.5 text-[#D4AF37]" />
                  Baixar PDF em Lote ({recibos.length})
                </>
              )}
            </Button>

            <Button
              onClick={handleImprimir}
              size="sm"
              className="bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-bold text-xs h-8 px-3 shadow-xs"
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              Imprimir Selecionados
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 text-xs border-[#222736] bg-[#151821] text-slate-300 hover:bg-[#1a1f2e]"
            >
              <X className="h-3.5 w-3.5 mr-1" />
              Fechar
            </Button>
          </div>
        </div>

        {/* Faixa explicativa do layout (oculta na impressão) */}
        <div className="px-6 py-2 bg-[#1B1F2B] border-b border-[#222736] text-[11px] text-slate-300 flex items-center justify-between print:hidden shrink-0">
          <span className="flex items-center gap-1.5 font-medium text-amber-300">
            <Layers className="h-3.5 w-3.5 text-amber-400" />
            Recibos empilhados verticalmente: até 3 recibos de clientes diferentes por folha A4.
          </span>
          <span className="text-[10px] text-slate-400 font-mono">
            {paginas.length} {paginas.length === 1 ? 'página' : 'páginas'}
          </span>
        </div>

        {/* ÁREA IMPRIMÍVEL DOS RECIBOS (COM QUEBRA DE PÁGINA A4) */}
        <div
          id="area-recibos-lote-impressao"
          className="p-4 sm:p-6 font-sans text-slate-800 bg-slate-100/70 overflow-y-auto grow space-y-6 print:p-0 print:m-0 print:space-y-0 print:bg-white"
        >
          {paginas.map((grupo, paginaIdx) => (
            <div
              key={paginaIdx}
              className="folha-a4-recibos bg-white shadow-md mx-auto rounded border border-slate-200 print:shadow-none print:border-none print:rounded-none"
            >
              {grupo.map((recibo) => (
                <ReciboCardItem
                  key={recibo.id}
                  recibo={recibo}
                  emitente={emitente}
                  compacto={true}
                  className="shadow-2xs print:shadow-none"
                />
              ))}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
