import { useState, useEffect, useMemo } from 'react'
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
import { Input } from '@/components/ui/input'
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table'
import { useToast } from '@/hooks/use-toast'
import type { AssinaturaDocumento, Aluno } from '@/types/financeiro'
import {
  assinaturasService,
  limparTelefoneWhatsApp,
  gerarTextoMensagemWhatsApp,
  gerarTextoConfirmacaoAssinado,
} from '@/services/assinaturas'
import { formatarDataHora } from '@/types/financeiro'
import {
  FileCheck,
  Search,
  ExternalLink,
  Send,
  Copy,
  Trash2,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Clock,
  XCircle,
  Check,
  Layers,
} from 'lucide-react'

export interface PainelAssinaturasModalProps {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  alunoFiltro?: Aluno | null
  onAtualizar?: () => void
}

export const PainelAssinaturasModal: FC<PainelAssinaturasModalProps> = ({
  aberto,
  onOpenChange,
  alunoFiltro,
  onAtualizar,
}) => {
  const { toast } = useToast()

  const [lista, setLista] = useState<AssinaturaDocumento[]>([])
  const [carregando, setCarregando] = useState(false)
  const [termoBusca, setTermoBusca] = useState('')
  const [copiadoId, setCopiadoId] = useState<string | null>(null)
  const [excluindoId, setExcluindoId] = useState<string | null>(null)

  const carregarDados = async () => {
    setCarregando(true)
    try {
      if (alunoFiltro?.id) {
        const registros = await assinaturasService.listarPorMatricula(alunoFiltro.id)
        setLista(registros)
      } else {
        const registros = await assinaturasService.listarTodas(150)
        setLista(registros)
      }
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao carregar assinaturas',
        description: 'Não foi possível carregar o histórico de assinaturas.',
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    if (aberto) {
      carregarDados()
    }
  }, [aberto, alunoFiltro])

  const registrosFiltrados = useMemo(() => {
    if (!termoBusca.trim()) return lista
    const t = termoBusca.toLowerCase().trim()
    return lista.filter(
      (item) =>
        item.contratante_nome?.toLowerCase().includes(t) ||
        item.titulo_documento?.toLowerCase().includes(t) ||
        item.token_unico?.toLowerCase().includes(t) ||
        item.pacote_token?.toLowerCase().includes(t) ||
        item.contratante_telefone?.includes(t) ||
        item.status?.toLowerCase().includes(t),
    )
  }, [lista, termoBusca])

  // Obtém o link público correto: se pertencer a um pacote, o link prioritário é o link único do pacote!
  const getLinkAcesso = (item: AssinaturaDocumento) => {
    const baseUrl = window.location.origin
    if (item.pacote_token) {
      return `${baseUrl}/assinar/${item.pacote_token}`
    }
    return `${baseUrl}/assinar/${item.token_unico}`
  }

  // Copiar link (do pacote se fizer parte de pacote, ou avulso)
  const handleCopiarLink = (item: AssinaturaDocumento) => {
    const url = getLinkAcesso(item)
    navigator.clipboard.writeText(url)
    setCopiadoId(item.id)
    toast({
      title: item.pacote_token ? 'Link do pacote copiado!' : 'Link copiado!',
      description: item.pacote_token
        ? 'Link único do pacote de documentos copiado com sucesso.'
        : 'Link público do documento copiado com sucesso.',
    })
    setTimeout(() => setCopiadoId(null), 2000)
  }

  // Reenviar / Abrir WhatsApp com a mensagem pronta
  const handleAbrirWhatsApp = (item: AssinaturaDocumento) => {
    const url = getLinkAcesso(item)
    const isPacote = Boolean(item.pacote_token)

    let texto = ''
    if (item.status === 'assinado_aprovado') {
      texto = gerarTextoConfirmacaoAssinado({
        contratanteNome: item.contratante_nome,
        tituloDocumento: item.titulo_documento || 'Documento',
        linkDocumento: url,
        isPacote,
      })
    } else {
      texto = gerarTextoMensagemWhatsApp({
        contratanteNome: item.contratante_nome,
        tituloDocumento: item.titulo_documento || 'Documento de Matrícula',
        linkLeitura: url,
        linkAprovacaoRapida: `${url}?acao=aprovar`,
        linkPacoteUnico: isPacote ? url : undefined,
      })
    }

    const foneLimpo = limparTelefoneWhatsApp(item.contratante_telefone)
    const linkWaMe = foneLimpo
      ? `https://wa.me/${foneLimpo}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`

    window.open(linkWaMe, '_blank')
  }

  // Excluir registro
  const handleExcluir = async (id: string) => {
    if (!confirm('Deseja realmente remover este registro de envio de documento?')) return
    setExcluindoId(id)
    try {
      await assinaturasService.excluir(id)
      setLista((prev) => prev.filter((item) => item.id !== id))
      toast({
        title: 'Registro removido',
        description: 'O envio de documento foi cancelado e excluído.',
      })
      if (onAtualizar) onAtualizar()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Falha ao remover registro.',
        variant: 'destructive',
      })
    } finally {
      setExcluindoId(null)
    }
  }

  const renderBadgeStatus = (status: string) => {
    switch (status) {
      case 'assinado_aprovado':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold text-[11px] flex items-center gap-1 w-fit">
            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
            Assinado e Aprovado
          </Badge>
        )
      case 'recusado':
        return (
          <Badge className="bg-rose-100 text-rose-800 border-rose-300 font-semibold text-[11px] flex items-center gap-1 w-fit">
            <XCircle className="h-3 w-3 text-rose-600" />
            Recusado
          </Badge>
        )
      case 'pendente':
        return (
          <Badge className="bg-amber-100 text-amber-800 border-amber-300 font-semibold text-[11px] flex items-center gap-1 w-fit">
            <Clock className="h-3 w-3 text-amber-600" />
            Pendente de Assinatura
          </Badge>
        )
      case 'enviado':
      default:
        return (
          <Badge className="bg-sky-400/15 text-sky-300 border-sky-400/30 font-semibold text-[11px] flex items-center gap-1 w-fit">
            <Send className="h-3 w-3 text-sky-300" />
            Enviado ao Contratante
          </Badge>
        )
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[95vw] h-[85vh] max-h-[85vh] p-0 flex flex-col bg-[#151821] border-[#222736] text-slate-100 overflow-hidden shadow-2xl">
        {/* Cabeçalho */}
        <DialogHeader className="p-4 sm:p-5 bg-[#0B0C11]/80 border-b border-[#222736] shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
                <FileCheck className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base sm:text-lg font-bold text-slate-100 flex items-center gap-2">
                  Acompanhamento de Assinaturas Digitais
                  {alunoFiltro && (
                    <Badge
                      variant="outline"
                      className="text-xs border-[#D4AF37]/40 text-[#D4AF37] bg-[#0B0C11]"
                    >
                      {alunoFiltro.nome}
                    </Badge>
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-400 mt-0.5">
                  Controle individual de cada documento gerado, indicando pacote, pendências e
                  aprovações.
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={carregarDados}
                disabled={carregando}
                className="h-8 text-xs border-[#222736] bg-[#0B0C11] text-slate-200 hover:bg-[#1a1f2e] gap-1"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${carregando ? 'animate-spin' : ''}`} />
                Atualizar
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Barra de Filtro e Busca */}
        <div className="p-3 sm:p-4 border-b border-[#222736] bg-[#151821] flex items-center justify-between gap-3 shrink-0">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              type="text"
              placeholder="Buscar por contratante, documento, token ou pacote..."
              value={termoBusca}
              onChange={(e) => setTermoBusca(e.target.value)}
              className="pl-8 h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus-visible:ring-[#D4AF37]/50"
            />
          </div>
          <span className="text-xs text-slate-400 font-medium">
            Total: <strong className="text-slate-200">{registrosFiltrados.length}</strong>{' '}
            documento(s)
          </span>
        </div>

        {/* Tabela de Registros */}
        <div className="flex-1 overflow-y-auto p-2 sm:p-4 bg-[#0B0C11]/30">
          {carregando ? (
            <div className="p-12 text-center">
              <Loader2 className="h-8 w-8 text-[#D4AF37] animate-spin mx-auto mb-2" />
              <p className="text-xs text-slate-400">Carregando lista de assinaturas...</p>
            </div>
          ) : registrosFiltrados.length === 0 ? (
            <div className="p-12 text-center text-slate-400 bg-[#0B0C11] rounded-lg border border-dashed border-[#222736]">
              <FileCheck className="h-10 w-10 mx-auto mb-2 text-slate-600" />
              <p className="text-xs font-medium text-slate-300">
                Nenhum documento de assinatura encontrado.
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Gere documentos na matrícula do aluno e envie para assinatura digital.
              </p>
            </div>
          ) : (
            <div className="border border-[#222736] rounded-lg overflow-hidden bg-[#151821]">
              <Table>
                <TableHeader className="bg-[#0B0C11] text-[11px] text-slate-400">
                  <TableRow className="border-b border-[#222736] hover:bg-transparent">
                    <TableHead className="font-semibold text-slate-300">
                      Documento / Pacote
                    </TableHead>
                    <TableHead className="font-semibold text-slate-300">Contratante</TableHead>
                    <TableHead className="font-semibold text-slate-300">
                      Status Individual
                    </TableHead>
                    <TableHead className="font-semibold text-slate-300">Data Envio</TableHead>
                    <TableHead className="font-semibold text-slate-300">Data Assinatura</TableHead>
                    <TableHead className="text-right font-semibold text-slate-300">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {registrosFiltrados.map((item) => (
                    <TableRow
                      key={item.id}
                      className="text-xs border-b border-[#222736]/60 hover:bg-[#1f2433]"
                    >
                      <TableCell className="font-medium text-slate-100 max-w-[230px]">
                        <div className="truncate font-semibold">
                          {item.titulo_documento || 'Documento'}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          {item.pacote_token ? (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 h-4 border-blue-500/40 bg-blue-500/15 text-blue-300 font-mono flex items-center gap-1"
                              title={`Pacote: ${item.pacote_token}`}
                            >
                              <Layers className="h-2.5 w-2.5" />
                              Pacote {item.pacote_ordem ? `Doc #${item.pacote_ordem}` : ''}
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 h-4 border-[#222736] bg-[#0B0C11] text-slate-400"
                            >
                              Avulso
                            </Badge>
                          )}
                          <span className="text-[10px] text-slate-400 font-mono">
                            ID: {item.token_unico?.substring(0, 8)}...
                          </span>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="font-semibold text-slate-200">{item.contratante_nome}</div>
                        {item.contratante_telefone && (
                          <div className="text-[11px] text-slate-400">
                            {item.contratante_telefone}
                          </div>
                        )}
                      </TableCell>

                      <TableCell>{renderBadgeStatus(item.status)}</TableCell>

                      <TableCell className="text-slate-400 text-[11px]">
                        {item.enviado_em ? formatarDataHora(item.enviado_em) : '-'}
                      </TableCell>

                      <TableCell className="text-slate-400 text-[11px]">
                        {item.status === 'assinado_aprovado' && item.assinado_em ? (
                          <span className="text-emerald-400 font-medium">
                            {formatarDataHora(item.assinado_em)}
                          </span>
                        ) : item.status === 'recusado' ? (
                          <span className="text-rose-400 font-medium" title={item.recusado_motivo}>
                            {item.recusado_em ? formatarDataHora(item.recusado_em) : 'Recusado'}
                          </span>
                        ) : (
                          <span className="text-slate-500">Pendente</span>
                        )}
                      </TableCell>

                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Abrir WhatsApp com mensagem pronta (leva o link do pacote se houver) */}
                          <Button
                            size="sm"
                            variant="outline"
                            title={
                              item.pacote_token
                                ? 'Abrir no WhatsApp com link único do pacote'
                                : 'Abrir no WhatsApp'
                            }
                            onClick={() => handleAbrirWhatsApp(item)}
                            className="h-7 text-[11px] text-emerald-400 border-emerald-500/40 bg-[#0B0C11] hover:bg-emerald-500/10 px-2 gap-1"
                          >
                            <Send className="h-3 w-3" />
                            WhatsApp
                          </Button>

                          {/* Copiar Link (do pacote se fizer parte de pacote) */}
                          <Button
                            size="sm"
                            variant="outline"
                            title={
                              item.pacote_token
                                ? 'Copiar link único do pacote'
                                : 'Copiar link do documento'
                            }
                            onClick={() => handleCopiarLink(item)}
                            className="h-7 text-[11px] border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e] px-2"
                          >
                            {copiadoId === item.id ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3 text-slate-400" />
                            )}
                          </Button>

                          {/* Abrir link em nova aba (do pacote se houver) */}
                          <a
                            href={getLinkAcesso(item)}
                            target="_blank"
                            rel="noreferrer"
                            title={
                              item.pacote_token
                                ? 'Abrir tela única do pacote'
                                : 'Visualizar documento público'
                            }
                          >
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-[#D4AF37] hover:bg-[#D4AF37]/10"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </a>

                          {/* Excluir/Cancelar Envio */}
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Remover envio"
                            onClick={() => handleExcluir(item.id)}
                            disabled={excluindoId === item.id}
                            className="h-7 w-7 p-0 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="p-3 bg-[#0B0C11] border-t border-[#222736] shrink-0 flex items-center justify-between text-xs text-slate-400">
          <span>Infolegis &bull; Módulo de Assinatura Digital</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="text-xs border-[#222736] bg-[#151821] text-slate-300 hover:bg-[#1a1f2e] h-8"
          >
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
