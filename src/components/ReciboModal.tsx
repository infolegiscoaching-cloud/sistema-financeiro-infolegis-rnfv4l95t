import { useState, useEffect } from 'react'
import { Printer, X, CheckCircle2, Download, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Recibo } from '@/types/financeiro'
import { useConfiguracoes, EMITENTE_FALLBACK } from '@/contexts/ConfiguracoesContext'
import {
  baixarPdfRecibo,
  getNomeArquivoRecibo,
  valorPorExtenso,
  VIAS_CARNE,
  type LayoutRecibo,
  type ViaCarneInfo,
} from '@/lib/pdfRecibo'
import { useToast } from '@/hooks/use-toast'
import { ReciboCardItem } from '@/components/ReciboCardItem'

// Dados oficiais do emitente (exportado para compatibilidade retroativa como fallback)
export const DADOS_EMITENTE = EMITENTE_FALLBACK

export { valorPorExtenso, VIAS_CARNE, type LayoutRecibo, type ViaCarneInfo }

interface ReciboModalProps {
  recibo: Recibo | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ReciboModal({ recibo, open, onOpenChange }: ReciboModalProps) {
  const { emitente } = useConfiguracoes()
  const { toast } = useToast()
  const [gerandoPdf, setGerandoPdf] = useState(false)

  // Sinaliza ao body que há um modal de recibo aberto para isolamento absoluto em @media print
  useEffect(() => {
    if (open && recibo) {
      document.body.setAttribute('data-recibo-aberto', 'true')
    } else {
      document.body.removeAttribute('data-recibo-aberto')
    }
    return () => {
      document.body.removeAttribute('data-recibo-aberto')
    }
  }, [open, recibo])

  if (!recibo) return null

  const handleImprimir = () => {
    document.body.setAttribute('data-recibo-aberto', 'true')
    window.print()
  }

  const handleBaixarPdf = async () => {
    if (gerandoPdf) return
    setGerandoPdf(true)
    try {
      const nomeArquivo = getNomeArquivoRecibo(recibo)
      await baixarPdfRecibo(recibo, emitente)
      toast({
        title: 'PDF gerado com sucesso!',
        description: `O arquivo "${nomeArquivo}" foi baixado em via única oficial.`,
      })
    } catch (err) {
      console.error('Erro ao gerar PDF do recibo:', err)
      toast({
        title: 'Erro ao gerar PDF',
        description:
          'Não foi possível baixar o recibo em formato PDF. Tente novamente ou use a impressão.',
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
              Visualização de Recibo Oficial &bull; Nº {String(recibo.numero).padStart(4, '0')}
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
                  Gerando PDF...
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5 mr-1.5 text-[#D4AF37]" />
                  Baixar PDF
                </>
              )}
            </Button>

            <Button
              onClick={handleImprimir}
              size="sm"
              className="bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-bold text-xs h-8 px-3 shadow-xs"
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              Imprimir Recibo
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

        {/* ÁREA IMPRIMÍVEL DO RECIBO (Simulação fiel da folha A4) */}
        <div
          id="area-recibo-impressao"
          className="p-4 sm:p-6 font-sans text-slate-800 bg-slate-100/70 overflow-y-auto grow print:p-0 print:m-0 print:bg-white"
        >
          <div className="folha-a4-recibos bg-white shadow-md mx-auto rounded border border-slate-200 print:shadow-none print:border-none print:rounded-none">
            <ReciboCardItem
              recibo={recibo}
              emitente={emitente}
              compacto={true}
              className="shadow-2xs print:shadow-none"
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
