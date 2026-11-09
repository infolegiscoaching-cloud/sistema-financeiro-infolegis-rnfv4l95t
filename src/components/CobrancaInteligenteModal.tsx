import { useState, useMemo, useEffect } from 'react'
import {
  MessageSquare,
  Copy,
  Check,
  Share2,
  Mail,
  Sparkles,
  FileDown,
  Clock,
  Send,
  AlertTriangle,
  History,
  Info,
  Calendar,
  Layers,
  ChevronRight,
  Loader2,
  UserCheck,
} from 'lucide-react'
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
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { useTelefones } from '@/hooks/useTelefones'
import { useToast } from '@/hooks/use-toast'
import {
  formatarMoeda,
  formatarData,
  formatarDataHora,
  type Devedor,
  type CobrancaHistoricoItem,
  type CanalCobranca,
  type TomCobranca,
  type ResultadoCobranca,
} from '@/types/financeiro'
import {
  gerarMensagensProntas3Tons,
  analisarDevedorComIA,
  type SugestaoCobrancaIA,
} from '@/services/iaCobranca'
import { cobrancasHistoricoService } from '@/services/cobrancasHistorico'
import { instanciasWhatsAppService } from '@/services/instanciasWhatsApp'
import { reguaCobrancaService } from '@/services/reguaCobranca'
import { baixarPdfNotificacaoExtrajudicial } from '@/lib/pdfNotificacaoExtrajudicial'
import { StatusContaBadge } from '@/components/StatusContaBadge'
import { alunosService, isDependenteMatricula, obterDadosContratante } from '@/services/alunos'
import type { Aluno } from '@/types/financeiro'

export type TomOpcao = 'leve' | 'formal' | 'firme'

export interface CobrancaInteligenteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  devedor: Devedor | null
  historicoGlobal?: CobrancaHistoricoItem[]
  onHistoricoAtualizado?: () => void
  aoAtualizarDevedor?: () => void
}

