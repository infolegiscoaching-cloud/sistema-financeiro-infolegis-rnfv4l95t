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

  // Ação de gerar o link de assinatura (individual ou em lote)
  const handleGerarLink = async () => {
    if (!aluno) return
    setGerandoLink(true)
    try {
      const baseUrl = window.location.origin

      if (isLote && documentosLote && documentosLote.length > 0) {
        // Envio em lote dos 3 documentos
        const inputs = documentosLote.map((doc) => ({
          matricula_id: aluno.id,
          tipo_documento: doc.tipo,
          titulo_documento: doc.titulo,
          contratante_nome: contratanteNome,
          contratante_cpf: contratanteCpf,
          contratante_telefone: telefone,
          contratante_email: email,
          html_documento: doc.html,
        }))

        const records = await assinaturasService.criarLoteParaEnvio(inputs)

        const itensFormatados = records.map((rec) => ({
          tipo: rec.tipo_documento,
          titulo: rec.titulo_documento || 'Documento',
          token: rec.token_unico,
          linkLeitura: `${baseUrl}/assinar/${rec.token_unico}`,
          linkAprovacaoRapida: `${baseUrl}/assinar/${rec.token_unico}?acao=aprovar`,
        }))

        setItensPacoteGerados(itensFormatados)
        // Define o primeiro link como fallback caso algum lugar espere link único
        if (itensFormatados.length > 0) {
          setLinkGerado(itensFormatados[0].linkLeitura)
          setLinkAprovacaoRapida(itensFormatados[0].linkAprovacaoRapida)
        }

        toast({
          title: 'Documentos gerados para assinatura!',
          description: `Os ${records.length} documentos da matrícula foram registrados e vinculados com sucesso.`,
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

  // Mensagens prontas
  const textoWhatsApp = useMemo(() => {
    if (!linkGerado && itensPacoteGerados.length === 0) return ''

    if (itensPacoteGerados.length > 0) {
      return gerarTextoMensagemWhatsApp({
        contratanteNome,
        tituloDocumento,
        linkLeitura: itensPacoteGerados[0]?.linkLeitura || '',
        linkAprovacaoRapida: itensPacoteGerados[0]?.linkAprovacaoRapida || '',
        itensPacote: itensPacoteGerados.map((item) => ({
          tipo: item.tipo,
          titulo: item.titulo,
          linkLeitura: item.linkLeitura,
          linkAprovacaoRapida: item.linkAprovacaoRapida,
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
  }, [linkGerado, linkAprovacaoRapida, itensPacoteGerados, contratanteNome, tituloDocumento])

  const textoEmail = useMemo(() => {
    if (!linkGerado && itensPacoteGerados.length === 0) return ''

    if (itensPacoteGerados.length > 0) {
      return gerarTextoEmail({
        contratanteNome,
        tituloDocumento,
        linkLeitura: itensPacoteGerados[0]?.linkLeitura || '',
        linkAprovacaoRapida: itensPacoteGerados[0]?.linkAprovacaoRapida || '',
        itensPacote: itensPacoteGerados.map((item) => ({
          tipo: item.tipo,
          titulo: item.titulo,
          linkLeitura: item.linkLeitura,
          linkAprovacaoRapida: item.linkAprovacaoRapida,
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
  }, [linkGerado, linkAprovacaoRapida, itensPacoteGerados, contratanteNome, tituloDocumento])

  // Link wa.me
  const foneLimpo = limparTelefoneWhatsApp(telefone)
  const linkWaMe = foneLimpo
    ? `https://wa.me/${foneLimpo}?text=${encodeURIComponent(textoWhatsApp)}`
    : `https://wa.me/?text=${encodeURIComponent(textoWhatsApp)}`

  // Copiar link simples
  const handleCopiarLink = () => {
    if (!linkGerado) return
    navigator.clipboard.writeText(linkGerado)
    setCopiadoLink(true)
    toast({
      title: 'Link copiado!',
      description: 'Link público copiado para a área de transferência.',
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
      <DialogContent className="max-w-xl bg-white border-[#E5E9F0] p-0 overflow-hidden">
        <DialogHeader className="p-5 pb-4 bg-slate-50 border-b border-[#E5E9F0]">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shrink-0">
              <Share2 className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
                Enviar para Assinatura Digital
                <Badge className="bg-blue-100 text-[#0F4C81] border-0 text-[10px] font-semibold">
                  WhatsApp & E-mail
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
                {isLote && documentosLote && documentosLote.length > 0 ? (
                  <>
                    Pacote com{' '}
                    <strong className="text-slate-700">
                      {documentosLote.length} documentos de matrícula
                    </strong>{' '}
                    &bull; Aluno: <strong>{aluno?.nome}</strong>
                  </>
                ) : (
                  <>
                    Documento: <strong className="text-slate-700">{tituloDocumento}</strong> &bull;
                    Aluno: <strong>{aluno?.nome}</strong>
                  </>
                )}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Se ainda não gerou o link */}
          {!linkGerado && itensPacoteGerados.length === 0 && (
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-50/60 rounded-lg border border-blue-200 text-xs text-slate-700 space-y-1 leading-relaxed">
                <span className="font-semibold text-[#0F4C81] block">
                  {isLote
                    ? 'Envio do pacote completo de matrícula:'
                    : 'Como funciona o envio sem integração externa:'}
                </span>
                {isLote ? (
                  <>
                    <p>
                      1. O sistema cria links públicos seguros para os{' '}
                      <strong>{documentosLote?.length || 3} documentos de uma vez</strong> (Ficha
                      Cadastral, Contrato e Termo de Boletos).
                    </p>
                    <p>
                      2. Gera uma <strong>mensagem pronta unificada</strong> para WhatsApp e E-mail
                      com os links e ações de cada documento.
                    </p>
                    <p>
                      3. O contratante assina cada documento com registro individual e seguro no
                      sistema.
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
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                  <span className="text-xs font-bold text-slate-700 block">
                    Documentos incluídos no pacote ({documentosLote.length}):
                  </span>
                  <div className="space-y-1.5">
                    {documentosLote.map((doc, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 text-xs text-slate-700 bg-white p-2 rounded border border-slate-200"
                      >
                        <FileCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span className="font-semibold">{doc.titulo}</span>
                        <Badge
                          variant="outline"
                          className="text-[10px] ml-auto uppercase text-slate-500"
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
                  <Label htmlFor="whats-input" className="text-xs font-semibold text-slate-700">
                    WhatsApp do Contratante
                  </Label>
                  <Input
                    id="whats-input"
                    type="text"
                    placeholder="(67) 99999-9999"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    className="h-9 text-xs border-slate-300"
                  />
                  <span className="text-[10px] text-slate-400">
                    Usado para abrir a conversa wa.me
                  </span>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email-input" className="text-xs font-semibold text-slate-700">
                    E-mail do Contratante
                  </Label>
                  <Input
                    id="email-input"
                    type="email"
                    placeholder="cliente@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-9 text-xs border-slate-300"
                  />
                  <span className="text-[10px] text-slate-400">Para envio de texto por e-mail</span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 flex items-center justify-between">
                <span>Destinatário da Assinatura:</span>
                <strong className="text-slate-800">{contratanteNome}</strong>
              </div>

              <Button
                onClick={handleGerarLink}
                disabled={gerandoLink}
                className="w-full bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold text-xs h-10 shadow-xs gap-2"
              >
                {gerandoLink ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Gerando link seguro...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Gerar Link e Mensagens Prontas
                  </>
                )}
              </Button>
            </div>
          )}

          {/* Após gerar o link */}
          {(linkGerado || itensPacoteGerados.length > 0) && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                  <FileCheck className="h-4 w-4 text-emerald-600" />
                  {itensPacoteGerados.length > 1
                    ? `${itensPacoteGerados.length} documentos gerados e registrados!`
                    : 'Link gerado e registrado no sistema!'}
                </div>
                <Badge className="bg-emerald-600 text-white text-[10px] border-0">
                  Aguardando Assinatura
                </Badge>
              </div>

              {/* Bloco 1: WhatsApp Direto */}
              <div className="p-4 bg-[#25D366]/10 border border-[#25D366]/30 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-emerald-700" />
                    <span className="text-xs font-bold text-emerald-950">Enviar via WhatsApp</span>
                  </div>
                  {telefone && (
                    <span className="text-[11px] font-medium text-emerald-800">
                      Para: {telefone}
                    </span>
                  )}
                </div>

                <div className="text-[11px] text-emerald-900 bg-white/80 p-2.5 rounded border border-emerald-200 whitespace-pre-wrap font-sans max-h-36 overflow-y-auto">
                  {textoWhatsApp}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <a href={linkWaMe} target="_blank" rel="noreferrer" className="flex-1">
                    <Button
                      size="sm"
                      className="w-full text-xs bg-[#25D366] hover:bg-[#20bd5a] text-white font-bold h-9 shadow-xs gap-1.5"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Abrir no WhatsApp Web / App
                    </Button>
                  </a>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleCopiarWhats}
                    className="text-xs border-emerald-300 text-emerald-900 hover:bg-emerald-100 h-9 shrink-0"
                  >
                    {copiadoWhats ? (
                      <>
                        <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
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
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-[#0F4C81]" />
                    <span className="text-xs font-bold text-slate-800">
                      Mensagem Pronta para E-mail
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleCopiarEmail}
                    className="h-7 text-xs text-[#0F4C81] hover:bg-blue-50 font-medium"
                  >
                    {copiadoEmail ? (
                      <>
                        <Check className="h-3 w-3 mr-1 text-emerald-600" />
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
                  className="text-xs bg-white text-slate-700 min-h-[90px] border-slate-300 font-sans"
                />
              </div>

              {/* Bloco 3: Links diretos para teste ou cópia individual */}
              {itensPacoteGerados.length > 0 ? (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <span className="text-xs font-bold text-slate-700 block">
                    Links individuais por documento gerado:
                  </span>
                  <div className="space-y-1.5">
                    {itensPacoteGerados.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-2 bg-white rounded border border-slate-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="truncate flex-1">
                          <strong className="text-slate-800 block truncate">{item.titulo}</strong>
                          <span className="text-[10px] text-slate-500 font-mono truncate block">
                            {item.linkLeitura}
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
                                title: 'Link copiado!',
                                description: `Link de ${item.titulo} copiado.`,
                              })
                              setTimeout(() => setCopiadoItemIdx(null), 2000)
                            }}
                            className="h-7 px-2 text-xs border-slate-300"
                          >
                            {copiadoItemIdx === idx ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </Button>
                          <a href={item.linkLeitura} target="_blank" rel="noreferrer">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-[#0F4C81]"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </Button>
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                  <div className="truncate text-xs text-slate-600">
                    <span className="font-semibold text-slate-700 block">
                      Link direto do documento:
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono truncate block">
                      {linkGerado}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleCopiarLink}
                      className="h-8 text-xs border-slate-300"
                    >
                      {copiadoLink ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <a href={linkGerado} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="ghost" className="h-8 text-xs text-[#0F4C81]">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="p-3 sm:p-4 bg-slate-50 border-t border-[#E5E9F0] flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            {linkGerado || itensPacoteGerados.length > 0
              ? 'Status: Enviado / Aguardando assinatura'
              : 'Preencha e gere os links'}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleOpenChange(false)}
            className="text-xs text-slate-700"
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
