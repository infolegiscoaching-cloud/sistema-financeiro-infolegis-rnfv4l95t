import { Component, useState, useEffect, useRef } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  FileText,
  CheckCircle2,
  XCircle,
  Loader2,
  ShieldCheck,
  Send,
  Copy,
  Printer,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Check,
  Layers,
  Clock,
} from 'lucide-react'
import { InfolegisLogo } from '@/components/InfolegisLogo'
import { useToast } from '@/hooks/use-toast'
import {
  assinaturasService,
  limparTelefoneWhatsApp,
  gerarTextoConfirmacaoAssinado,
} from '@/services/assinaturas'
import type { InfoDocumentoPublico } from '@/services/assinaturas'
import { AssinaturaPad } from '@/components/AssinaturaPad'
import { formatarDataHora } from '@/types/financeiro'
import { aplicarAssinaturaDigitalEmHtml } from '@/lib/documentosMatricula'
import { imprimirDocumentoViaIframe } from '@/lib/impressaoDocumento'

// ErrorBoundary defensivo para capturar qualquer exceção na renderização de documentos ou canvas
interface AssinaturaErrorBoundaryProps {
  children: ReactNode
  onReset?: () => void
}

interface AssinaturaErrorBoundaryState {
  hasError: boolean
  error?: Error
}

class AssinaturaErrorBoundary extends Component<
  AssinaturaErrorBoundaryProps,
  AssinaturaErrorBoundaryState
> {
  constructor(props: AssinaturaErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error): AssinaturaErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Erro interceptado no módulo de visualização/assinatura:', error, errorInfo)
  }

  handleTentarNovamente = () => {
    this.setState({ hasError: false, error: undefined })
    if (this.props.onReset) {
      this.props.onReset()
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <Card className="border-rose-200 bg-white p-6 sm:p-8 text-center my-4 shadow-xs">
          <div className="h-12 w-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-3">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-800">
            Não foi possível exibir este documento no momento
          </h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto mt-2 leading-relaxed">
            {this.state.error?.message
              ? `Detalhes: ${this.state.error.message}`
              : 'Ocorreu uma instabilidade pontual ao processar a pré-visualização. Suas assinaturas já enviadas continuam salvas com segurança no sistema.'}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={this.handleTentarNovamente}
              className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-8 px-4"
            >
              Recarregar Visualização
            </Button>
          </div>
        </Card>
      )
    }

    return this.props.children
  }
}
export function gerarSeloAssinaturaIntegrado(dados: {
  assinaturaImagem: string
  assinanteNome: string
  assinadoEm?: string
  tokenUnico: string
  pacoteToken?: string
}): string {
  return `
    <div class="doc-selo-autenticidade-integrado" style="margin: 6px 0 0 0; padding: 8px 14px; border: 1.5px solid #16a34a; background-color: #f0fdf4; border-radius: 6px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; box-sizing: border-box; break-inside: avoid; page-break-inside: avoid;">
      <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #bbf7d0; padding-bottom: 4px; margin-bottom: 6px;">
        <span style="font-weight: 700; color: #166534; font-size: 11px; display: flex; align-items: center; gap: 5px; letter-spacing: 0.02em;">
          <span style="color: #16a34a; font-weight: 800;">✔</span> DOCUMENTO ASSINADO DIGITALMENTE
        </span>
        <span style="font-size: 9.5px; font-weight: 600; color: #15803d; background: #dcfce7; padding: 1px 7px; border-radius: 9999px;">
          Infolegis Autenticidade Digital
        </span>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        <div style="background: #ffffff; padding: 4px 10px; border: 1.2px solid #86efac; border-radius: 5px; display: flex; align-items: center; justify-content: center; min-width: 130px; shrink-0;">
          <img src="${dados.assinaturaImagem}" alt="Assinatura" style="max-height: 38px; max-width: 170px; object-fit: contain; display: block;" />
        </div>
        <div style="font-size: 10.5px; color: #1f2937; line-height: 1.35; flex: 1;">
          <div><strong>Assinante:</strong> ${dados.assinanteNome}</div>
          <div><strong>Data e Hora:</strong> ${formatarDataHora(dados.assinadoEm || '')}</div>
          <div><strong>Identificador Único:</strong> <code style="font-family: monospace; background: #e2e8f0; padding: 1px 4px; border-radius: 3px; font-size: 9.5px;">${dados.tokenUnico}</code></div>
          ${dados.pacoteToken ? `<div><strong>Pacote Oficial:</strong> <code style="font-family: monospace; background: #e2e8f0; padding: 1px 4px; border-radius: 3px; font-size: 9.5px;">${dados.pacoteToken}</code></div>` : ''}
          <div><strong>Status:</strong> <span style="color: #16a34a; font-weight: 600;">Aprovado e Registrado</span></div>
        </div>
      </div>
    </div>
  `
}