export function CobrancaInteligenteModal({
  open,
  onOpenChange,
  devedor,
  historicoGlobal = [],
  onHistoricoAtualizado,
  aoAtualizarDevedor,
}: CobrancaInteligenteModalProps) {
  const { emitente } = useConfiguracoes()
  const { financeiroFormatado } = useTelefones()
  const { toast } = useToast()
  // Histórico específico do devedor selecionado
  const [historicoDevedor, setHistoricoDevedor] = useState<CobrancaHistoricoItem[]>([])
  const [carregandoHistorico, setCarregandoHistorico] = useState(false)

  // Tom selecionado (1: leve, 2: formal, 3: firme)
  const [tomSelecionado, setTomSelecionado] = useState<TomOpcao>('leve')
  // Canal selecionado para o disparo/registro
  const [canalSelecionado, setCanalSelecionado] = useState<CanalCobranca>('WhatsApp')

  // Texto editável da mensagem (inicializado com o tom selecionado e editável pelo usuário)
  const [textoEditado, setTextoEditado] = useState<string>('')
  const [editadoManualmente, setEditadoManualmente] = useState(false)

  // Estado para copiar texto
  const [copiado, setCopiado] = useState(false)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const [alunoCorrespondente, setAlunoCorrespondente] = useState<Aluno | null>(null)

  // Estado para anotação rápida da equipe ("o que o devedor respondeu")
  const [abaInferior, setAbaInferior] = useState<'registro' | 'timeline'>('registro')
  const [salvandoContato, setSalvandoContato] = useState(false)
  const [respostaDevedor, setRespostaDevedor] = useState('')
  const [resultadoContato, setResultadoContato] = useState<ResultadoCobranca>('prometeu_pagar')
  const [proximosPassos, setProximosPassos] = useState('')
  const [dataProximoContato, setDataProximoContato] = useState('')

  // Carregar histórico do devedor e identificar se é dependente de aluno
  useEffect(() => {
    if (!open || !devedor?.id) return

    let ativo = true
    setCarregandoHistorico(true)

    // Tenta resolver aluno correspondente
    const resolverAluno = async () => {
      try {
        let alunoEnc: Aluno | null = null
        if (devedor.origem_referencia_id) {
          alunoEnc = await alunosService.obterPorId(devedor.origem_referencia_id).catch(() => null)
        }
        if (!alunoEnc && devedor.cpf_cnpj) {
          const cpfLimpo = devedor.cpf_cnpj.replace(/\D/g, '')
          if (cpfLimpo.length === 11) {
            const lista = await alunosService
              .listar({ filter: `cpf = "${cpfLimpo}" || cpf = "${devedor.cpf_cnpj}"` })
              .catch(() => [])
            if (lista.length > 0) alunoEnc = lista[0]
          }
        }
        if (!alunoEnc && devedor.nome) {
          const lista = await alunosService
            .listar({ filter: `nome = "${devedor.nome.replace(/"/g, '\\"')}"` })
            .catch(() => [])
          if (lista.length > 0) {
            alunoEnc = lista[0]
          }
        }
        if (ativo) {
          setAlunoCorrespondente(alunoEnc)
        }
      } catch (e) {
        console.warn('Erro ao resolver aluno no CobrancaInteligenteModal:', e)
      }
    }
    resolverAluno()

    cobrancasHistoricoService
      .listarPorDevedor(devedor.id)
      .then((itens) => {
        if (ativo) {
          setHistoricoDevedor(itens)
        }
      })
      .catch((err) => {
        console.error('Erro ao buscar histórico:', err)
      })
      .finally(() => {
        if (ativo) setCarregandoHistorico(false)
      })

    return () => {
      ativo = false
    }
  }, [open, devedor?.id])

  const infoContratante = useMemo(() => {
    if (!alunoCorrespondente) return null
    if (!isDependenteMatricula(alunoCorrespondente)) return null
    const dados = obterDadosContratante(alunoCorrespondente)
    return {
      nome: dados.nome || alunoCorrespondente.nome_responsavel || 'Responsável',
      telefone:
        dados.telefone ||
        alunoCorrespondente.whatsapp_responsavel ||
        alunoCorrespondente.telefone_responsavel ||
        '',
      email: dados.email || alunoCorrespondente.email_responsavel || '',
      cpf: dados.cpf || '',
      alunoNome: alunoCorrespondente.nome,
    }
  }, [alunoCorrespondente])

  // Status de Pausa na Régua por Promessa de Pagamento / Data Futura
  const statusPausaRegua = useMemo(() => {
    if (!historicoDevedor || historicoDevedor.length === 0) return null
    const hojeIso = new Date().toISOString().slice(0, 10)
    for (const item of historicoDevedor) {
      if (item.data_proximo_contato) {
        const dataIso = item.data_proximo_contato.slice(0, 10)
        if (
          dataIso > hojeIso &&
          (item.resultado === 'prometeu_pagar' ||
            item.resultado === 'pediu_prazo' ||
            item.resultado === 'contato_agendado' ||
            item.resultado === 'em_negociacao')
        ) {
          return {
            pausado: true,
            dataIso,
            dataFormatada: formatarData(dataIso),
            resultado: item.resultado,
            motivo:
              item.resultado === 'prometeu_pagar'
                ? 'promessa de pagamento'
                : item.resultado === 'pediu_prazo'
                  ? 'novo prazo solicitado'
                  : 'próximo contato agendado',
          }
        }
      }
    }
    return null
  }, [historicoDevedor])

  // IA: Análise inteligente do devedor e sugestão de próximo passo
  const analiseIA: SugestaoCobrancaIA | null = useMemo(() => {
    if (!devedor) return null
    return analisarDevedorComIA(devedor, historicoDevedor, historicoGlobal)
  }, [devedor, historicoDevedor, historicoGlobal])

  // Ajusta o tom e canal sugerido pela IA ao abrir/carregar
  useEffect(() => {
    if (analiseIA) {
      if (analiseIA.tomSugerido === 'Leve e Amigável') setTomSelecionado('leve')
      else if (analiseIA.tomSugerido === 'Formal e Direto') setTomSelecionado('formal')
      else setTomSelecionado('firme')

      setCanalSelecionado(analiseIA.canalSugerido)
      if (analiseIA.dataSugerida) {
        setDataProximoContato(analiseIA.dataSugerida)
      }
    }
  }, [analiseIA])

  // Geração determinística das mensagens prontas nos 3 tons
  const mensagensProntas = useMemo(() => {
    if (!devedor) return { leveAmigavel: '', formalDireto: '', firme: '' }
    const nomeDest = infoContratante?.nome || devedor.nome
    const descExtra = infoContratante?.alunoNome
      ? `${devedor.descricao_divida || 'Matrícula/Mensalidade'} (Referente ao aluno: ${infoContratante.alunoNome})`
      : devedor.descricao_divida

    return gerarMensagensProntas3Tons({
      nomeDevedor: nomeDest,
      valorEmAberto: Number(devedor.valor_em_aberto || 0),
      dataVencimento: devedor.data_vencimento,
      parcelasEmAberto: devedor.parcelas_em_aberto || 1,
      descricaoDivida: descExtra,
      nomeEmitente: emitente.nomeFantasia || 'INFOLEGIS',
      telefoneEmitente: financeiroFormatado,
      emailEmitente: emitente.email,
    })
  }, [devedor, emitente, financeiroFormatado, infoContratante])
  const mensagemGerada = useMemo(() => {
    if (tomSelecionado === 'leve') return mensagensProntas.leveAmigavel
    if (tomSelecionado === 'formal') return mensagensProntas.formalDireto
    return mensagensProntas.firme
  }, [tomSelecionado, mensagensProntas])

  // Atualiza o texto pronto quando muda o tom ou quando abre, mantendo edições se o tom não mudar
  useEffect(() => {
    if (!editadoManualmente) {
      setTextoEditado(mensagemGerada)
    }
  }, [mensagemGerada, editadoManualmente])

  // Se o usuário clicar explicitamente em outro tom, recarrega o modelo do tom selecionado
  const handleSelecionarTom = (tom: TomOpcao) => {
    setTomSelecionado(tom)
    setEditadoManualmente(false)
    if (tom === 'leve') setTextoEditado(mensagensProntas.leveAmigavel)
    else if (tom === 'formal') setTextoEditado(mensagensProntas.formalDireto)
    else setTextoEditado(mensagensProntas.firme)
  }

  // Texto efetivo a ser enviado/copiado (sempre o que está no campo, com fallback)
  const mensagemAtual = textoEditado !== '' ? textoEditado : mensagemGerada

  const tomLabelMap: Record<TomOpcao, TomCobranca> = {
    leve: 'Leve e Amigável',
    formal: 'Formal e Direto',
    firme: 'Firme',
  }

  // Ações de cópia e canais
  const handleCopiar = async () => {
    try {
      await navigator.clipboard.writeText(mensagemAtual)
      setCopiado(true)
      toast({
        title: 'Mensagem copiada e registrada!',
        description: 'Texto copiado e tentativa de cobrança anotada na linha do tempo.',
      })
      setTimeout(() => setCopiado(false), 2500)
      // Registra no histórico como tentativa de cobrança (cópia de mensagem)
      await registrarContatoAutomatico(
        'WhatsApp',
        mensagemAtual,
        'Tentativa de cobrança — texto copiado para área de transferência para envio manual.',
      )
    } catch {
      toast({
        title: 'Erro ao copiar',
        description: 'Selecione o texto manualmente para copiar.',
        variant: 'destructive',
      })
    }
  }

  const handleEnviarWhatsApp = async () => {
    if (!devedor) return
    const tel = (infoContratante?.telefone || devedor.whatsapp || devedor.telefone || '').replace(
      /\D/g,
      '',
    )
    const encoded = encodeURIComponent(mensagemAtual)
    const url = tel ? `https://wa.me/55${tel}?text=${encoded}` : `https://wa.me/?text=${encoded}`
    window.open(url, '_blank')

    // Registra imediatamente no histórico a tentativa de cobrança via WhatsApp Web manual
    await registrarContatoAutomatico(
      'WhatsApp',
      mensagemAtual,
      'Tentativa de cobrança via WhatsApp Web (manual). Mensagem aberta no navegador.',
    )
  }

  // Envio DIRETO pela instância WhatsApp conectada (Evolution API) — mensagem sai na hora,
  // pela instância marcada como padrão de cobrança ("infolegis").
  // Utiliza o texto exato do campo "Texto Pronto para Enviar" (incluindo edições manuais).
  const [enviandoApi, setEnviandoApi] = useState(false)
  const handleEnviarWhatsAppApi = async () => {
    if (!devedor) return
    const tel = (infoContratante?.telefone || devedor.whatsapp || devedor.telefone || '').replace(
      /\D/g,
      '',
    )
    if (!tel) {
      toast({
        title: infoContratante ? 'Responsável sem telefone' : 'Devedor sem telefone',
        description: infoContratante
          ? 'Cadastre o número de telefone/WhatsApp do contratante responsável antes de disparar.'
          : 'Cadastre o número de telefone/WhatsApp do devedor antes de disparar.',
        variant: 'destructive',
      })
      return
    }

    const textoDisparo = (textoEditado !== '' ? textoEditado : mensagemAtual).trim()
    if (!textoDisparo) {
      toast({
        title: 'Mensagem vazia',
        description: 'Digite um texto para enviar na mensagem.',
        variant: 'destructive',
      })
      return
    }

    setEnviandoApi(true)
    try {
      const res = await instanciasWhatsAppService.enviarDireto({
        numero: tel,
        texto: textoDisparo,
      })
      if (res.success) {
        toast({
          title: '✅ Enviado via WhatsApp (API)',
          description: `Mensagem entregue ao devedor pela instância ${res.instancia ? `"${res.instancia}"` : 'padrão'}.`,
        })
        // Registra o envio com o texto exato disparado na linha do tempo
        await registrarContatoAutomatico(
          'WhatsApp',
          textoDisparo,
          `Disparo via WhatsApp API (instância: ${res.instancia || 'padrão'}). Aguardando retorno.`,
          true,
        )
      } else {
        const erroMsg =
          res.error ||
          'Instância WhatsApp não conectada — conecte em Configurações → Instâncias WhatsApp.'
        toast({
          title: 'Falha no envio via WhatsApp',
          description: erroMsg,
          variant: 'destructive',
        })
        // Registra falha de tentativa no histórico para rastreabilidade
        await registrarContatoAutomatico(
          'WhatsApp',
          textoDisparo,
          `Falha no disparo via API: ${erroMsg}`,
          false,
        )
      }
    } catch (err: unknown) {
      const e2 = err as {
        response?: { message?: string; data?: { error?: string } }
        message?: string
      }
      const desc =
        e2?.response?.data?.error ||
        e2?.response?.message ||
        e2?.message ||
        'Instância WhatsApp não conectada — conecte em Configurações → Instâncias WhatsApp.'
      toast({
        title: 'Falha no envio via WhatsApp',
        description: desc,
        variant: 'destructive',
      })
      await registrarContatoAutomatico(
        'WhatsApp',
        textoDisparo,
        `Falha de conexão no disparo via API: ${desc}`,
        false,
      )
    } finally {
      setEnviandoApi(false)
    }
  }

  const handleEnviarEmail = async () => {
    if (!devedor) return
    const email = infoContratante?.email || devedor.email || ''
    const assunto = encodeURIComponent(
      `Aviso de Cobrança — ${emitente.nomeFantasia || 'INFOLEGIS'}`,
    )
    const corpo = encodeURIComponent(mensagemAtual.replace(/\*/g, ''))
    const mailto = email
      ? `mailto:${email}?subject=${assunto}&body=${corpo}`
      : `mailto:?subject=${assunto}&body=${corpo}`
    window.location.href = mailto

    // Pré-registra no histórico o envio via E-mail
    await registrarContatoAutomatico(
      'E-mail',
      mensagemAtual,
      'Aviso de cobrança enviado por e-mail.',
    )
  }

  const handleGerarNotificacaoPdf = async () => {
    if (!devedor) return
    setGerandoPdf(true)
    try {
      await baixarPdfNotificacaoExtrajudicial({
        devedor,
        emitente,
        prazoDias: 5,
      })
      toast({
        title: 'Notificação Extrajudicial Gerada!',
        description: 'O PDF oficial com a logo Infolegis foi baixado com sucesso.',
      })

      // Registra no histórico que foi gerada e expedida notificação formal
      await cobrancasHistoricoService.criar({
        devedor: devedor.id,
        nome_contato: devedor.nome,
        canal: 'E-mail',
        data_hora: new Date().toISOString(),
        tom: 'Notificação Extrajudicial',
        teor_mensagem: `Notificação Extrajudicial expedida com prazo legal de 5 dias corridos para o montante de ${formatarMoeda(devedor.valor_em_aberto)}.`,
        resultado: 'contato_agendado',
        proximos_passos: 'Aguardar decurso do prazo de 5 dias para medidas judiciais/cartorárias.',
        valor_cobrado: Number(devedor.valor_em_aberto),
      })
      await recarregarHistorico()
      if (onHistoricoAtualizado) onHistoricoAtualizado()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao gerar PDF',
        description: 'Não foi possível renderizar a Notificação Extrajudicial.',
        variant: 'destructive',
      })
    } finally {
      setGerandoPdf(false)
    }
  }

  // Registro automático leve ao disparar canal ou copiar mensagem
  const registrarContatoAutomatico = async (
    canal: CanalCobranca,
    textoEspecifico?: string,
    proximosPassosCustom?: string,
    sucessoEnvio?: boolean,
  ) => {
    if (!devedor) return
    try {
      await cobrancasHistoricoService.criar({
        devedor: devedor.id,
        nome_contato: devedor.nome,
        canal,
        data_hora: new Date().toISOString(),
        tom: tomLabelMap[tomSelecionado],
        teor_mensagem: textoEspecifico || mensagemAtual,
        resultado: 'sem_resposta',
        proximos_passos: proximosPassosCustom || 'Aguardando retorno do devedor ou comprovante.',
        valor_cobrado: Number(devedor.valor_em_aberto || devedor.valor_total || 0),
        sucesso: sucessoEnvio !== undefined ? sucessoEnvio : true,
      })
      await recarregarHistorico()
      if (onHistoricoAtualizado) {
        onHistoricoAtualizado()
      }
    } catch (e) {
      console.warn('Registro automático de cobrança:', e)
    }
  }

  // Recarregar histórico
  const recarregarHistorico = async () => {
    if (!devedor?.id) return
    try {
      const itens = await cobrancasHistoricoService.listarPorDevedor(devedor.id)
      setHistoricoDevedor(itens)
    } catch (e) {
      console.warn('Erro ao recarregar histórico do devedor:', e)
    }
  }

  // Salvar registro manual de resposta da equipe
  const handleSalvarAnotacaoManual = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!devedor) return

    setSalvandoContato(true)
    try {
      const sucessoFlag = resultadoContato === 'prometeu_pagar' || resultadoContato === 'pagou'

      await cobrancasHistoricoService.criar({
        devedor: devedor.id,
        nome_contato: devedor.nome,
        canal: canalSelecionado,
        data_hora: new Date().toISOString(),
        tom: tomLabelMap[tomSelecionado],
        teor_mensagem: mensagemAtual,
        resposta_devedor: respostaDevedor.trim() || undefined,
        resultado: resultadoContato,
        proximos_passos: proximosPassos.trim() || undefined,
        data_proximo_contato: dataProximoContato
          ? `${dataProximoContato} 12:00:00.000Z`
          : undefined,
        valor_cobrado: Number(devedor.valor_em_aberto),
        sucesso: sucessoFlag,
      })

      // Se o devedor prometeu pagar com data futura ou informou previsão futura,
      // sincroniza a régua de cobrança para ficar pausada até a data prometida
      const dataIso = dataProximoContato ? dataProximoContato.slice(0, 10) : ''
      const hojeIso = new Date().toISOString().slice(0, 10)
      const isFuturo = dataIso > hojeIso

      if (
        isFuturo &&
        (resultadoContato === 'prometeu_pagar' || resultadoContato === 'pediu_prazo')
      ) {
        try {
          // Busca registro na régua e atualiza
          const regs = await reguaCobrancaService.listar({ filter: `devedor = "${devedor.id}"` })
          if (regs.length > 0) {
            await reguaCobrancaService.atualizar(regs[0].id, {
              etapa: 'pausada',
              proxima_data: `${dataIso} 12:00:00.000Z`,
              observacao: `Pausado até ${formatarData(dataIso)} por promessa de pagamento / próximo contato agendado.`,
            })
          }
        } catch (errRegua) {
          console.warn('Aviso ao sincronizar pausa na régua:', errRegua)
        }
      }

      toast({
        title: 'Contato registrado no histórico!',
        description:
          isFuturo && resultadoContato === 'prometeu_pagar'
            ? `Resposta salva e devedor pausado na Régua de Cobrança até ${formatarData(dataIso)}.`
            : 'As anotações e a resposta do devedor foram salvas na ficha com sucesso.',
      })

      setRespostaDevedor('')
      setProximosPassos('')
      await recarregarHistorico()
      if (onHistoricoAtualizado) onHistoricoAtualizado()
      setAbaInferior('timeline')
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar contato',
        description: error?.message || 'Falha ao salvar no banco de dados.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoContato(false)
    }
  }

  if (!devedor) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[94vh] flex flex-col bg-[#151821] border-[#222736] text-slate-100 p-0 overflow-hidden shadow-2xl">
        {/* CABEÇALHO */}
        <div className="p-4 sm:p-5 border-b border-[#222736] bg-[#11131B]">
          <DialogHeader className="space-y-1 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  <Sparkles className="h-3 w-3 text-[#D4AF37]" />
                  Cobrança Inteligente Infolegis
                </span>
                {analiseIA && analiseIA.prioridade === 'alta' && (
                  <Badge className="bg-rose-500/15 text-rose-400 border border-rose-500/30 font-bold text-[10px] animate-pulse">
                    Prioridade Alta
                  </Badge>
                )}
                {analiseIA && analiseIA.deveCobrarHoje && (
                  <Badge className="bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold text-[10px]">
                    <Clock className="h-3 w-3 mr-1 text-amber-400" />
                    Ação recomendada para hoje
                  </Badge>
                )}
              </div>
            </div>

            <DialogTitle className="text-xl font-bold text-slate-100 tracking-tight">
              Painel de Cobrança: <span className="text-slate-100">{devedor.nome}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              Mensagens prontas nos 3 tons padrão, geração de notificação extrajudicial em PDF e
              registro cronológico de respostas com motor inteligente de IA.
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* ALERTA DE PAUSA NA RÉGUA POR PROMESSA DE PAGAMENTO */}
        {statusPausaRegua?.pausado && (
          <div className="mx-4 sm:mx-5 mt-3 p-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-300 flex items-start gap-2.5 shadow-2xs">
            <Clock className="h-4 w-4 text-indigo-400 mt-0.5 shrink-0" />
            <div className="text-xs leading-relaxed">
              <span className="font-bold text-indigo-200">
                ⏸ Devedor pausado na Régua de Cobrança até {statusPausaRegua.dataFormatada}
              </span>{' '}
              ({statusPausaRegua.motivo}).
              <p className="text-[11px] text-indigo-300/80 mt-0.5">
                Nenhuma mensagem automática é enviada durante esse período. Caso não tenha quitado o
                débito até a data prometida, o devedor retornará automaticamente à fila normal da
                régua.
              </p>
            </div>
          </div>
        )}

        {/* CORPO ROLÁVEL */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {/* PAINEL DE SUGESTÃO DA IA */}
          {analiseIA && (
            <div className="p-3.5 rounded-xl border border-[#222736] bg-[#0B0C11] shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-md bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 flex items-center justify-center font-bold">
                    <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                  </div>
                  <span className="font-bold text-xs text-slate-200">
                    Sugestão do Motor de Cobrança com IA
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Prioridade da IA:</span>
                  <Badge
                    variant="outline"
                    className={`text-[10px] font-bold ${
                      analiseIA.prioridade === 'alta'
                        ? 'border-rose-500/30 bg-rose-500/15 text-rose-400'
                        : analiseIA.prioridade === 'media'
                          ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                          : 'border-slate-500/30 bg-slate-500/15 text-slate-300'
                    }`}
                  >
                    {analiseIA.prioridade.toUpperCase()} ({analiseIA.scorePrioridade} pts)
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div className="bg-[#151821] p-2.5 rounded-lg border border-[#222736]">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">
                    Canal Recomendado
                  </span>
                  <p className="font-bold text-slate-100 text-xs mt-1 flex items-center gap-1.5">
                    {analiseIA.canalSugerido === 'WhatsApp' ? (
                      <Share2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : analiseIA.canalSugerido === 'E-mail' ? (
                      <Mail className="h-3.5 w-3.5 text-sky-400" />
                    ) : (
                      <MessageSquare className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    {analiseIA.canalSugerido}
                  </p>
                </div>

                <div className="bg-[#151821] p-2.5 rounded-lg border border-[#222736]">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">
                    Tom Adequado
                  </span>
                  <p className="font-bold text-[#D4AF37] text-xs mt-1">{analiseIA.tomSugerido}</p>
                </div>

                <div className="bg-[#151821] p-2.5 rounded-lg border border-[#222736]">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">
                    Quando Contatar
                  </span>
                  <p className="font-bold text-slate-100 text-xs mt-1">
                    {analiseIA.deveCobrarHoje ? (
                      <span className="text-rose-400 font-extrabold">HOJE</span>
                    ) : (
                      formatarData(analiseIA.dataSugerida)
                    )}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-slate-300 bg-[#151821] p-2.5 rounded-lg border border-[#222736] leading-relaxed">
                <strong className="text-slate-100">Justificativa da IA:</strong>{' '}
                {analiseIA.motivoJustificativa}{' '}
                {analiseIA.historicoContatosTotal > 0
                  ? `(Devedor possui ${analiseIA.historicoContatosTotal} contato(s) registrado(s) anteriormente).`
                  : '(Devedor sem histórico de contatos anteriores).'}
              </p>
            </div>
          )}

          {/* CARD RESUMO DO DEVEDOR E DÉBITO */}
          <div className="p-3.5 rounded-xl border border-[#222736] bg-[#0B0C11] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-slate-100">
                  {infoContratante ? infoContratante.nome : devedor.nome}
                </span>
                {infoContratante && (
                  <Badge className="bg-[#D4AF37] text-slate-950 font-bold text-[10px] px-2 py-0 flex items-center gap-1">
                    <UserCheck className="h-3 w-3" />
                    Contratante responsável
                  </Badge>
                )}
                <Badge
                  variant="outline"
                  className="text-[10px] bg-[#151821] border-[#222736] text-slate-300"
                >
                  {devedor.tipo}
                </Badge>
                <Badge className="bg-sky-500/15 text-sky-400 border border-sky-500/30 text-[10px]">
                  {devedor.setor}
                </Badge>
                <StatusContaBadge
                  status={devedor.status === 'Negociando' ? 'renegociada' : 'pendente'}
                  dataVencimento={devedor.data_vencimento}
                  tipo="receber"
                />
              </div>
              {infoContratante && (
                <p className="text-[11px] text-[#D4AF37] font-medium mt-0.5">
                  Referente ao aluno: <strong>{infoContratante.alunoNome}</strong>
                </p>
              )}
              <p className="text-[11px] text-slate-400 mt-0.5">
                {infoContratante?.cpf
                  ? `CPF: ${infoContratante.cpf} • `
                  : devedor.cpf_cnpj
                    ? `CPF/CNPJ: ${devedor.cpf_cnpj} • `
                    : ''}
                {infoContratante?.telefone || devedor.telefone || devedor.whatsapp
                  ? `Tel/Whats: ${infoContratante?.telefone || devedor.whatsapp || devedor.telefone}`
                  : 'Sem telefone'}{' '}
                {infoContratante?.email || devedor.email
                  ? `• ${infoContratante?.email || devedor.email}`
                  : ''}
              </p>
            </div>

            <div className="sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-[#222736]">
              <span className="text-[10px] uppercase font-semibold text-slate-400">
                Valor em Aberto
              </span>
              <p className="text-lg font-black text-rose-400 font-mono tabular-nums">
                {formatarMoeda(devedor.valor_em_aberto)}
              </p>
              <p className="text-[10px] text-slate-400">
                Venc.: {devedor.data_vencimento ? formatarData(devedor.data_vencimento) : '-'} (
                {devedor.parcelas_em_aberto || 1} parc.)
              </p>
            </div>
          </div>

          {/* SELETOR DE MENSAGENS PRONTAS POR TOM (3 TONS) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5 text-[#D4AF37]" />
                1. Escolha o Tom da Mensagem Pronta
              </Label>
              <span className="text-[11px] text-slate-400">
                Mensagens geradas com nome, valor e vencimento
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Tom 1 */}
              <button
                type="button"
                onClick={() => handleSelecionarTom('leve')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  tomSelecionado === 'leve'
                    ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500 shadow-xs'
                    : 'border-[#222736] bg-[#0B0C11] hover:bg-[#151821]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs text-slate-100">1. Leve e Amigável</span>
                  <Badge
                    variant="outline"
                    className="text-[9px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                  >
                    1º Contato
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Lembrete gentil e atencioso. Ideal para o primeiro contato ou vencimentos
                  recentes.
                </p>
              </button>

              {/* Tom 2 */}
              <button
                type="button"
                onClick={() => handleSelecionarTom('formal')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  tomSelecionado === 'formal'
                    ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500 shadow-xs'
                    : 'border-[#222736] bg-[#0B0C11] hover:bg-[#151821]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs text-slate-100">2. Formal e Direto</span>
                  <Badge
                    variant="outline"
                    className="text-[9px] bg-sky-500/10 text-sky-400 border-sky-500/30"
                  >
                    2º Contato
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Estilo corporativo padrão financeiro. Solicita comprovante ou previsão formal.
                </p>
              </button>

              {/* Tom 3 */}
              <button
                type="button"
                onClick={() => handleSelecionarTom('firme')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  tomSelecionado === 'firme'
                    ? 'border-rose-500 bg-rose-500/10 ring-1 ring-rose-500 shadow-xs'
                    : 'border-[#222736] bg-[#0B0C11] hover:bg-[#151821]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs text-slate-100">3. Firme</span>
                  <Badge
                    variant="outline"
                    className="text-[9px] bg-rose-500/10 text-rose-400 border-rose-500/30"
                  >
                    3º Contato
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Aviso incisivo com menção a prazo de 24h e medidas extrajudiciais cabíveis.
                </p>
              </button>
            </div>
          </div>

          {/* VISUALIZAÇÃO E EDIÇÃO DA MENSAGEM */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-slate-200">
                Texto Pronto para Enviar:
                <span className="text-[11px] font-normal text-slate-400 ml-1.5">
                  (editável — você pode personalizar antes de disparar)
                </span>
              </Label>
              <div className="flex items-center gap-1.5">
                {editadoManualmente && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditadoManualmente(false)
                      setTextoEditado(mensagemGerada)
                    }}
                    className="h-7 text-xs text-slate-400 hover:text-slate-200 px-2 font-normal"
                    title="Restaura o texto original sugerido para o tom selecionado"
                  >
                    Restaurar padrão
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopiar}
                  className="h-7 text-xs text-slate-300 hover:text-[#D4AF37] hover:bg-[#11131B] px-2 font-semibold"
                >
                  {copiado ? (
                    <>
                      <Check className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                      <span className="text-emerald-400">Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 mr-1 text-slate-400" />
                      Copiar texto
                    </>
                  )}
                </Button>
              </div>
            </div>

            <Textarea
              value={textoEditado}
              onChange={(e) => {
                setTextoEditado(e.target.value)
                setEditadoManualmente(true)
              }}
              rows={8}
              className="text-xs font-sans bg-[#0B0C11] border-[#222736] resize-y leading-relaxed text-slate-100 focus-visible:ring-1 focus-visible:ring-[#D4AF37] focus:border-[#D4AF37]"
              placeholder="Digite ou personalize o texto a ser enviado..."
            />
          </div>

          {/* BARRA DE CANAIS RÁPIDOS */}
          <div className="p-3 bg-[#0B0C11] border border-[#222736] rounded-xl flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-300 text-xs">Disparar agora via:</span>
              <div className="flex items-center gap-1.5">
                {/* BOTÃO PRINCIPAL DE WHATSAPP: Envio direto via API (Evolution API na VPS) */}
                <Button
                  type="button"
                  size="sm"
                  disabled={enviandoApi}
                  onClick={handleEnviarWhatsAppApi}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-xs"
                  title="Envia direto pela instância WhatsApp conectada (Evolution API)"
                >
                  {enviandoApi ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  WhatsApp
                </Button>

                {/* BOTÃO SECUNDÁRIO: WhatsApp Web manual */}
                <Button
                  type="button"
                  size="sm"
                  onClick={handleEnviarWhatsApp}
                  className="h-8 text-xs border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 bg-[#151821]"
                  title="Abre o WhatsApp Web no navegador com a mensagem pronta (revisão manual)"
                >
                  <Share2 className="h-3.5 w-3.5 mr-1.5" />
                  WhatsApp Web (manual)
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleEnviarEmail}
                  className="h-8 text-xs border-[#222736] text-slate-300 hover:bg-[#151821] bg-[#0B0C11]"
                >
                  <Mail className="h-3.5 w-3.5 mr-1.5 text-sky-400" />
                  E-mail
                </Button>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopiar}
              className="h-8 text-xs border-[#222736] text-slate-300 hover:text-[#D4AF37] hover:bg-[#151821] font-semibold bg-[#0B0C11]"
            >
              <Copy className="h-3.5 w-3.5 mr-1.5 text-slate-400" />
              Copiar para Área de Transferência
            </Button>
          </div>

          {/* SEÇÃO INFERIOR: REGISTRAR O QUE O DEVEDOR RESPONDEU vs. LINHA DO TEMPO */}
          <div className="pt-2 border-t border-[#222736] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={abaInferior === 'registro' ? 'default' : 'outline'}
                  onClick={() => setAbaInferior('registro')}
                  className={
                    abaInferior === 'registro'
                      ? 'bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold text-xs h-7'
                      : 'text-xs h-7 text-slate-300 bg-[#0B0C11] border-[#222736] hover:bg-[#151821]'
                  }
                >
                  <Send className="h-3 w-3 mr-1.5" />
                  Registrar Resposta do Devedor
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant={abaInferior === 'timeline' ? 'default' : 'outline'}
                  onClick={() => setAbaInferior('timeline')}
                  className={
                    abaInferior === 'timeline'
                      ? 'bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold text-xs h-7'
                      : 'text-xs h-7 text-slate-300 bg-[#0B0C11] border-[#222736] hover:bg-[#151821]'
                  }
                >
                  <History className="h-3 w-3 mr-1.5" />
                  Linha do Tempo ({historicoDevedor.length})
                </Button>
              </div>

              <span className="text-[11px] text-slate-400">
                Histórico salvo cronologicamente com data e hora
              </span>
            </div>

            {/* ABA 1: FORMULÁRIO DE REGISTRO MANUAL */}
            {abaInferior === 'registro' && (
              <form
                onSubmit={handleSalvarAnotacaoManual}
                className="p-3.5 rounded-xl border border-[#222736] bg-[#0B0C11] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs font-semibold text-slate-300">Canal Utilizado</Label>
                    <Select
                      value={canalSelecionado}
                      onValueChange={(v) => setCanalSelecionado(v as CanalCobranca)}
                    >
                      <SelectTrigger className="mt-1 h-8 text-xs bg-[#151821] border-[#222736] text-slate-100">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                        <SelectItem value="WhatsApp" className="text-xs">
                          WhatsApp
                        </SelectItem>
                        <SelectItem value="E-mail" className="text-xs">
                          E-mail
                        </SelectItem>
                        <SelectItem value="Ligação" className="text-xs">
                          Ligação Telefônica
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-semibold text-slate-300">
                      Resultado do Contato
                    </Label>
                    <Select
                      value={resultadoContato}
                      onValueChange={(v) => setResultadoContato(v as ResultadoCobranca)}
                    >
                      <SelectTrigger className="mt-1 h-8 text-xs bg-[#151821] border-[#222736] text-slate-100">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                        <SelectItem value="prometeu_pagar" className="text-xs">
                          Prometeu pagar
                        </SelectItem>
                        <SelectItem value="pediu_prazo" className="text-xs">
                          Pediu novo prazo
                        </SelectItem>
                        <SelectItem value="em_negociacao" className="text-xs">
                          Em negociação / Proposta
                        </SelectItem>
                        <SelectItem value="sem_resposta" className="text-xs">
                          Sem resposta / Não atendeu
                        </SelectItem>
                        <SelectItem value="negou" className="text-xs">
                          Negou / Contestou dívida
                        </SelectItem>
                        <SelectItem value="pagou" className="text-xs">
                          Já pagou / Enviou comprovante
                        </SelectItem>
                        <SelectItem value="contato_agendado" className="text-xs">
                          Contato agendado
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-semibold text-slate-300">
                      Previsão de Próximo Contato
                    </Label>
                    <Input
                      type="date"
                      value={dataProximoContato}
                      onChange={(e) => setDataProximoContato(e.target.value)}
                      className="mt-1 h-8 text-xs bg-[#151821] border-[#222736] text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-300">
                    O que o devedor respondeu sobre a dívida? *
                  </Label>
                  <Textarea
                    required
                    placeholder="Ex: Disse que o pagamento foi programado para sexta-feira via PIX; pediu desconto nos juros; informou que aguarda repasse de cliente..."
                    value={respostaDevedor}
                    onChange={(e) => setRespostaDevedor(e.target.value)}
                    rows={2}
                    className="mt-1 text-xs resize-none bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-300">
                    Próximos passos / Observações internas da equipe
                  </Label>
                  <Input
                    placeholder="Ex: Cobrar comprovante na sexta de manhã; reenviar chave PIX atualizada..."
                    value={proximosPassos}
                    onChange={(e) => setProximosPassos(e.target.value)}
                    className="mt-1 h-8 text-xs bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={salvandoContato || !respostaDevedor.trim()}
                    className="bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold text-xs h-8 px-4"
                  >
                    {salvandoContato ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5 mr-1.5" />
                        Salvar no Histórico do Devedor
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}

            {/* ABA 2: LINHA DO TEMPO CRONOLÓGICA */}
            {abaInferior === 'timeline' && (
              <div className="p-3.5 rounded-xl border border-[#222736] bg-[#0B0C11] max-h-[220px] overflow-y-auto space-y-2.5">
                {carregandoHistorico ? (
                  <div className="py-6 text-center text-slate-400">
                    <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2 text-[#D4AF37]" />
                    Carregando histórico...
                  </div>
                ) : historicoDevedor.length === 0 ? (
                  <div className="py-6 text-center text-slate-400">
                    Nenhum contato registrado ainda para este devedor. Use a aba "Registrar
                    Resposta" ou envie uma mensagem para iniciar o histórico.
                  </div>
                ) : (
                  historicoDevedor.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="p-3 bg-[#151821] rounded-lg border border-[#222736] shadow-2xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-slate-400 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-200">
                            {item.canal || 'Contato'}
                          </span>
                          <Badge
                            variant="outline"
                            className="text-[9px] px-1.5 py-0 font-medium bg-[#0B0C11] border-[#222736] text-slate-300"
                          >
                            {item.tom}
                          </Badge>
                          {item.resultado && (
                            <Badge
                              className={`text-[9px] px-1.5 py-0 font-bold ${
                                item.resultado === 'pagou' || item.resultado === 'prometeu_pagar'
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                  : item.resultado === 'negou'
                                    ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              }`}
                            >
                              {item.resultado.replace('_', ' ')}
                            </Badge>
                          )}
                        </div>
                        <span className="font-mono text-[10px] text-slate-400">
                          {formatarDataHora(item.data_hora)}
                        </span>
                      </div>

                      {item.teor_mensagem && (
                        <p className="text-slate-300 text-xs bg-[#0B0C11] p-2 rounded border border-[#222736] italic line-clamp-3 hover:line-clamp-none transition-all">
                          &ldquo;{item.teor_mensagem}&rdquo;
                        </p>
                      )}

                      {item.resposta_devedor && (
                        <p className="text-slate-200 text-xs bg-amber-500/10 p-2 rounded border border-amber-500/30">
                          <strong className="text-amber-300">Resposta do Devedor:</strong>{' '}
                          {item.resposta_devedor}
                        </p>
                      )}

                      {item.proximos_passos && (
                        <p className="text-[11px] text-slate-400">
                          <strong className="text-slate-300">Observação / Próximos passos:</strong>{' '}
                          {item.proximos_passos}
                          {item.data_proximo_contato
                            ? ` (Previsão próximo contato: ${formatarData(item.data_proximo_contato)})`
                            : ''}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* RODAPÉ DO MODAL */}
        <div className="p-3 sm:p-4 border-t border-[#222736] bg-[#11131B] flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs bg-[#0B0C11] border-[#222736] text-slate-300 hover:bg-[#151821]"
          >
            Fechar
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={gerandoPdf}
              onClick={handleGerarNotificacaoPdf}
              className="text-xs bg-[#0B0C11] border-rose-500/30 text-rose-400 hover:bg-rose-500/10 font-semibold"
            >
              <FileDown className="h-3.5 w-3.5 mr-1 text-rose-400" />
              Notificação Extrajudicial (PDF)
            </Button>
            {/* OPÇÃO SECUNDÁRIA: Abrir WhatsApp Web manual */}
            <Button
              type="button"
              size="sm"
              onClick={handleEnviarWhatsApp}
              className="text-xs border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 bg-[#0B0C11]"
              title="Abre o WhatsApp Web no navegador (revisão manual)"
            >
              <Share2 className="h-3.5 w-3.5 mr-1" />
              WhatsApp Web
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
