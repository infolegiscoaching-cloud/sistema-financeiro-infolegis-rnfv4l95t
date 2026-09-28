import { useState, useMemo, useEffect } from 'react'
import type { FC } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'
import type { Aluno } from '@/types/financeiro'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import {
  FileText,
  Download,
  Printer,
  FileCheck,
  CreditCard,
  GraduationCap,
  Loader2,
  ExternalLink,
  ShieldCheck,
  Send,
  Share2,
} from 'lucide-react'
import { EnviarAssinaturaModal } from '@/components/EnviarAssinaturaModal'
import type { TipoDocumentoAssinatura } from '@/types/financeiro'
import {
  gerarHtmlFichaCadastral,
  gerarHtmlTermoBoletos,
  gerarHtmlContrato,
  baixarPdfFichaCadastral,
  baixarPdfTermoBoletos,
  baixarPdfContrato,
  identificarVarianteContrato,
} from '@/lib/documentosMatricula'

export interface DocumentosMatriculaModalProps {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  aluno: Aluno | null
  abaInicial?: 'ficha' | 'contrato' | 'termo'
}

export const DocumentosMatriculaModal: FC<DocumentosMatriculaModalProps> = ({
  aberto,
  onOpenChange,
  aluno,
  abaInicial = 'ficha',
}) => {
  const { toast } = useToast()
  const { emitente, nomenclaturasBoletos, nomenclaturasMultiBoletos } = useConfiguracoes()

  const [abaAtiva, setAbaAtiva] = useState<string>(abaInicial)
  const [htmlFicha, setHtmlFicha] = useState<string>('')
  const [htmlTermo, setHtmlTermo] = useState<string>('')
  const [htmlContrato, setHtmlContrato] = useState<string>('')
  const [carregandoFicha, setCarregandoFicha] = useState(false)
  const [carregandoTermo, setCarregandoTermo] = useState(false)
  const [carregandoContrato, setCarregandoContrato] = useState(false)
  const [baixando, setBaixando] = useState<string | null>(null)

  // Estado do modal de envio para assinatura digital
  const [modalEnvioAberto, setModalEnvioAberto] = useState(false)
  const [docParaEnvio, setDocParaEnvio] = useState<{
    tipo: TipoDocumentoAssinatura
    titulo: string
    html: string
    lote?: Array<{
      tipo: TipoDocumentoAssinatura
      titulo: string
      html: string
    }>
  }>({
    tipo: 'ficha',
    titulo: 'Ficha Cadastral',
    html: '',
  })

  const isBoleto = aluno?.meio_pagamento === 'boleto'
  const cursoTurma = aluno?.expand?.turma?.curso || 'Curso de Ensino'
  const variante = useMemo(() => identificarVarianteContrato(cursoTurma), [cursoTurma])

  // Ajusta a aba ativa caso selecione termo mas não seja boleto
  useEffect(() => {
    if (abaInicial === 'termo' && !isBoleto) {
      setAbaAtiva('ficha')
    } else {
      setAbaAtiva(abaInicial)
    }
  }, [abaInicial, isBoleto, aluno])

  // Carrega assincronamente o HTML da Ficha Cadastral (inclui logo processada)
  useEffect(() => {
    if (!aluno || !aberto) return
    let ativo = true
    setCarregandoFicha(true)

    gerarHtmlFichaCadastral({ aluno, emitente })
      .then((html) => {
        if (ativo) setHtmlFicha(html)
      })
      .catch((err) => {
        console.error('Erro ao gerar HTML da ficha:', err)
      })
      .finally(() => {
        if (ativo) setCarregandoFicha(false)
      })

    return () => {
      ativo = false
    }
  }, [aluno, emitente, aberto])

  // Carrega assincronamente o HTML do Termo de Boletos (inclui logo processada)
  useEffect(() => {
    if (!aluno || !isBoleto || !aberto) return
    let ativo = true
    setCarregandoTermo(true)

    gerarHtmlTermoBoletos({
      aluno,
      emitente,
      nomenclaturasConfig: nomenclaturasMultiBoletos || nomenclaturasBoletos,
    })
      .then((html) => {
        if (ativo) setHtmlTermo(html)
      })
      .catch((err) => {
        console.error('Erro ao gerar HTML do termo:', err)
      })
      .finally(() => {
        if (ativo) setCarregandoTermo(false)
      })

    return () => {
      ativo = false
    }
  }, [aluno, emitente, nomenclaturasBoletos, isBoleto, aberto])

  // Carrega assincronamente o HTML do Contrato (inclui logo processada e assinatura)
  useEffect(() => {
    if (!aluno || !aberto) return
    let ativo = true
    setCarregandoContrato(true)

    gerarHtmlContrato({ aluno, emitente })
      .then((html) => {
        if (ativo) setHtmlContrato(html)
      })
      .catch((err) => {
        console.error('Erro ao gerar HTML do contrato:', err)
      })
      .finally(() => {
        if (ativo) setCarregandoContrato(false)
      })

    return () => {
      ativo = false
    }
  }, [aluno, emitente, aberto])

  if (!aluno) return null

  const handleAbrirEnvioAssinatura = async (tipo: 'ficha' | 'contrato' | 'termo' | 'todos') => {
    if (tipo === 'todos') {
      // Garante que temos o HTML dos documentos carregados
      let ficha = htmlFicha
      if (!ficha) {
        ficha = await gerarHtmlFichaCadastral({ aluno, emitente })
        setHtmlFicha(ficha)
      }

      let contrato = htmlContrato
      if (!contrato) {
        contrato = await gerarHtmlContrato({ aluno, emitente })
        setHtmlContrato(contrato)
      }

      const tituloContrato = `Contrato de Prestação de Serviços (${variante.tituloObjeto})`

      const listaLote: Array<{
        tipo: TipoDocumentoAssinatura
        titulo: string
        html: string
      }> = [
        {
          tipo: 'ficha',
          titulo: 'Ficha Cadastral de Matrícula',
          html: ficha,
        },
        {
          tipo: 'contrato',
          titulo: tituloContrato,
          html: contrato,
        },
      ]

      // Se for boleto (ou se o aluno for boleto), inclui o Termo de Boletos
      if (isBoleto) {
        let termo = htmlTermo
        if (!termo) {
          termo = await gerarHtmlTermoBoletos({
            aluno,
            emitente,
            nomenclaturasConfig: nomenclaturasMultiBoletos || nomenclaturasBoletos,
          })
          setHtmlTermo(termo)
        }
        listaLote.push({
          tipo: 'termo',
          titulo: 'Termo de Entrega de Boletos Bancários',
          html: termo,
        })
      }

      setDocParaEnvio({
        tipo: 'todos',
        titulo: `Pacote Completo de Matrícula (${aluno.nome})`,
        html: '',
        lote: listaLote,
      })
      setModalEnvioAberto(true)
      return
    }

    let titulo = 'Ficha Cadastral de Matrícula'
    let html = htmlFicha

    if (tipo === 'contrato') {
      titulo = `Contrato de Prestação de Serviços (${variante.tituloObjeto})`
      html = htmlContrato
    } else if (tipo === 'termo') {
      titulo = 'Termo de Entrega de Boletos Bancários'
      html = htmlTermo
    }

    setDocParaEnvio({
      tipo,
      titulo,
      html,
      lote: undefined,
    })
    setModalEnvioAberto(true)
  }

  const handleBaixarFicha = async () => {
    setBaixando('ficha')
    try {
      await baixarPdfFichaCadastral({ aluno, emitente })
      toast({
        title: 'Ficha Cadastral baixada',
        description: 'O PDF da Ficha Cadastral foi gerado com sucesso.',
      })
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao gerar PDF',
        description: 'Não foi possível gerar a Ficha Cadastral em PDF.',
        variant: 'destructive',
      })
    } finally {
      setBaixando(null)
    }
  }

  const handleBaixarTermo = async () => {
    if (!isBoleto) return
    setBaixando('termo')
    try {
      await baixarPdfTermoBoletos({
        aluno,
        emitente,
        nomenclaturasConfig: nomenclaturasMultiBoletos || nomenclaturasBoletos,
      })
      toast({
        title: 'Termo de Boletos baixado',
        description: 'O PDF do Termo de Recebimento de Boletos foi gerado com sucesso.',
      })
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao gerar PDF',
        description: 'Não foi possível gerar o Termo de Boletos em PDF.',
        variant: 'destructive',
      })
    } finally {
      setBaixando(null)
    }
  }

  const handleBaixarContrato = async () => {
    setBaixando('contrato')
    try {
      await baixarPdfContrato({ aluno, emitente })
      toast({
        title: 'Contrato baixado',
        description: `O Contrato de Prestação de Serviços (${variante.tituloObjeto}) foi gerado com sucesso.`,
      })
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao gerar PDF',
        description: 'Não foi possível gerar o Contrato em PDF.',
        variant: 'destructive',
      })
    } finally {
      setBaixando(null)
    }
  }

  const handleBaixarTodos = async () => {
    setBaixando('todos')
    try {
      await baixarPdfFichaCadastral({ aluno, emitente })
      await baixarPdfContrato({ aluno, emitente })
      if (isBoleto) {
        await baixarPdfTermoBoletos({
          aluno,
          emitente,
          nomenclaturasConfig: nomenclaturasMultiBoletos || nomenclaturasBoletos,
        })
      }
      toast({
        title: 'Documentos gerados com sucesso!',
        description: isBoleto
          ? 'Foram baixados a Ficha Cadastral, o Contrato e o Termo de Boletos.'
          : 'Foram baixados a Ficha Cadastral e o Contrato de Prestação de Serviços.',
      })
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao gerar pacote de PDFs',
        description: 'Houve uma falha ao gerar os documentos.',
        variant: 'destructive',
      })
    } finally {
      setBaixando(null)
    }
  }

  const handleImprimir = (html: string) => {
    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      toast({
        title: 'Pop-up bloqueado',
        description: 'Permita pop-ups no navegador para imprimir o documento.',
        variant: 'destructive',
      })
      return
    }
    const htmlLimpo = html.trim()
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Impressão de Documento — Infolegis</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 0;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            @media print {
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: #ffffff !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .doc-page {
                width: 210mm !important;
                max-width: 210mm !important;
                min-height: 296.5mm !important;
                height: 296.5mm !important;
                max-height: 296.5mm !important;
                page-break-after: always !important;
                break-after: page !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                margin: 0 !important;
                box-sizing: border-box !important;
                box-shadow: none !important;
                border: none !important;
                overflow: hidden !important;
              }
              .doc-page:last-child,
              .doc-page:last-of-type,
              .doc-page-ultima {
                page-break-after: auto !important;
                break-after: auto !important;
              }
            }
            body {
              font-family: Calibri, Arial, Helvetica, sans-serif;
              background: #f1f5f9;
              display: flex;
              flex-direction: column;
              align-items: center;
              padding: 0;
              margin: 0;
            }
            .doc-page {
              background: #ffffff;
              box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);
              margin: 0;
            }
            .doc-page-contrato {
              box-sizing: border-box !important;
              min-height: 296.5mm !important;
              height: 296.5mm !important;
              max-height: 296.5mm !important;
              position: relative !important;
              overflow: hidden !important;
              display: flex !important;
              flex-direction: column !important;
            }
            .doc-rodape-contrato {
              position: absolute !important;
              bottom: 1.2cm !important;
              left: 3cm !important;
              right: 2cm !important;
              box-sizing: border-box !important;
            }
          </style>
        </head>
        <body>${htmlLimpo}<script>
            window.onload = function() {
              window.print();
            }
          </script></body>
      </html>
    `)
    printWindow.document.close()
  }

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[95vw] h-[92vh] max-h-[92vh] p-0 flex flex-col bg-slate-50 border-[#E5E9F0] overflow-hidden">
        {/* Cabeçalho do Modal */}
        <DialogHeader className="p-4 sm:p-5 bg-white border-b border-[#E5E9F0] shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shrink-0">
                <FileCheck className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base sm:text-lg font-bold text-slate-800 flex items-center gap-2">
                  Documentos Oficiais da Matrícula
                  <Badge className="bg-emerald-100 text-emerald-800 border-0 text-[10px] font-semibold">
                    Pronto para Assinatura
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 mt-0.5">
                  Aluno: <strong className="text-slate-700">{aluno.nome}</strong> &bull; Turma:{' '}
                  <strong>{aluno.expand?.turma?.nome || 'Turma'}</strong> &bull; Curso:{' '}
                  <strong>{cursoTurma}</strong>
                </DialogDescription>
              </div>
            </div>

            {/* Ações Globais */}
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <Button
                size="sm"
                onClick={() => handleAbrirEnvioAssinatura('todos')}
                className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-9 shadow-xs gap-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                Enviar para Assinatura Digital
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleBaixarTodos}
                disabled={Boolean(baixando)}
                className="text-xs border-[#0F4C81]/40 text-[#0F4C81] hover:bg-[#0F4C81]/5 font-semibold h-9 shadow-xs"
              >
                {baixando === 'todos' ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Gerando PDFs...
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Baixar Todos ({isBoleto ? '3 Docs' : '2 Docs'})
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Abas e Prévia dos Documentos */}
        <Tabs
          value={abaAtiva}
          onValueChange={setAbaAtiva}
          className="flex-1 flex flex-col overflow-hidden"
        >
          {/* Barra de Seleção de Documento */}
          <div className="bg-white border-b border-[#E5E9F0] px-4 sm:px-6 pt-2 shrink-0">
            <TabsList className="bg-slate-100 p-1 rounded-lg">
              <TabsTrigger
                value="ficha"
                className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-[#0F4C81] data-[state=active]:shadow-2xs gap-1.5 py-1.5 px-3"
              >
                <FileText className="h-3.5 w-3.5 text-[#0F4C81]" />
                1. Ficha Cadastral
              </TabsTrigger>

              <TabsTrigger
                value="contrato"
                className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-[#0F4C81] data-[state=active]:shadow-2xs gap-1.5 py-1.5 px-3"
              >
                <GraduationCap className="h-3.5 w-3.5 text-[#EA580C]" />
                2. Contrato (
                {variante.tipoCurso === 'ingles'
                  ? 'Inglês'
                  : variante.tipoCurso === 'informatica'
                    ? 'Informática'
                    : 'Assistente'}
                )
              </TabsTrigger>

              {isBoleto && (
                <TabsTrigger
                  value="termo"
                  className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-[#0F4C81] data-[state=active]:shadow-2xs gap-1.5 py-1.5 px-3"
                >
                  <CreditCard className="h-3.5 w-3.5 text-[#00A3A1]" />
                  3. Termo de Boletos
                </TabsTrigger>
              )}
            </TabsList>
          </div>

          {/* Área de Visualização com Scroll */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100 flex flex-col items-center">
            {/* ABA 1: FICHA CADASTRAL */}
            <TabsContent value="ficha" className="w-full flex flex-col items-center mt-0 space-y-4">
              <div className="w-full max-w-[820px] flex items-center justify-between bg-white px-4 py-2.5 rounded-lg border border-[#E5E9F0] shadow-xs">
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-slate-300 text-slate-700 text-[11px] font-medium"
                  >
                    Ficha Cadastral de Matrícula (1 Página)
                  </Badge>
                  <span className="text-xs text-slate-500 hidden sm:inline">
                    Layout idêntico ao modelo oficial Infolegis
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    title="Enviar apenas este documento (Ficha Cadastral) para assinatura digital"
                    onClick={() => handleAbrirEnvioAssinatura('ficha')}
                    className="h-8 text-xs border-emerald-600/70 text-emerald-700 hover:bg-emerald-50 font-medium gap-1"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Enviar este doc p/ assinatura
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleImprimir(htmlFicha)}
                    className="h-8 text-xs border-slate-300 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5 mr-1 text-slate-600" />
                    Imprimir
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleBaixarFicha}
                    disabled={baixando === 'ficha'}
                    className="h-8 text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold"
                  >
                    {baixando === 'ficha' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                    ) : (
                      <Download className="h-3.5 w-3.5 mr-1" />
                    )}
                    Baixar PDF
                  </Button>
                </div>
              </div>

              {/* Prévia da Ficha */}
              {carregandoFicha ? (
                <div className="p-12 text-center bg-white rounded-lg border border-slate-200 w-full max-w-[820px]">
                  <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mx-auto mb-2" />
                  <p className="text-xs text-slate-500">Carregando Ficha Cadastral...</p>
                </div>
              ) : (
                <div className="bg-white shadow-md border border-slate-300 rounded-sm overflow-hidden scale-[0.92] sm:scale-100 origin-top">
                  <div dangerouslySetInnerHTML={{ __html: htmlFicha }} className="bg-white" />
                </div>
              )}
            </TabsContent>

            {/* ABA 2: CONTRATO DE PRESTAÇÃO DE SERVIÇOS */}
            <TabsContent
              value="contrato"
              className="w-full flex flex-col items-center mt-0 space-y-4"
            >
              <div className="w-full max-w-[820px] flex items-center justify-between bg-white px-4 py-2.5 rounded-lg border border-[#E5E9F0] shadow-xs">
                <div className="flex items-center gap-2">
                  <Badge className="bg-[#0F4C81] text-white border-0 text-[11px] font-medium">
                    Contrato &bull; Modelo: {variante.tituloObjeto}
                  </Badge>
                  <span className="text-xs text-slate-500 hidden sm:inline flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 inline" />
                    Com assinatura digital do Cleiton Frutuoso
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    title="Enviar apenas este documento (Contrato) para assinatura digital"
                    onClick={() => handleAbrirEnvioAssinatura('contrato')}
                    className="h-8 text-xs border-emerald-600/70 text-emerald-700 hover:bg-emerald-50 font-medium gap-1"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Enviar este doc p/ assinatura
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleImprimir(htmlContrato)}
                    className="h-8 text-xs border-slate-300 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5 mr-1 text-slate-600" />
                    Imprimir
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleBaixarContrato}
                    disabled={baixando === 'contrato'}
                    className="h-8 text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold"
                  >
                    {baixando === 'contrato' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                    ) : (
                      <Download className="h-3.5 w-3.5 mr-1" />
                    )}
                    Baixar PDF
                  </Button>
                </div>
              </div>

              {carregandoContrato ? (
                <div className="p-12 text-center bg-white rounded-lg border border-slate-200">
                  <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mx-auto mb-2" />
                  <p className="text-xs text-slate-500">
                    Processando cláusulas e assinatura digital...
                  </p>
                </div>
              ) : (
                <div className="w-full max-w-[820px] space-y-6">
                  {/* Prévia das páginas do contrato */}
                  <div
                    dangerouslySetInnerHTML={{ __html: htmlContrato }}
                    className="flex flex-col items-center gap-6"
                  />
                </div>
              )}
            </TabsContent>

            {/* ABA 3: TERMO DE RECEBIMENTO DE BOLETOS */}
            {isBoleto && (
              <TabsContent
                value="termo"
                className="w-full flex flex-col items-center mt-0 space-y-4"
              >
                <div className="w-full max-w-[820px] flex items-center justify-between bg-white px-4 py-2.5 rounded-lg border border-[#E5E9F0] shadow-xs">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-[#00A3A1] text-white border-0 text-[11px] font-medium">
                      Termo de Entrega de Boletos Bancários
                    </Badge>
                    <span className="text-xs text-slate-500 hidden sm:inline">
                      Com tabela das parcelas e vencimentos
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      title="Enviar apenas este documento (Termo de Boletos) para assinatura digital"
                      onClick={() => handleAbrirEnvioAssinatura('termo')}
                      className="h-8 text-xs border-emerald-600/70 text-emerald-700 hover:bg-emerald-50 font-medium gap-1"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Enviar este doc p/ assinatura
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleImprimir(htmlTermo)}
                      className="h-8 text-xs border-slate-300 hover:bg-slate-50"
                    >
                      <Printer className="h-3.5 w-3.5 mr-1 text-slate-600" />
                      Imprimir
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleBaixarTermo}
                      disabled={baixando === 'termo'}
                      className="h-8 text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold"
                    >
                      {baixando === 'termo' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                      ) : (
                        <Download className="h-3.5 w-3.5 mr-1" />
                      )}
                      Baixar PDF
                    </Button>
                  </div>
                </div>

                {/* Prévia do Termo */}
                {carregandoTermo ? (
                  <div className="p-12 text-center bg-white rounded-lg border border-slate-200 w-full max-w-[820px]">
                    <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mx-auto mb-2" />
                    <p className="text-xs text-slate-500">Carregando Termo de Boletos...</p>
                  </div>
                ) : (
                  <div className="bg-white shadow-md border border-slate-300 rounded-sm overflow-hidden scale-[0.92] sm:scale-100 origin-top">
                    <div dangerouslySetInnerHTML={{ __html: htmlTermo }} className="bg-white" />
                  </div>
                )}
              </TabsContent>
            )}
          </div>
        </Tabs>

        {/* Rodapé do Modal */}
        <div className="p-3 sm:p-4 bg-white border-t border-[#E5E9F0] shrink-0 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">
              INFOLEGIS Cursos &bull; Sidrolândia - MS
            </span>
            <span>&bull;</span>
            <span>CNPJ: {emitente.cnpj || '22.587.394/0001-69'}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs text-slate-600 hover:text-slate-900"
          >
            Fechar
          </Button>
        </div>
      </DialogContent>

      {/* MODAL DE DISPARO PARA ASSINATURA DIGITAL (WHATSAPP E E-MAIL) */}
      <EnviarAssinaturaModal
        aberto={modalEnvioAberto}
        onOpenChange={setModalEnvioAberto}
        aluno={aluno}
        tipoDocumento={docParaEnvio.tipo}
        tituloDocumento={docParaEnvio.titulo}
        htmlDocumento={docParaEnvio.html}
        documentosLote={docParaEnvio.lote}
      />
    </Dialog>
  )
}
