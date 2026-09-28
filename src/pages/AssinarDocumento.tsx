import { useState, useEffect, useRef } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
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
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Info,
  Calendar,
  UserCheck,
  Check,
  ExternalLink,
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

export default function AssinarDocumento() {
  const { token } = useParams<{ token: string }>()
  const [searchParams] = useSearchParams()
  const acaoInicial = searchParams.get('acao') // se ?acao=aprovar -> aprovação rápida direta
  const { toast } = useToast()

  const [loading, setLoading] = useState(true)
  const [documento, setDocumento] = useState<InfoDocumentoPublico | null>(null)
  const [erroCarregamento, setErroCarregamento] = useState<string | null>(null)

  // Estado da assinatura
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
  const [sucessoAssinatura, setSucessoAssinatura] = useState(false)

  // Recusa
  const [mostrandoRecusa, setMostrandoRecusa] = useState(false)
  const [motivoRecusa, setMotivoRecusa] = useState('')
  const [submetendoRecusa, setSubmetendoRecusa] = useState(false)
  const [sucessoRecusa, setSucessoRecusa] = useState(false)

  // Cópia da confirmação pós-assinatura
  const [copiadoTexto, setCopiadoTexto] = useState(false)
  const [copiadoEmail, setCopiadoEmail] = useState(false)

  const secaoAssinaturaRef = useRef<HTMLDivElement | null>(null)
  const documentoContainerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!token) {
      setErroCarregamento('Token do documento não informado na URL.')
      setLoading(false)
      return
    }

    const carregar = async () => {
      setLoading(true)
      try {
        const doc = await assinaturasService.obterPublicoPorToken(token)
        setDocumento(doc)
        setAssinaturaData((prev) => ({
          ...prev,
          nome: doc.contratante_nome || '',
        }))

        // Se a url veio com acao=aprovar, rola automaticamente para o bloco de assinatura após renderizar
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

    carregar()
  }, [token, acaoInicial])

  // Rolar até a assinatura
  const handleRolarParaAssinatura = () => {
    secaoAssinaturaRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  // Submeter assinatura e aprovação
  const handleConfirmarAssinatura = async () => {
    if (!token) return

    const nomeFinal = (assinaturaData.nome || documento?.contratante_nome || '').trim()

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
        description: 'Por favor, desenhe sua assinatura no campo indicado antes de confirmar.',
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
        token,
        assinatura_nome: nomeFinal,
        assinatura_imagem: assinaturaData.imagemBase64,
        assinatura_modo: 'desenhar',
      })

      setSucessoAssinatura(true)
      toast({
        title: 'Documento assinado com sucesso! 🎉',
        description: 'Sua assinatura e aprovação foram registradas com data e hora.',
      })

      // Recarrega documento atualizado
      const docAtualizado = await assinaturasService.obterPublicoPorToken(token)
      setDocumento(docAtualizado)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao assinar documento',
        description: error?.message || 'Não foi possível registrar a assinatura.',
        variant: 'destructive',
      })
    } finally {
      setSubmittingFalseSafe()
    }
  }

  const setSubmittingFalseSafe = () => {
    setSubmetendo(false)
  }

  // Recusar documento
  const handleRecusar = async () => {
    if (!token) return
    if (!motivoRecusa.trim()) {
      toast({
        title: 'Justificativa obrigatória',
        description: 'Por favor, descreva o motivo da recusa do documento.',
        variant: 'destructive',
      })
      return
    }

    setSubmetendoRecusa(true)
    try {
      await assinaturasService.recusarPublico({
        token,
        motivo: motivoRecusa.trim(),
      })

      setSucessoRecusa(true)
      toast({
        title: 'Recusa registrada',
        description: 'A administração da Infolegis foi informada sobre sua justificativa.',
      })

      const docAtualizado = await assinaturasService.obterPublicoPorToken(token)
      setDocumento(docAtualizado)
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

  // Abertura do WhatsApp wa.me pós-assinatura (Requisito 8: enviar de volta cópia/link assinado)
  const linkDocumentoAssinado = window.location.href.split('?')[0]
  const telefoneLimpo = documento ? limparTelefoneWhatsApp(documento.contratante_telefone) : ''
  const mensagemConfirmacao = documento
    ? gerarTextoConfirmacaoAssinado({
        contratanteNome: documento.contratante_nome,
        tituloDocumento: documento.titulo_documento || 'Documento de Matrícula',
        linkDocumento: linkDocumentoAssinado,
      })
    : ''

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
    const textoEmail = `Olá, ${documento?.contratante_nome}!\n\nConfirmamos a aprovação e assinatura digital do documento "${documento?.titulo_documento}".\n\nSua via assinada está acessível no link:\n${linkDocumentoAssinado}\n\nAtenciosamente,\nInfolegis Cursos`
    navigator.clipboard.writeText(textoEmail)
    setCopiadoEmail(true)
    toast({
      title: 'Texto de e-mail copiado!',
      description: 'Cole no seu aplicativo de e-mail favorito.',
    })
    setTimeout(() => setCopiadoEmail(false), 2500)
  }

  const handleImprimir = () => {
    window.print()
  }

  // HTML com a assinatura do contratante injetada se já estiver assinado
  const htmlParaExibir = (() => {
    if (!documento?.html_documento) return ''
    if (documento.status !== 'assinado_aprovado' || !documento.assinatura_imagem) {
      return documento.html_documento
    }

    // Injetar selo de assinatura digital no final ou substituir campo de assinatura
    const seloAssinatura = `
      <div style="margin: 24px 0; padding: 16px; border: 2px solid #16a34a; background-color: #f0fdf4; border-radius: 8px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #bbf7d0; padding-bottom: 8px; margin-bottom: 12px;">
          <span style="font-weight: 700; color: #166534; font-size: 14px;">✔ DOCUMENTO ASSINADO DIGITALMENTE</span>
          <span style="font-size: 12px; color: #15803d;">Infolegis Autenticidade Digital</span>
        </div>
        <div style="display: flex; align-items: center; gap: 20px; flex-wrap: wrap;">
          <div style="background: #ffffff; padding: 8px 16px; border: 1px solid #86efac; border-radius: 6px;">
            <img src="${documento.assinatura_imagem}" alt="Assinatura" style="max-height: 55px; max-width: 220px; object-fit: contain;" />
          </div>
          <div style="font-size: 12px; color: #1f2937; line-height: 1.5;">
            <div><strong>Assinante:</strong> ${documento.assinatura_nome || documento.contratante_nome}</div>
            <div><strong>Data e Hora:</strong> ${formatarDataHora(documento.assinado_em || '')}</div>
            <div><strong>Identificador Único:</strong> <span style="font-family: monospace;">${documento.token_unico}</span></div>
            <div><strong>Status:</strong> Aprovado e Registrado</div>
          </div>
        </div>
      </div>
    `
    return `${documento.html_documento}<div class="doc-page-assinatura-extra" style="max-width: 210mm; margin: 16px auto; padding: 0 16px;">${seloAssinatura}</div>`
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
            {documento && (
              <Badge
                className={`text-xs px-2.5 py-1 font-semibold ${
                  documento.status === 'assinado_aprovado'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : documento.status === 'recusado'
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : 'bg-amber-100 text-amber-800 border-amber-300'
                }`}
              >
                {documento.status === 'assinado_aprovado' && '✓ Assinado e Aprovado'}
                {documento.status === 'recusado' && '✕ Recusado'}
                {documento.status !== 'assinado_aprovado' &&
                  documento.status !== 'recusado' &&
                  'Aguardando sua Assinatura'}
              </Badge>
            )}

            {documento?.status === 'assinado_aprovado' && (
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

            {documento &&
              documento.status !== 'assinado_aprovado' &&
              documento.status !== 'recusado' && (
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
      <main className="w-full max-w-4xl px-3 sm:px-6 py-6 space-y-6">
        {/* Estado 1: Carregando */}
        {loading && (
          <Card className="p-12 text-center bg-white border-[#E5E9F0]">
            <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-800">Carregando documento...</h3>
            <p className="text-xs text-slate-500 mt-1">
              Validando autenticidade do link e preparando a visualização.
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

        {/* Estado 3: Sucesso pós-assinatura (Banner de confirmação com WhatsApp e E-mail prontos) */}
        {!loading && documento && documento.status === 'assinado_aprovado' && (
          <Card className="border-emerald-300 bg-emerald-50/70 p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-emerald-900">
                    Documento Assinado e Aprovado com Sucesso!
                  </h3>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    Assinado por <strong>{documento.assinatura_nome}</strong> em{' '}
                    {formatarDataHora(documento.assinado_em || '')}.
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
                      Copiar texto WhatsApp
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
                      Copiar texto E-mail
                    </>
                  )}
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Estado 4: Recusado */}
        {!loading && documento && documento.status === 'recusado' && (
          <Card className="border-rose-300 bg-rose-50/70 p-5">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <XCircle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-rose-900">Documento Recusado</h3>
                <p className="text-xs text-rose-700">
                  Este documento foi recusado em {formatarDataHora(documento.recusado_em || '')}.
                </p>
                {documento.recusado_motivo && (
                  <p className="text-xs text-rose-800 bg-white/70 p-2.5 rounded border border-rose-200 mt-2">
                    <strong>Motivo informado:</strong> {documento.recusado_motivo}
                  </p>
                )}
              </div>
            </div>
          </Card>
        )}

        {/* Card Informativo com dados da contratação */}
        {!loading && documento && (
          <Card className="border-[#E5E9F0] bg-white p-4 sm:p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">
                  Documento Oficial
                </span>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                  {documento.titulo_documento || 'Documento de Matrícula'}
                </h1>
                <p className="text-slate-600 text-xs mt-0.5">
                  Contratante / Aluno:{' '}
                  <strong className="text-slate-800">{documento.contratante_nome}</strong>
                  {documento.contratante_cpf && ` • CPF: ${documento.contratante_cpf}`}
                </p>
              </div>

              {documento.status !== 'assinado_aprovado' && documento.status !== 'recusado' && (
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
            {mostrandoRecusa && documento.status !== 'assinado_aprovado' && (
              <div className="mt-4 pt-4 border-t border-slate-200 space-y-3 bg-rose-50/50 p-4 rounded-lg border border-rose-200">
                <div className="flex items-center gap-2 text-rose-800 text-xs font-semibold">
                  <AlertTriangle className="h-4 w-4" />
                  Informe o motivo da recusa deste documento:
                </div>
                <Textarea
                  placeholder="Descreva aqui o motivo (ex: erro no valor, necessidade de alteração de dados, desistência, etc.)"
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

        {/* Visualização Completa do Documento (HTML Renderizado na íntegra) */}
        {!loading && documento && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 px-1">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <FileText className="h-4 w-4 text-[#0F4C81]" />
                Conteúdo na Íntegra para Leitura:
              </span>
              <span className="text-[11px]">
                {documento.status === 'assinado_aprovado'
                  ? 'Exibindo via assinada'
                  : 'Role para ler e assinar ao final'}
              </span>
            </div>

            <div
              ref={documentoContainerRef}
              className="bg-white shadow-md border border-slate-300 rounded-lg p-2 sm:p-6 overflow-x-auto flex flex-col items-center"
            >
              <div
                dangerouslySetInnerHTML={{ __html: htmlParaExibir }}
                className="w-full max-w-[820px] bg-white text-slate-800"
              />
            </div>
          </div>
        )}

        {/* SEÇÃO DE ASSINATURA DIGITAL E APROVAÇÃO (Requisitos 4, 5, 6, 7) */}
        {!loading &&
          documento &&
          documento.status !== 'assinado_aprovado' &&
          documento.status !== 'recusado' && (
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
                        Assinatura Digital e Aprovação
                      </CardTitle>
                      <CardDescription className="text-xs text-slate-500 mt-0.5">
                        Desenhe sua assinatura com o dedo ou mouse e confirme a aprovação do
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
                        {documento.contratante_nome}
                      </span>
                      {documento.contratante_cpf && (
                        <span className="text-slate-500 ml-2">
                          (CPF: {documento.contratante_cpf})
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

                  {/* Componente Pad simplificado apenas com campo de desenho */}
                  <AssinaturaPad
                    nomeInicial={documento.contratante_nome}
                    onChange={(resultado) => {
                      setAssinaturaData(resultado)
                    }}
                  />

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
                        <strong className="text-slate-900">
                          {documento.contratante_nome || 'o contratante'}
                        </strong>
                        , li os termos deste documento e manifesto minha expressa concordância com
                        todas as condições nele descritas, aprovando e assinando digitalmente nesta
                        data.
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
                          Assinar e Aprovar Documento
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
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
