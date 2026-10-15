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
import { imprimirDocumentoViaIframe } from '@/lib/impressaoDocumento'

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
    if (!html) {
      toast({
        title: 'Documento indisponível',
        description: 'Aguarde o carregamento do documento para imprimir.',
        variant: 'destructive',
      })
      return
    }

    try {
      imprimirDocumentoViaIframe(html, {
        titulo: `Documento de Matrícula — ${aluno.nome} — Infolegis`,
        aoErro: (erro) => {
          console.error('Falha ao imprimir documento:', erro)
          toast({
            title: 'Erro na impressão',
            description: 'Não foi possível acionar a impressão. Tente pelo menu do navegador.',
            variant: 'destructive',
          })
        },
      })
    } catch (err) {
      console.error('Erro na impressão por iframe:', err)
      toast({
        title: 'Erro na impressão',
        description: 'Ocorreu uma falha ao preparar o documento para impressão.',
        variant: 'destructive',
      })
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[95vw] h-[92vh] max-h-[92vh] p-0 flex flex-col bg-[#151821] border-[#222736] text-slate-100 overflow-hidden shadow-2xl">
        {/* Cabeçalho do Modal */}
        <DialogHeader className="p-4 sm:p-5 bg-[#0B0C11]/80 border-b border-[#222736] shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
                <FileCheck className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base sm:text-lg font-bold text-slate-100 flex items-center gap-2">
                  Documentos Oficiais da Matrícula
                  <Badge className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold">
                    Pronto para Assinatura
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-400 mt-0.5">
                  Aluno: <strong className="text-slate-200">{aluno.nome}</strong> &bull; Turma:{' '}
                  <strong className="text-slate-200">{aluno.expand?.turma?.nome || 'Turma'}</strong>{' '}
                  &bull; Curso: <strong className="text-slate-200">{cursoTurma}</strong>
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
                className="text-xs border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37]/10 bg-[#0B0C11] font-semibold h-9 shadow-xs"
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
          <div className="bg-[#151821] border-b border-[#222736] px-4 sm:px-6 pt-2 shrink-0">
            <TabsList className="bg-[#0B0C11] p-1 rounded-lg border border-[#222736]">
              <TabsTrigger
                value="ficha"
                className="text-xs font-semibold data-[state=active]:bg-[#151821] data-[state=active]:text-[#D4AF37] data-[state=active]:shadow-xs text-slate-400 gap-1.5 py-1.5 px-3"
              >
                <FileText className="h-3.5 w-3.5 text-[#D4AF37]" />
                1. Ficha Cadastral
              </TabsTrigger>

              <TabsTrigger
                value="contrato"
                className="text-xs font-semibold data-[state=active]:bg-[#151821] data-[state=active]:text-[#D4AF37] data-[state=active]:shadow-xs text-slate-400 gap-1.5 py-1.5 px-3"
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
                  className="text-xs font-semibold data-[state=active]:bg-[#151821] data-[state=active]:text-[#D4AF37] data-[state=active]:shadow-xs text-slate-400 gap-1.5 py-1.5 px-3"
                >
                  <CreditCard className="h-3.5 w-3.5 text-[#00A3A1]" />
                  3. Termo de Boletos
                </TabsTrigger>
              )}
            </TabsList>
          </div>

          {/* Área de Visualização com Scroll */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#0B0C11]/50 flex flex-col items-center">
            {/* ABA 1: FICHA CADASTRAL */}
            <TabsContent value="ficha" className="w-full flex flex-col items-center mt-0 space-y-4">
              <div className="w-full max-w-[820px] flex items-center justify-between bg-[#151821] px-4 py-2.5 rounded-lg border border-[#222736] shadow-xs">
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-[#222736] bg-[#0B0C11] text-slate-300 text-[11px] font-medium"
                  >
                    Ficha Cadastral de Matrícula (1 Página)
                  </Badge>
                  <span className="text-xs text-slate-400 hidden sm:inline">
                    Layout idêntico ao modelo oficial Infolegis
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    title="Enviar apenas este documento (Ficha Cadastral) para assinatura digital"
                    onClick={() => handleAbrirEnvioAssinatura('ficha')}
                    className="h-8 text-xs border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 bg-[#0B0C11] font-medium gap-1"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Enviar este doc p/ assinatura
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleImprimir(htmlFicha)}
                    className="h-8 text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
                  >
                    <Printer className="h-3.5 w-3.5 mr-1 text-slate-400" />
                    Imprimir
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleBaixarFicha}
                    disabled={baixando === 'ficha'}
                    className="h-8 text-xs bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold"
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

              {/* Prévia da Ficha (Documento renderizado em folha de papel branca para fidelidade A4) */}
              {carregandoFicha ? (
                <div className="p-12 text-center bg-[#151821] rounded-lg border border-[#222736] w-full max-w-[820px]">
                  <Loader2 className="h-8 w-8 text-[#D4AF37] animate-spin mx-auto mb-2" />
                  <p className="text-xs text-slate-400">Carregando Ficha Cadastral...</p>
                </div>
              ) : (
                <div className="bg-white shadow-xl border border-slate-300 rounded-sm overflow-hidden scale-[0.92] sm:scale-100 origin-top">
                  <div dangerouslySetInnerHTML={{ __html: htmlFicha }} className="bg-white" />
                </div>
              )}
            </TabsContent>

            {/* ABA 2: CONTRATO DE PRESTAÇÃO DE SERVIÇOS */}
            <TabsContent
              value="contrato"
              className="w-full flex flex-col items-center mt-0 space-y-4"
            >
              <div className="w-full max-w-[820px] flex items-center justify-between bg-[#151821] px-4 py-2.5 rounded-lg border border-[#222736] shadow-xs">
                <div className="flex items-center gap-2">
                  <Badge className="bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 text-[11px] font-medium">
                    Contrato &bull; Modelo: {variante.tituloObjeto}
                  </Badge>
                  <span className="text-xs text-slate-400 hidden sm:inline flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 inline" />
                    Com assinatura digital do Cleiton Frutuoso
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    title="Enviar apenas este documento (Contrato) para assinatura digital"
                    onClick={() => handleAbrirEnvioAssinatura('contrato')}
                    className="h-8 text-xs border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 bg-[#0B0C11] font-medium gap-1"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Enviar este doc p/ assinatura
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleImprimir(htmlContrato)}
                    className="h-8 text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
                  >
                    <Printer className="h-3.5 w-3.5 mr-1 text-slate-400" />
                    Imprimir
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleBaixarContrato}
                    disabled={baixando === 'contrato'}
                    className="h-8 text-xs bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold"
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
                <div className="p-12 text-center bg-[#151821] rounded-lg border border-[#222736]">
                  <Loader2 className="h-8 w-8 text-[#D4AF37] animate-spin mx-auto mb-2" />
                  <p className="text-xs text-slate-400">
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
                <div className="w-full max-w-[820px] flex items-center justify-between bg-[#151821] px-4 py-2.5 rounded-lg border border-[#222736] shadow-xs">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-[#00A3A1] text-white border-0 text-[11px] font-medium">
                      Termo de Entrega de Boletos Bancários
                    </Badge>
                    <span className="text-xs text-slate-400 hidden sm:inline">
                      Com tabela das parcelas e vencimentos
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      title="Enviar apenas este documento (Termo de Boletos) para assinatura digital"
                      onClick={() => handleAbrirEnvioAssinatura('termo')}
                      className="h-8 text-xs border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 bg-[#0B0C11] font-medium gap-1"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Enviar este doc p/ assinatura
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleImprimir(htmlTermo)}
                      className="h-8 text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
                    >
                      <Printer className="h-3.5 w-3.5 mr-1 text-slate-400" />
                      Imprimir
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleBaixarTermo}
                      disabled={baixando === 'termo'}
                      className="h-8 text-xs bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold"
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
                  <div className="p-12 text-center bg-[#151821] rounded-lg border border-[#222736] w-full max-w-[820px]">
                    <Loader2 className="h-8 w-8 text-[#D4AF37] animate-spin mx-auto mb-2" />
                    <p className="text-xs text-slate-400">Carregando Termo de Boletos...</p>
                  </div>
                ) : (
                  <div className="bg-white shadow-xl border border-slate-300 rounded-sm overflow-hidden scale-[0.92] sm:scale-100 origin-top">
                    <div dangerouslySetInnerHTML={{ __html: htmlTermo }} className="bg-white" />
                  </div>
                )}
              </TabsContent>
            )}
          </div>
        </Tabs>

        {/* Rodapé do Modal */}
        <div className="p-3 sm:p-4 bg-[#0B0C11] border-t border-[#222736] shrink-0 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-200">
              INFOLEGIS Cursos &bull; Sidrolândia - MS
            </span>
            <span>&bull;</span>
            <span>CNPJ: {emitente.cnpj || '22.587.394/0001-69'}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs text-slate-300 hover:text-white hover:bg-[#151821]"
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
