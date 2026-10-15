import { useState, useMemo } from 'react'
import type { FC } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import type { Aluno, TipoDocumentoAssinatura } from '@/types/financeiro'
import {
  assinaturasService,
  limparTelefoneWhatsApp,
  gerarTextoMensagemWhatsApp,
  gerarTextoEmail,
} from '@/services/assinaturas'
import {
  Send,
  Copy,
  ExternalLink,
  MessageSquare,
  Mail,
  Check,
  Loader2,
  FileCheck,
  ShieldCheck,
  Share2,
  Link as LinkIcon,
} from 'lucide-react'

export interface ItemDocumentoEnvio {
  tipo: TipoDocumentoAssinatura
  titulo: string
  html: string
}

export interface EnviarAssinaturaModalProps {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  aluno: Aluno | null
  tipoDocumento: TipoDocumentoAssinatura
  tituloDocumento: string
  htmlDocumento: string
  documentosLote?: ItemDocumentoEnvio[]
  onEnviadoComSucesso?: () => void
}

export const EnviarAssinaturaModal: FC<EnviarAssinaturaModalProps> = ({
  aberto,
  onOpenChange,
  aluno,
  tipoDocumento,
  tituloDocumento,
  htmlDocumento,
  documentosLote,
  onEnviadoComSucesso,
}) => {
  const { toast } = useToast()

  const [telefone, setTelefone] = useState(aluno?.telefone || '')
  const [email, setEmail] = useState(aluno?.email || '')
  const [gerandoLink, setGerandoLink] = useState(false)
  const [linkGerado, setLinkGerado] = useState<string | null>(null)
  const [linkAprovacaoRapida, setLinkAprovacaoRapida] = useState<string | null>(null)
  const [pacoteTokenGerado, setPacoteTokenGerado] = useState<string | null>(null)
  const [itensPacoteGerados, setItensPacoteGerados] = useState<
    Array<{
      tipo: TipoDocumentoAssinatura
      titulo: string
      token: string
      linkLeitura: string
      linkAprovacaoRapida: string
    }>
  >([])
  const [copiadoLink, setCopiadoLink] = useState(false)
  const [copiadoWhats, setCopiadoWhats] = useState(false)
  const [copiadoEmail, setCopiadoEmail] = useState(false)
  const [copiadoItemIdx, setCopiadoItemIdx] = useState<number | null>(null)

  // Atualiza telefone e email quando aluno mudar
  useMemo(() => {
    if (aluno) {
      setTelefone(aluno.telefone || '')
      setEmail(aluno.email || '')
    }
  }, [aluno])

  // Se fechar, limpa links gerados após delay
  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setTimeout(() => {
        setLinkGerado(null)
        setLinkAprovacaoRapida(null)
        setPacoteTokenGerado(null)
        setItensPacoteGerados([])
      }, 300)
    }
    onOpenChange(open)
  }

  const contratanteNome =
    aluno?.menor_ou_dependente && aluno?.nome_responsavel
      ? aluno.nome_responsavel
      : aluno?.nome || ''

  const contratanteCpf =
    aluno?.menor_ou_dependente && aluno?.cpf_responsavel ? aluno.cpf_responsavel : aluno?.cpf || ''

  const isLote = Boolean(documentosLote && documentosLote.length > 0)

  // Ação de gerar o link de assinatura (individual ou em lote via PACOTE ÚNICO)
  const handleGerarLink = async () => {
    if (!aluno) return
    setGerandoLink(true)
    try {
      const baseUrl = window.location.origin

      if (isLote && documentosLote && documentosLote.length > 0) {
        // Envio do PACOTE COMPLETO: gera UM LINK ÚNICO de pacote e registra cada documento individualmente
        const inputs = documentosLote.map((doc, idx) => ({
          matricula_id: aluno.id,
          tipo_documento: doc.tipo,
          titulo_documento: doc.titulo,
          contratante_nome: contratanteNome,
          contratante_cpf: contratanteCpf,
          contratante_telefone: telefone,
          contratante_email: email,
          html_documento: doc.html,
          pacote_ordem: idx + 1,
        }))

        const resultadoPacote = await assinaturasService.criarPacoteParaEnvio(inputs)

        const linkUnicoDoPacote = `${baseUrl}/assinar/${resultadoPacote.pacote_token}`

        const itensFormatados = resultadoPacote.documentos.map((rec) => ({
          tipo: rec.tipo_documento,
          titulo: rec.titulo_documento || 'Documento',
          token: rec.token_unico,
          linkLeitura: `${baseUrl}/assinar/${rec.token_unico}`,
          linkAprovacaoRapida: `${baseUrl}/assinar/${rec.token_unico}?acao=aprovar`,
        }))

        setPacoteTokenGerado(resultadoPacote.pacote_token)
        setLinkGerado(linkUnicoDoPacote)
        setLinkAprovacaoRapida(`${linkUnicoDoPacote}?acao=aprovar`)
        setItensPacoteGerados(itensFormatados)

        toast({
          title: 'Link único do pacote gerado com sucesso!',
          description: `Os ${resultadoPacote.documentos.length} documentos da matrícula foram vinculados ao link único de assinatura.`,
        })
      } else {
        // Envio individual de um único documento
        const rec = await assinaturasService.criarParaEnvio({
          matricula_id: aluno.id,
          tipo_documento: tipoDocumento,
          titulo_documento: tituloDocumento,
          contratante_nome: contratanteNome,
          contratante_cpf: contratanteCpf,
          contratante_telefone: telefone,
          contratante_email: email,
          html_documento: htmlDocumento,
        })

        const urlCompleta = `${baseUrl}/assinar/${rec.token_unico}`
        const urlAprovacao = `${baseUrl}/assinar/${rec.token_unico}?acao=aprovar`

        setPacoteTokenGerado(null)
        setLinkGerado(urlCompleta)
        setLinkAprovacaoRapida(urlAprovacao)
        setItensPacoteGerados([])

        toast({
          title: 'Link de assinatura gerado!',
          description: 'Pronto para enviar por WhatsApp ou E-mail.',
        })
      }

      if (onEnviadoComSucesso) {
        onEnviadoComSucesso()
      }
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao gerar assinatura',
        description: error?.message || 'Falha ao salvar no banco de dados.',
        variant: 'destructive',
      })
    } finally {
      setGerandoLink(false)
    }
  }

  // Mensagens prontas (WhatsApp e E-mail levam o LINK ÚNICO)
  const textoWhatsApp = useMemo(() => {
    if (!linkGerado) return ''

    if (isLote && itensPacoteGerados.length > 0) {
      return gerarTextoMensagemWhatsApp({
        contratanteNome,
        tituloDocumento,
        linkLeitura: linkGerado,
        linkAprovacaoRapida: linkAprovacaoRapida || linkGerado,
        linkPacoteUnico: linkGerado,
        itensPacote: itensPacoteGerados.map((item) => ({
          tipo: item.tipo,
          titulo: item.titulo,
        })),
      })
    }

    if (!linkGerado || !linkAprovacaoRapida) return ''
    return gerarTextoMensagemWhatsApp({
      contratanteNome,
      tituloDocumento,
      linkLeitura: linkGerado,
      linkAprovacaoRapida,
    })
  }, [
    linkGerado,
    linkAprovacaoRapida,
    isLote,
    itensPacoteGerados,
    contratanteNome,
    tituloDocumento,
  ])

  const textoEmail = useMemo(() => {
    if (!linkGerado) return ''

    if (isLote && itensPacoteGerados.length > 0) {
      return gerarTextoEmail({
        contratanteNome,
        tituloDocumento,
        linkLeitura: linkGerado,
        linkAprovacaoRapida: linkAprovacaoRapida || linkGerado,
        linkPacoteUnico: linkGerado,
        itensPacote: itensPacoteGerados.map((item) => ({
          tipo: item.tipo,
          titulo: item.titulo,
        })),
      })
    }

    if (!linkGerado || !linkAprovacaoRapida) return ''
    return gerarTextoEmail({
      contratanteNome,
      tituloDocumento,
      linkLeitura: linkGerado,
      linkAprovacaoRapida,
    })
  }, [
    linkGerado,
    linkAprovacaoRapida,
    isLote,
    itensPacoteGerados,
    contratanteNome,
    tituloDocumento,
  ])

  // Link wa.me
  const foneLimpo = limparTelefoneWhatsApp(telefone)
  const linkWaMe = foneLimpo
    ? `https://wa.me/${foneLimpo}?text=${encodeURIComponent(textoWhatsApp)}`
    : `https://wa.me/?text=${encodeURIComponent(textoWhatsApp)}`

  // Copiar link único
  const handleCopiarLink = () => {
    if (!linkGerado) return
    navigator.clipboard.writeText(linkGerado)
    setCopiadoLink(true)
    toast({
      title: 'Link único copiado!',
      description: isLote
        ? 'Link único do pacote copiado para a área de transferência.'
        : 'Link público copiado para a área de transferência.',
    })
    setTimeout(() => setCopiadoLink(false), 2000)
  }

  // Copiar mensagem completa do WhatsApp
  const handleCopiarWhats = () => {
    if (!textoWhatsApp) return
    navigator.clipboard.writeText(textoWhatsApp)
    setCopiadoWhats(true)
    toast({ title: 'Mensagem pronta copiada!', description: 'Cole no WhatsApp do contratante.' })
    setTimeout(() => setCopiadoWhats(false), 2000)
  }

  // Copiar mensagem de e-mail
  const handleCopiarEmail = () => {
    if (!textoEmail) return
    navigator.clipboard.writeText(textoEmail)
    setCopiadoEmail(true)
    toast({ title: 'E-mail pronto copiado!', description: 'Cole no seu provedor de e-mail.' })
    setTimeout(() => setCopiadoEmail(false), 2000)
  }

  return (
    <Dialog open={aberto} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl bg-[#151821] border-[#222736] text-slate-100 p-0 overflow-hidden shadow-2xl">
        <DialogHeader className="p-5 pb-4 bg-[#0B0C11]/80 border-b border-[#222736]">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
              <Share2 className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-slate-100 flex items-center gap-2">
                Enviar para Assinatura Digital
                <Badge className="bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 text-[10px] font-semibold">
                  {isLote ? 'Link Único de Pacote' : 'WhatsApp & E-mail'}
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400 mt-0.5">
                {isLote && documentosLote && documentosLote.length > 0 ? (
                  <>
                    Pacote com{' '}
                    <strong className="text-slate-200">
                      {documentosLote.length} documentos de matrícula
                    </strong>{' '}
                    &bull; Aluno: <strong className="text-slate-200">{aluno?.nome}</strong>
                  </>
                ) : (
                  <>
                    Documento: <strong className="text-slate-200">{tituloDocumento}</strong> &bull;
                    Aluno: <strong className="text-slate-200">{aluno?.nome}</strong>
                  </>
                )}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto bg-[#151821]">
          {/* Se ainda não gerou o link */}
          {!linkGerado && (
            <div className="space-y-4">
              <div className="p-3.5 bg-[#0B0C11] rounded-lg border border-[#222736] text-xs text-slate-300 space-y-1 leading-relaxed">
                <span className="font-semibold text-[#D4AF37] block">
                  {isLote
                    ? 'Como funciona o Link Único do Pacote:'
                    : 'Como funciona o envio sem integração externa:'}
                </span>
                {isLote ? (
                  <>
                    <p>
                      1. O sistema cria <strong>um único link de assinatura</strong> para os{' '}
                      <strong>{documentosLote?.length || 3} documentos de uma vez</strong> (Ficha
                      Cadastral, Contrato e Termo de Boletos quando houver).
                    </p>
                    <p>
                      2. Numa só tela, o contratante{' '}
                      <strong>lê e assina os documentos em sequência</strong> (com desenho manual,
                      sem alternar de página).
                    </p>
                    <p>
                      3. Cada documento mantém seu <strong>registro individual independente</strong>{' '}
                      no painel de Assinaturas (IP, carimbo de tempo, status e assinatura).
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      1. O sistema cria um <strong>link público seguro</strong> exclusivo para este
                      documento.
                    </p>
                    <p>
                      2. Você clica em <strong>Abrir no WhatsApp</strong> ou copia a{' '}
                      <strong>mensagem pronta</strong> para enviar diretamente pelo seu próprio
                      WhatsApp ou e-mail.
                    </p>
                    <p>
                      3. O contratante abre no celular ou computador, lê na íntegra e assina
                      digitalmente.
                    </p>
                  </>
                )}
              </div>

              {/* Lista dos documentos a enviar se for lote */}
              {isLote && documentosLote && documentosLote.length > 0 && (
                <div className="p-3 bg-[#0B0C11] rounded-lg border border-[#222736] space-y-2">
                  <span className="text-xs font-bold text-slate-200 block">
                    Documentos incluídos no pacote ({documentosLote.length}):
                  </span>
                  <div className="space-y-1.5">
                    {documentosLote.map((doc, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 text-xs text-slate-200 bg-[#151821] p-2 rounded border border-[#222736]"
                      >
                        <FileCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span className="font-semibold">{doc.titulo}</span>
                        <Badge
                          variant="outline"
                          className="text-[10px] ml-auto uppercase text-slate-400 border-[#222736] bg-[#0B0C11]"
                        >
                          {doc.tipo}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <Label htmlFor="whats-input" className="text-xs font-semibold text-slate-300">
                    WhatsApp do Contratante
                  </Label>
                  <Input
                    id="whats-input"
                    type="text"
                    placeholder="(67) 99999-9999"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    className="h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  />
                  <span className="text-[10px] text-slate-400">
                    Usado para abrir a conversa wa.me
                  </span>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email-input" className="text-xs font-semibold text-slate-300">
                    E-mail do Contratante
                  </Label>
                  <Input
                    id="email-input"
                    type="email"
                    placeholder="cliente@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  />
                  <span className="text-[10px] text-slate-400">Para envio de texto por e-mail</span>
                </div>
              </div>

              <div className="p-3 bg-[#0B0C11] border border-[#222736] rounded-lg text-xs text-slate-300 flex items-center justify-between">
                <span className="text-slate-400">Destinatário da Assinatura:</span>
                <strong className="text-slate-100">{contratanteNome}</strong>
              </div>

              <Button
                onClick={handleGerarLink}
                disabled={gerandoLink}
                className="w-full bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold text-xs h-10 shadow-xs gap-2"
              >
                {gerandoLink ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Gerando link seguro...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    {isLote ? 'Gerar Link Único do Pacote' : 'Gerar Link e Mensagens Prontas'}
                  </>
                )}
              </Button>
            </div>
          )}

          {/* Após gerar o link */}
          {linkGerado && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <FileCheck className="h-4 w-4 text-emerald-400" />
                  {isLote
                    ? `Link Único gerado para os ${itensPacoteGerados.length} documentos!`
                    : 'Link gerado e registrado no sistema!'}
                </div>
                <Badge className="bg-emerald-600 text-white text-[10px] border-0">
                  Aguardando Assinatura
                </Badge>
              </div>

              {/* CARD DESTAQUE: LINK ÚNICO DO PACOTE */}
              <div className="p-3.5 bg-[#0B0C11] border-2 border-[#D4AF37]/40 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <LinkIcon className="h-4 w-4 text-[#D4AF37]" />
                    <span className="text-xs font-bold text-slate-100">
                      {isLote ? 'Link Único do Pacote (Sequencial)' : 'Link Direto de Assinatura'}
                    </span>
                  </div>
                  <Badge
                    variant="outline"
                    className="text-[10px] border-[#D4AF37]/40 text-[#D4AF37] font-semibold"
                  >
                    1 Tela &bull; {isLote ? `${itensPacoteGerados.length} Docs` : '1 Doc'}
                  </Badge>
                </div>

                <div className="p-2.5 bg-[#151821] rounded border border-[#222736] flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-slate-200 truncate select-all">
                    {linkGerado}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleCopiarLink}
                      className="h-8 text-xs border-[#222736] bg-[#0B0C11] text-slate-200 hover:bg-[#1a1f2e] gap-1"
                    >
                      {copiadoLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copiado!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copiar Link
                        </>
                      )}
                    </Button>
                    <a href={linkGerado} target="_blank" rel="noreferrer">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-xs text-[#D4AF37] hover:bg-[#D4AF37]/10"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  O contratante lê e assina todos os documentos em sequência nesta URL única.
                </p>
              </div>

              {/* Bloco 1: WhatsApp Direto */}
              <div className="p-4 bg-[#25D366]/10 border border-[#25D366]/30 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-emerald-400" />
                    <span className="text-xs font-bold text-emerald-300">Enviar via WhatsApp</span>
                  </div>
                  {telefone && (
                    <span className="text-[11px] font-medium text-emerald-400">
                      Para: {telefone}
                    </span>
                  )}
                </div>

                <div className="text-[11px] text-emerald-100 bg-[#0B0C11] p-2.5 rounded border border-emerald-500/30 whitespace-pre-wrap font-sans max-h-36 overflow-y-auto">
                  {textoWhatsApp}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <a href={linkWaMe} target="_blank" rel="noreferrer" className="flex-1">
                    <Button
                      size="sm"
                      className="w-full text-xs bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 font-bold h-9 shadow-xs gap-1.5"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Abrir no WhatsApp Web / App
                    </Button>
                  </a>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleCopiarWhats}
                    className="text-xs border-emerald-500/40 text-emerald-300 bg-[#0B0C11] hover:bg-emerald-500/10 h-9 shrink-0"
                  >
                    {copiadoWhats ? (
                      <>
                        <Check className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 mr-1" />
                        Copiar Mensagem
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Bloco 2: E-mail Pronto */}
              <div className="p-4 bg-[#0B0C11] border border-[#222736] rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-[#D4AF37]" />
                    <span className="text-xs font-bold text-slate-200">
                      Mensagem Pronta para E-mail
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleCopiarEmail}
                    className="h-7 text-xs text-[#D4AF37] hover:bg-[#D4AF37]/10 font-medium"
                  >
                    {copiadoEmail ? (
                      <>
                        <Check className="h-3 w-3 mr-1 text-emerald-400" />
                        Texto copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3 mr-1" />
                        Copiar texto do e-mail
                      </>
                    )}
                  </Button>
                </div>

                <Textarea
                  readOnly
                  value={textoEmail}
                  className="text-xs bg-[#151821] text-slate-100 min-h-[90px] border-[#222736] font-sans"
                />
              </div>

              {/* Bloco 3: Links avulsos/individuais opcionais (mantidos caso precise enviar avulso) */}
              {isLote && itensPacoteGerados.length > 0 && (
                <div className="p-3 bg-[#0B0C11] border border-[#222736] rounded-lg space-y-2">
                  <span className="text-xs font-bold text-slate-300 block">
                    Registros individuais gerados (opcional para envio avulso):
                  </span>
                  <div className="space-y-1.5">
                    {itensPacoteGerados.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-2 bg-[#151821] rounded border border-[#222736] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="truncate flex-1">
                          <strong className="text-slate-200 block truncate">{item.titulo}</strong>
                          <span className="text-[10px] text-slate-400 font-mono truncate block">
                            Token: {item.token}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              navigator.clipboard.writeText(item.linkLeitura)
                              setCopiadoItemIdx(idx)
                              toast({
                                title: 'Link individual copiado!',
                                description: `Link avulso de ${item.titulo} copiado.`,
                              })
                              setTimeout(() => setCopiadoItemIdx(null), 2000)
                            }}
                            className="h-7 px-2 text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
                          >
                            {copiadoItemIdx === idx ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </Button>
                          <a href={item.linkLeitura} target="_blank" rel="noreferrer">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-[#D4AF37]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Button>{' '}
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="p-3 sm:p-4 bg-[#0B0C11] border-t border-[#222736] flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            {linkGerado
              ? isLote
                ? `Pacote único gerado (${itensPacoteGerados.length} docs)`
                : 'Link individual gerado'
              : 'Preencha e gere o link'}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleOpenChange(false)}
            className="text-xs border-[#222736] bg-[#151821] text-slate-300 hover:bg-[#1a1f2e]"
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