export function integrarSeloEmHtml(baseHtml: string, seloHtml: string): string {
  if (baseHtml.includes('doc-rodape-contrato')) {
    const posUltimoRodape = baseHtml.lastIndexOf('<div class="doc-rodape-contrato"')
    if (posUltimoRodape !== -1) {
      return baseHtml.slice(0, posUltimoRodape) + seloHtml + '\n' + baseHtml.slice(posUltimoRodape)
    }
  }

  if (baseHtml.includes('doc-page-ultima')) {
    const posUltimaPage = baseHtml.lastIndexOf('doc-page-ultima')
    const posFechamentoPage = baseHtml.indexOf('</div>\n    </div>', posUltimaPage)
    if (posFechamentoPage !== -1) {
      return baseHtml.slice(0, posFechamentoPage) + seloHtml + baseHtml.slice(posFechamentoPage)
    }
  }

  return `${baseHtml}<div class="doc-page-assinatura-extra">${seloHtml}</div>`
}

export default function AssinarDocumento() {
  const { token } = useParams<{ token: string }>()
  const [searchParams] = useSearchParams()
  const acaoInicial = searchParams.get('acao') // ?acao=aprovar -> foca assinatura
  const { toast } = useToast()

  const [loading, setLoading] = useState(true)
  const [info, setInfo] = useState<InfoDocumentoPublico | null>(null)
  const [erroCarregamento, setErroCarregamento] = useState<string | null>(null)

  // Para pacotes com múltiplos documentos
  const [indiceDocAtual, setIndiceDocAtual] = useState(0)

  // Estado da assinatura desenhada para o documento atual
  const [assinaturaData, setAssinaturaData] = useState<{
    nome: string
    imagemBase64: string
    modo: 'desenhar'
  }>({
    nome: '',
    imagemBase64: '',
    modo: 'desenhar',
  })
  const [concordouTermos, setConcordouTermos] = useState(false)
  const [submetendo, setSubmetendo] = useState(false)

  // Recusa do documento atual
  const [mostrandoRecusa, setMostrandoRecusa] = useState(false)
  const [motivoRecusa, setMotivoRecusa] = useState('')
  const [submetendoRecusa, setSubmetendoRecusa] = useState(false)

  // Confirmação e compartilhamento
  const [copiadoTexto, setCopiadoTexto] = useState(false)
  const [copiadoEmail, setCopiadoEmail] = useState(false)

  const secaoAssinaturaRef = useRef<HTMLDivElement | null>(null)
  const documentoContainerRef = useRef<HTMLDivElement | null>(null)

  // Lista dos documentos a percorrer (se for pacote tem múltiplos, se avulso é array com 1)
  const listaDocumentos: InfoDocumentoPublico[] =
    info?.is_pacote && info.documentos && info.documentos.length > 0
      ? info.documentos
      : info
        ? [info]
        : []

  const documentoAtual: InfoDocumentoPublico | null = listaDocumentos[indiceDocAtual] || null
  const isPacote = Boolean(info?.is_pacote && listaDocumentos.length > 1)
  const totalDocumentos = listaDocumentos.length
  const todosAssinados =
    listaDocumentos.length > 0 && listaDocumentos.every((d) => d.status === 'assinado_aprovado')
  const algumRecusado =
    listaDocumentos.length > 0 && listaDocumentos.some((d) => d.status === 'recusado')
  const totalAssinados = listaDocumentos.filter((d) => d.status === 'assinado_aprovado').length

  const carregarDados = async () => {
    if (!token) {
      setErroCarregamento('Token do documento ou pacote não informado na URL.')
      setLoading(false)
      return
    }

    try {
      const doc = await assinaturasService.obterPublicoPorToken(token)
      setInfo(doc)

      // Se for pacote, posiciona no primeiro documento que ainda NÃO foi assinado nem recusado
      if (doc.is_pacote && doc.documentos && doc.documentos.length > 0) {
        const primeiroPendenteIdx = doc.documentos.findIndex(
          (d) => d.status !== 'assinado_aprovado' && d.status !== 'recusado',
        )
        if (primeiroPendenteIdx >= 0) {
          setIndiceDocAtual(primeiroPendenteIdx)
        } else {
          // Se todos já foram assinados ou recusados, começa no primeiro
          setIndiceDocAtual(0)
        }
      }

      setAssinaturaData({
        nome: doc.contratante_nome || '',
        imagemBase64: '',
        modo: 'desenhar',
      })

      if (acaoInicial === 'aprovar') {
        setTimeout(() => {
          secaoAssinaturaRef.current?.scrollIntoView({ behavior: 'smooth' })
        }, 300)
      }
    } catch (err: unknown) {
      const error = err as { message?: string }
      setErroCarregamento(error?.message || 'Documento não encontrado ou link inválido.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    carregarDados()
  }, [token, acaoInicial])

  // Quando trocar de documento atual, limpa estado de assinatura e concordância da tela
  useEffect(() => {
    if (documentoAtual) {
      // Redefine o estado de assinatura e concordância para o novo documento ativo
      setAssinaturaData({
        nome: documentoAtual.contratante_nome || info?.contratante_nome || '',
        imagemBase64: '',
        modo: 'desenhar',
      })
      setConcordouTermos(false)
      setMostrandoRecusa(false)
      setMotivoRecusa('')

      // Rola para o topo de forma segura em qualquer navegador mobile ou desktop
      try {
        if (typeof window !== 'undefined') {
          if (typeof window.scrollTo === 'function') {
            window.scrollTo({ top: 0, behavior: 'smooth' })
          } else {
            window.scroll(0, 0)
          }
        }
      } catch (_) {
        try {
          window.scrollTo(0, 0)
        } catch {
          /* intentionally ignored */
        }
      }
    }
  }, [indiceDocAtual, documentoAtual?.id, documentoAtual?.token_unico])

  const handleRolarParaAssinatura = () => {
    secaoAssinaturaRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  // Submeter assinatura do documento atual
  const handleConfirmarAssinatura = async () => {
    if (!documentoAtual) return

    const nomeFinal = (
      assinaturaData.nome ||
      documentoAtual.contratante_nome ||
      info?.contratante_nome ||
      ''
    ).trim()

    if (!nomeFinal) {
      toast({
        title: 'Nome obrigatório',
        description: 'Nome do contratante não identificado para assinar o documento.',
        variant: 'destructive',
      })
      return
    }

    if (!assinaturaData.imagemBase64) {
      toast({
        title: 'Assinatura obrigatória',
        description: 'Por favor, desenhe sua assinatura no campo indicado antes de prosseguir.',
        variant: 'destructive',
      })
      return
    }

    if (!concordouTermos) {
      toast({
        title: 'Concordância necessária',
        description: 'Você deve marcar o termo de ciência e concordância para prosseguir.',
        variant: 'destructive',
      })
      return
    }

    setSubmetendo(true)
    try {
      await assinaturasService.assinarPublico({
        token: documentoAtual.token_unico,
        assinatura_nome: nomeFinal,
        assinatura_imagem: assinaturaData.imagemBase64,
        assinatura_modo: 'desenhar',
      })

      toast({
        title: 'Documento assinado com sucesso! 🎉',
        description: `"${documentoAtual.titulo_documento || 'Documento'}" foi aprovado e registrado.`,
      })

      // Recarrega os dados do pacote/documento para manter a consistência
      if (token) {
        const atualizado = await assinaturasService.obterPublicoPorToken(token)
        setInfo(atualizado)

        // Se houver próximo documento pendente no pacote, avança automaticamente
        if (isPacote && atualizado.documentos) {
          const docs = atualizado.documentos
          const proximoPendente = docs.findIndex(
            (d, idx) =>
              idx > indiceDocAtual && d.status !== 'assinado_aprovado' && d.status !== 'recusado',
          )
          if (proximoPendente >= 0) {
            setIndiceDocAtual(proximoPendente)
          } else {
            // Se não há pendente à frente, verifica se há algum pendente antes
            const algumPendenteAntes = docs.findIndex(
              (d) => d.status !== 'assinado_aprovado' && d.status !== 'recusado',
            )
            if (algumPendenteAntes >= 0) {
              setIndiceDocAtual(algumPendenteAntes)
            }
          }
        }
      }
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao assinar documento',
        description: error?.message || 'Não foi possível registrar a assinatura.',
        variant: 'destructive',
      })
    } finally {
      setSubmetendo(false)
    }
  }

  // Recusar documento atual
  const handleRecusar = async () => {
    if (!documentoAtual) return
    if (!motivoRecusa.trim()) {
      toast({
        title: 'Justificativa obrigatória',
        description: 'Por favor, descreva o motivo da recusa deste documento.',
        variant: 'destructive',
      })
      return
    }

    setSubmetendoRecusa(true)
    try {
      await assinaturasService.recusarPublico({
        token: documentoAtual.token_unico,
        motivo: motivoRecusa.trim(),
      })

      toast({
        title: 'Recusa registrada',
        description: 'A administração da Infolegis foi comunicada com a sua justificativa.',
      })

      if (token) {
        const atualizado = await assinaturasService.obterPublicoPorToken(token)
        setInfo(atualizado)
      }
      setMostrandoRecusa(false)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao registrar recusa',
        description: error?.message || 'Não foi possível registrar a recusa.',
        variant: 'destructive',
      })
    } finally {
      setSubmetendoRecusa(false)
    }
  }

  // URLs e mensagens de confirmação pós-assinatura
  const linkDocumentoAssinado = window.location.href.split('?')[0]
  const telefoneLimpo = limparTelefoneWhatsApp(
    documentoAtual?.contratante_telefone || info?.contratante_telefone,
  )
  const contratanteNome = documentoAtual?.contratante_nome || info?.contratante_nome || 'Prezado(a)'

  const mensagemConfirmacao = gerarTextoConfirmacaoAssinado({
    contratanteNome,
    tituloDocumento: isPacote
      ? 'Pacote Completo de Matrícula'
      : documentoAtual?.titulo_documento || 'Documento de Matrícula',
    linkDocumento: linkDocumentoAssinado,
    isPacote,
  })

  const linkWaMeConfirmacao = telefoneLimpo
    ? `https://wa.me/${telefoneLimpo}?text=${encodeURIComponent(mensagemConfirmacao)}`
    : `https://wa.me/?text=${encodeURIComponent(mensagemConfirmacao)}`

  const handleCopiarMensagem = () => {
    navigator.clipboard.writeText(mensagemConfirmacao)
    setCopiadoTexto(true)
    toast({
      title: 'Mensagem copiada!',
      description: 'Texto pronto para colar no WhatsApp ou onde desejar.',
    })
    setTimeout(() => setCopiadoTexto(false), 2500)
  }

  const handleCopiarEmail = () => {
    const textoEmail = isPacote
      ? `Olá, ${contratanteNome}!\n\nConfirmamos a aprovação e assinatura digital do pacote completo de matrícula junto à Infolegis Cursos.\n\nSuas vias assinadas estão acessíveis pelo link único:\n${linkDocumentoAssinado}\n\nAtenciosamente,\nInfolegis Cursos`
      : `Olá, ${contratanteNome}!\n\nConfirmamos a aprovação e assinatura digital do documento "${documentoAtual?.titulo_documento}".\n\nSua via assinada está acessível no link:\n${linkDocumentoAssinado}\n\nAtenciosamente,\nInfolegis Cursos`
    navigator.clipboard.writeText(textoEmail)
    setCopiadoEmail(true)
    toast({
      title: 'Texto de e-mail copiado!',
      description: 'Cole no seu aplicativo de e-mail.',
    })
    setTimeout(() => setCopiadoEmail(false), 2500)
  }

  const handleImprimir = () => {
    if (!htmlParaExibir) {
      toast({
        title: 'Documento indisponível',
        description: 'Não há conteúdo de documento carregado para impressão.',
        variant: 'destructive',
      })
      return
    }

    try {
      imprimirDocumentoViaIframe(htmlParaExibir, {
        titulo: `${documentoAtual?.titulo_documento || 'Documento Oficial'} — ${contratanteNome} — Infolegis`,
        aoErro: (erro) => {
          console.error('Falha ao imprimir documento via iframe:', erro)
          toast({
            title: 'Erro na impressão',
            description:
              'Não foi possível acionar a impressão direta. Verifique as permissões de pop-up.',
            variant: 'destructive',
          })
        },
      })
    } catch (err) {
      console.error('Exceção ao invocar impressão por iframe:', err)
      toast({
        title: 'Erro na impressão',
        description: 'Ocorreu uma falha ao preparar a folha A4 para impressão.',
        variant: 'destructive',
      })
    }
  }

  // HTML com o selo de assinatura digital injetado, assinatura principal sobre a linha e rubrica lateral em todas as páginas adicionais
  const htmlParaExibir = (() => {
    if (!documentoAtual?.html_documento) return ''
    if (documentoAtual.status !== 'assinado_aprovado' || !documentoAtual.assinatura_imagem) {
      return documentoAtual.html_documento
    }

    const imagemAssinatura = documentoAtual.assinatura_imagem
    const nomeAssinante =
      documentoAtual.assinatura_nome || documentoAtual.contratante_nome || 'Contratante'

    // Aplica a assinatura digital e rubrica lateral em todas as páginas adicionais via função unificada
    const baseHtml = aplicarAssinaturaDigitalEmHtml(
      documentoAtual.html_documento,
      imagemAssinatura,
      nomeAssinante,
    )

    const seloAssinaturaIntegrado = gerarSeloAssinaturaIntegrado({
      assinaturaImagem: imagemAssinatura,
      assinanteNome: nomeAssinante,
      assinadoEm: documentoAtual.assinado_em,
      tokenUnico: documentoAtual.token_unico,
      pacoteToken: documentoAtual.pacote_token,
    })

    return integrarSeloEmHtml(baseHtml, seloAssinaturaIntegrado)
  })()

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col items-center">
      {/* Barra Superior / Header do Documento */}
      <header className="w-full bg-white border-b border-[#E5E9F0] sticky top-0 z-30 shadow-2xs">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <InfolegisLogo variant="horizontal" className="h-8 sm:h-9 w-auto" />
            <div className="hidden sm:block border-l border-slate-200 pl-3">
              <span className="text-xs font-semibold text-slate-800 block">
                Portal de Assinatura Digital
              </span>
              <span className="text-[11px] text-slate-500">
                Infolegis Cursos &bull; Sidrolândia - MS
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {documentoAtual && (
              <Badge
                className={`text-xs px-2.5 py-1 font-semibold ${
                  documentoAtual.status === 'assinado_aprovado'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : documentoAtual.status === 'recusado'
                      ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                }`}
              >
                {documentoAtual.status === 'assinado_aprovado' && '✓ Assinado e Aprovado'}
                {documentoAtual.status === 'recusado' && '✕ Recusado'}
                {documentoAtual.status !== 'assinado_aprovado' &&
                  documentoAtual.status !== 'recusado' &&
                  'Aguardando sua Assinatura'}
              </Badge>
            )}

            {documentoAtual?.status === 'assinado_aprovado' && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleImprimir}
                className="h-8 text-xs border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5 mr-1" />
                Imprimir
              </Button>
            )}

            {documentoAtual &&
              documentoAtual.status !== 'assinado_aprovado' &&
              documentoAtual.status !== 'recusado' && (
                <Button
                  size="sm"
                  onClick={handleRolarParaAssinatura}
                  className="h-8 text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold shadow-xs"
                >
                  <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
                  Ir para Assinatura &darr;
                </Button>
              )}
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="w-full max-w-4xl px-3 sm:px-6 py-6 space-y-5">
        {/* Estado 1: Carregando */}
        {loading && (
          <Card className="p-12 text-center bg-white border-[#E5E9F0]">
            <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-800">Carregando documentos...</h3>
            <p className="text-xs text-slate-500 mt-1">
              Validando o link único e preparando os documentos em sequência.
            </p>
          </Card>
        )}

        {/* Estado 2: Erro */}
        {!loading && erroCarregamento && (
          <Card className="border-rose-200 bg-white overflow-hidden text-center p-8">
            <div className="h-12 w-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-3">
              <XCircle className="h-7 w-7" />
            </div>
            <h2 className="text-base font-bold text-slate-800">Documento Indisponível</h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto mt-2 leading-relaxed">
              {erroCarregamento}
            </p>
            <p className="text-[11px] text-slate-400 mt-4">
              Caso acredite se tratar de um engano, entre em contato com a secretaria da Infolegis.
            </p>
          </Card>
        )}

        {/* PAINEL DE NAVEGAÇÃO SEQUENCIAL (SE FOR PACOTE) */}
        {!loading && isPacote && (
          <Card className="border-[#0F4C81]/30 bg-white shadow-xs p-3.5 sm:p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shrink-0">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      Pacote de Matrícula Único
                    </span>
                    <Badge className="bg-blue-100 text-[#0F4C81] text-[10px] border-0 font-semibold">
                      Documento {indiceDocAtual + 1} de {totalDocumentos}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {totalAssinados} de {totalDocumentos} assinado(s) &bull; Assine cada documento
                    em sequência nesta mesma tela
                  </p>
                </div>
              </div>

              {/* Botões de navegação direta entre documentos do pacote */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                {listaDocumentos.map((doc, idx) => {
                  const isCurrent = idx === indiceDocAtual
                  const isAssinado = doc.status === 'assinado_aprovado'
                  const isRecusado = doc.status === 'recusado'

                  return (
                    <Button
                      key={doc.id || idx}
                      size="sm"
                      variant={isCurrent ? 'default' : 'outline'}
                      onClick={() => setIndiceDocAtual(idx)}
                      className={`h-8 px-2.5 text-xs font-medium gap-1.5 transition-all ${
                        isCurrent
                          ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white shadow-xs'
                          : isAssinado
                            ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                            : isRecusado
                              ? 'border-rose-500/30 bg-rose-500/15 text-rose-300'
                              : 'border-[#222736] text-slate-300 hover:bg-[#1B1F2B]'
                      }`}
                    >
                      {isAssinado ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : isRecusado ? (
                        <XCircle className="h-3 w-3 text-rose-600" />
                      ) : (
                        <span className="w-3.5 h-3.5 rounded-full border border-slate-300 text-[10px] flex items-center justify-center">
                          {idx + 1}
                        </span>
                      )}
                      <span className="truncate max-w-[110px] sm:max-w-[140px]">
                        {idx + 1}.{' '}
                        {doc.tipo_documento === 'ficha'
                          ? 'Ficha'
                          : doc.tipo_documento === 'contrato'
                            ? 'Contrato'
                            : doc.tipo_documento === 'termo'
                              ? 'Termo'
                              : doc.titulo_documento || 'Doc'}
                      </span>
                    </Button>
                  )
                })}
              </div>
            </div>

            {/* Barra de progresso visual */}
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-3 overflow-hidden">
              <div
                className="bg-emerald-600 h-full transition-all duration-300 rounded-full"
                style={{ width: `${(totalAssinados / totalDocumentos) * 100}%` }}
              />
            </div>
          </Card>
        )}

        {/* Estado 3: Sucesso Geral - Todos os documentos do pacote assinados */}
        {!loading && todosAssinados && (
          <Card className="border-emerald-300 bg-emerald-50/70 p-5 shadow-xs animate-fade-in">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-emerald-900">
                    {isPacote
                      ? 'Parabéns! Todos os Documentos Foram Assinados com Sucesso! 🎉'
                      : 'Documento Assinado e Aprovado com Sucesso! 🎉'}
                  </h3>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    {isPacote
                      ? `Os ${totalDocumentos} documentos oficiais de matrícula de ${contratanteNome} foram formalizados digitalmente.`
                      : `Assinado por ${documentoAtual?.assinatura_nome || contratanteNome} em ${formatarDataHora(documentoAtual?.assinado_em || '')}.`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <a
                  href={linkWaMeConfirmacao}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 sm:flex-none"
                >
                  <Button
                    size="sm"
                    className="w-full text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 h-8.5"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Enviar cópia WhatsApp
                  </Button>
                </a>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleCopiarMensagem}
                  className="text-xs border-emerald-300 text-emerald-800 hover:bg-emerald-100 h-8.5"
                >
                  {copiadoTexto ? (
                    <>
                      <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                      Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 mr-1" />
                      Copiar WhatsApp
                    </>
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleCopiarEmail}
                  className="text-xs border-emerald-300 text-emerald-800 hover:bg-emerald-100 h-8.5"
                >
                  {copiadoEmail ? (
                    <>
                      <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                      E-mail copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 mr-1" />
                      Copiar E-mail
                    </>
                  )}
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Alerta de Documento Atual Já Assinado (no caso de navegação no pacote quando ainda faltam outros) */}
        {!loading &&
          !todosAssinados &&
          documentoAtual &&
          documentoAtual.status === 'assinado_aprovado' && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-emerald-900 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>
                  Este documento ({documentoAtual.titulo_documento}) já foi assinado e aprovado!
                </span>
              </div>
              {isPacote && indiceDocAtual < totalDocumentos - 1 && (
                <Button
                  size="sm"
                  onClick={() =>
                    setIndiceDocAtual((prev) => Math.min(totalDocumentos - 1, prev + 1))
                  }
                  className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1"
                >
                  Ir para o próximo
                  <ArrowRight className="h-3 w-3" />
                </Button>
              )}
            </div>
          )}

        {/* Estado 4: Recusado */}
        {!loading && documentoAtual && documentoAtual.status === 'recusado' && (
          <Card className="border-rose-300 bg-rose-50/70 p-4">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <XCircle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-rose-900">Documento Recusado</h3>
                <p className="text-xs text-rose-700">
                  Este documento foi recusado em{' '}
                  {formatarDataHora(documentoAtual.recusado_em || '')}.
                </p>
                {documentoAtual.recusado_motivo && (
                  <p className="text-xs text-rose-800 bg-white/70 p-2.5 rounded border border-rose-200 mt-1">
                    <strong>Motivo informado:</strong> {documentoAtual.recusado_motivo}
                  </p>
                )}
              </div>
            </div>
          </Card>
        )}

        {/* Card Informativo com dados da contratação e documento atual */}
        {!loading && documentoAtual && (
          <Card className="border-[#E5E9F0] bg-white p-4 sm:p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">
                  {isPacote
                    ? `Documento ${indiceDocAtual + 1} de ${totalDocumentos} do Pacote`
                    : 'Documento Oficial'}
                </span>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                  {documentoAtual.titulo_documento || 'Documento de Matrícula'}
                </h1>
                <p className="text-slate-600 text-xs mt-0.5">
                  Contratante / Aluno: <strong className="text-slate-800">{contratanteNome}</strong>
                  {documentoAtual.contratante_cpf && ` • CPF: ${documentoAtual.contratante_cpf}`}
                </p>
              </div>

              {documentoAtual.status !== 'assinado_aprovado' &&
                documentoAtual.status !== 'recusado' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setMostrandoRecusa(!mostrandoRecusa)}
                      className="text-xs text-slate-500 hover:text-rose-600 h-8"
                    >
                      Recusar documento
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleRolarParaAssinatura}
                      className="text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold h-8"
                    >
                      Aprovar e Assinar
                    </Button>
                  </div>
                )}
            </div>

            {/* Painel expansível de recusa */}
            {mostrandoRecusa &&
              documentoAtual.status !== 'assinado_aprovado' &&
              documentoAtual.status !== 'recusado' && (
                <div className="mt-4 pt-4 border-t border-slate-200 space-y-3 bg-rose-50/50 p-4 rounded-lg border border-rose-200">
                  <div className="flex items-center gap-2 text-rose-800 text-xs font-semibold">
                    <AlertTriangle className="h-4 w-4" />
                    Informe o motivo da recusa deste documento:
                  </div>
                  <Textarea
                    placeholder="Descreva aqui o motivo (ex: divergência no valor, correção de dados cadastrais, etc.)"
                    value={motivoRecusa}
                    onChange={(e) => setMotivoRecusa(e.target.value)}
                    className="text-xs bg-white border-rose-200 focus:border-rose-500 focus:ring-rose-500 min-h-[70px]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setMostrandoRecusa(false)}
                      className="text-xs h-8 text-slate-600"
                    >
                      Cancelar
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleRecusar}
                      disabled={submetendoRecusa}
                      className="text-xs h-8 bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                    >
                      {submetendoRecusa ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin mr-1" />
                          Registrando...
                        </>
                      ) : (
                        'Confirmar Recusa'
                      )}
                    </Button>
                  </div>
                </div>
              )}
          </Card>
        )}

        {/* Visualização Completa do Documento (HTML Renderizado na íntegra envolvido em ErrorBoundary) */}
        {!loading && documentoAtual && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 px-1">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <FileText className="h-4 w-4 text-[#0F4C81]" />
                Conteúdo na Íntegra para Leitura ({documentoAtual.titulo_documento}):
              </span>
              <span className="text-[11px]">
                {documentoAtual.status === 'assinado_aprovado'
                  ? 'Exibindo via assinada'
                  : 'Role para ler e assinar ao final'}
              </span>
            </div>

            <AssinaturaErrorBoundary onReset={carregarDados}>
              <div
                id="area-documento-impressao"
                data-documento-impressao="true"
                ref={documentoContainerRef}
                key={`doc-view-${documentoAtual.token_unico || documentoAtual.id || indiceDocAtual}`}
                className="bg-white shadow-md border border-slate-300 rounded-lg p-2 sm:p-6 overflow-x-auto flex flex-col items-center"
              >
                <div
                  dangerouslySetInnerHTML={{ __html: htmlParaExibir }}
                  className="area-documento-inner w-full max-w-[820px] bg-white text-slate-800"
                />
              </div>
            </AssinaturaErrorBoundary>
          </div>
        )}

        {/* SEÇÃO DE ASSINATURA DIGITAL E APROVAÇÃO DO DOCUMENTO ATUAL */}
        {!loading &&
          documentoAtual &&
          documentoAtual.status !== 'assinado_aprovado' &&
          documentoAtual.status !== 'recusado' && (
            <div ref={secaoAssinaturaRef} className="pt-2">
              <Card className="border-2 border-[#0F4C81]/30 bg-white shadow-lg overflow-hidden">
                <div className="h-2 bg-[#0F4C81]" />
                <CardHeader className="p-4 sm:p-6 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shrink-0">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <CardTitle className="text-base sm:text-lg font-bold text-slate-900">
                        Assinatura Digital &bull; {documentoAtual.titulo_documento}
                      </CardTitle>
                      <CardDescription className="text-xs text-slate-500 mt-0.5">
                        Desenhe sua assinatura com o dedo ou mouse e confirme a aprovação deste
                        documento.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-4 sm:p-6 space-y-5">
                  {/* Identificação do contratante */}
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">
                        Assinante / Contratante
                      </span>
                      <span className="font-semibold text-slate-800 text-sm">
                        {contratanteNome}
                      </span>
                      {documentoAtual.contratante_cpf && (
                        <span className="text-slate-500 ml-2">
                          (CPF: {documentoAtual.contratante_cpf})
                        </span>
                      )}
                    </div>
                    <Badge
                      variant="outline"
                      className="w-fit text-[11px] border-emerald-300 text-emerald-700 bg-emerald-50"
                    >
                      Modo: Desenho manual
                    </Badge>
                  </div>

                  {/* Componente Pad simplificado apenas com campo de desenho — key vinculada ao token do doc atual para remontar limpo e calibrado */}
                  <AssinaturaErrorBoundary
                    onReset={() =>
                      setAssinaturaData({
                        nome: contratanteNome,
                        imagemBase64: '',
                        modo: 'desenhar',
                      })
                    }
                  >
                    <AssinaturaPad
                      key={`pad-${documentoAtual.token_unico || documentoAtual.id || indiceDocAtual}`}
                      nomeInicial={contratanteNome}
                      onChange={(resultado) => {
                        setAssinaturaData(resultado)
                      }}
                    />
                  </AssinaturaErrorBoundary>

                  {/* Termo de Ciência e Concordância */}
                  <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <Checkbox
                        id="termo-concordancia"
                        checked={concordouTermos}
                        onCheckedChange={(c) => setConcordouTermos(Boolean(c))}
                        className="mt-0.5 data-[state=checked]:bg-[#0F4C81] data-[state=checked]:border-[#0F4C81]"
                      />
                      <span className="text-xs text-slate-700 leading-relaxed select-none">
                        Declaro que sou{' '}
                        <strong className="text-slate-900">{contratanteNome}</strong>, li os termos
                        deste documento (<em>{documentoAtual.titulo_documento || 'Documento'}</em>)
                        e manifesto minha expressa concordância com todas as condições descritas,
                        aprovando e assinando digitalmente nesta data.
                      </span>
                    </label>
                  </div>

                  {/* Botão Principal de Confirmação */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                    <span className="text-[11px] text-slate-400">
                      🔒 Autenticação com registro de carimbo de tempo, IP e assinatura gráfica.
                    </span>

                    <Button
                      size="lg"
                      onClick={handleConfirmarAssinatura}
                      disabled={submetendo}
                      className="w-full sm:w-auto bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-bold text-sm px-6 h-11 shadow-sm gap-2"
                    >
                      {submetendo ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Processando Assinatura...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          {isPacote && indiceDocAtual < totalDocumentos - 1
                            ? 'Assinar e Avançar para o Próximo'
                            : 'Assinar e Finalizar Aprovação'}
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

        {/* NAVEGAÇÃO INFERIOR PARA REVISÃO NO PACOTE */}
        {!loading && isPacote && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
            <Button
              size="sm"
              variant="outline"
              disabled={indiceDocAtual === 0}
              onClick={() => setIndiceDocAtual((prev) => Math.max(0, prev - 1))}
              className="text-xs border-slate-300 text-slate-700 h-9 gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Documento Anterior
            </Button>

            <span className="text-xs text-slate-500 font-medium">
              Documento {indiceDocAtual + 1} de {totalDocumentos}
            </span>

            <Button
              size="sm"
              variant="outline"
              disabled={indiceDocAtual >= totalDocumentos - 1}
              onClick={() => setIndiceDocAtual((prev) => Math.min(totalDocumentos - 1, prev + 1))}
              className="text-xs border-slate-300 text-slate-700 h-9 gap-1.5"
            >
              Próximo Documento
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </main>

      {/* Rodapé da Página Pública */}
      <footer className="w-full bg-white border-t border-slate-200 py-4 px-4 text-center text-xs text-slate-500 mt-auto">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Infolegis Cursos &bull; Sidrolândia - MS &bull; CNPJ 22.587.394/0001-69</span>
          <span className="text-[11px] text-slate-400">
            Ambiente Seguro de Assinatura e Formalização de Matrículas
          </span>
        </div>
      </footer>
    </div>
  )
}
