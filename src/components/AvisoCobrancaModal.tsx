import { useState, useMemo, useEffect } from 'react'
import {
  MessageSquare,
  Copy,
  Check,
  Share2,
  Mail,
  Sparkles,
  Layers,
  AlertTriangle,
  Info,
  Clock,
  PhoneCall,
  ExternalLink,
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { useState as useStateExtra } from 'react'
import { Loader2, Send } from 'lucide-react'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { useTelefones } from '@/hooks/useTelefones'
import { useToast } from '@/hooks/use-toast'
import { instanciasWhatsAppService } from '@/services/instanciasWhatsApp'
import { cobrancasHistoricoService } from '@/services/cobrancasHistorico'
import { StatusContaBadge } from '@/components/StatusContaBadge'
import {
  formatarMoeda,
  formatarData,
  type ContaReceber,
  type Cliente,
  type Aluno,
} from '@/types/financeiro'
import { alunosService, isDependenteMatricula, obterDadosContratante } from '@/services/alunos'
import { UserCheck } from 'lucide-react'

export type TomMensagem = 'amigavel' | 'profissional' | 'firme' | 'urgente'

interface TomConfig {
  id: TomMensagem
  label: string
  descricao: string
  badgeCor: string
  destaque: string
}

const TONS_DISPONIVEIS: TomConfig[] = [
  {
    id: 'amigavel',
    label: 'Cordial / Amigável',
    descricao: 'Abordagem leve e atenciosa, ideal para primeiro contato ou clientes próximos.',
    badgeCor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    destaque: 'Lembrete gentil e prestativo',
  },
  {
    id: 'profissional',
    label: 'Neutro / Corporativo',
    descricao: 'Tom formal equilibrado e objetivo para o setor financeiro.',
    badgeCor: 'bg-sky-400/10 text-sky-300 border-sky-400/30',
    destaque: 'Padrão profissional recomendado',
  },
  {
    id: 'firme',
    label: 'Firme / Comercial',
    descricao: 'Mais incisivo, destaca os dias decorridos e solicita retorno com prioridade.',
    badgeCor: 'bg-amber-50 text-amber-800 border-amber-200',
    destaque: 'Atrasos moderados (7 a 30 dias)',
  },
  {
    id: 'urgente',
    label: 'Urgente / Jurídico',
    descricao: 'Notificação formal com menção a procedimentos de cobrança e prazos.',
    badgeCor: 'bg-rose-50 text-rose-700 border-rose-200',
    destaque: 'Atrasos críticos ou reincidentes',
  },
]

export interface AvisoCobrancaModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  contaPrincipal: ContaReceber | null
  todasPendenciasCliente?: ContaReceber[]
  cliente?: Cliente | null
}

function calcularDiasAtraso(dataStr?: string): { dias: number; texto: string; jaVenceu: boolean } {
  if (!dataStr) return { dias: 0, texto: 'sem data estipulada', jaVenceu: false }
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)

  const [ano, mes, dia] = dataStr.split('T')[0].split('-').map(Number)
  const venc = new Date(ano, (mes || 1) - 1, dia || 1)
  venc.setHours(0, 0, 0, 0)

  const diffMs = hoje.getTime() - venc.getTime()
  const diffDias = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffDias > 0) {
    return {
      dias: diffDias,
      texto: diffDias === 1 ? '1 dia de atraso' : `${diffDias} dias de atraso`,
      jaVenceu: true,
    }
  }
  if (diffDias === 0) {
    return {
      dias: 0,
      texto: 'vence hoje',
      jaVenceu: true,
    }
  }
  const diasFaltando = Math.abs(diffDias)
  return {
    dias: diffDias,
    texto: diasFaltando === 1 ? 'vence amanhã' : `vence em ${diasFaltando} dias`,
    jaVenceu: false,
  }
}

export function AvisoCobrancaModal({
  open,
  onOpenChange,
  contaPrincipal,
  todasPendenciasCliente = [],
  cliente,
}: AvisoCobrancaModalProps) {
  const { emitente } = useConfiguracoes()
  const { financeiroFormatado } = useTelefones()
  const { toast } = useToast()

  const [tom, setTom] = useState<TomMensagem>('profissional')
  const [modoAgrupado, setModoAgrupado] = useState<boolean>(false)
  const [copiado, setCopiado] = useState(false)
  const [alunoCorrespondente, setAlunoCorrespondente] = useState<Aluno | null>(null)

  // Texto editável da mensagem (editável antes de disparar)
  const [textoEditado, setTextoEditado] = useState<string>('')
  const [editadoManualmente, setEditadoManualmente] = useState(false)

  // Carrega se a conta ou cliente está vinculado a aluno dependente
  useEffect(() => {
    if (!open) return
    let ativo = true

    const resolverAluno = async () => {
      try {
        let alunoEnc: Aluno | null = null
        const alunoId = contaPrincipal?.aluno
        if (alunoId) {
          alunoEnc = await alunosService.obterPorId(alunoId).catch(() => null)
        }
        const cpfBusca = cliente?.cpf_cnpj || contaPrincipal?.expand?.cliente?.cpf_cnpj
        if (!alunoEnc && cpfBusca) {
          const cpfLimpo = cpfBusca.replace(/\D/g, '')
          if (cpfLimpo.length === 11) {
            const lista = await alunosService
              .listar({ filter: `cpf = "${cpfLimpo}" || cpf = "${cpfBusca}"` })
              .catch(() => [])
            if (lista.length > 0) alunoEnc = lista[0]
          }
        }
        const nomeBusca =
          cliente?.nome || contaPrincipal?.expand?.cliente?.nome || contaPrincipal?.origem
        if (!alunoEnc && nomeBusca) {
          const lista = await alunosService
            .listar({ filter: `nome = "${nomeBusca.replace(/"/g, '\\"')}"` })
            .catch(() => [])
          if (lista.length > 0) {
            alunoEnc = lista[0]
          }
        }
        if (ativo) {
          setAlunoCorrespondente(alunoEnc)
        }
      } catch (e) {
        console.warn('Erro ao resolver aluno no AvisoCobrancaModal:', e)
      }
    }

    resolverAluno()
    return () => {
      ativo = false
    }
  }, [open, contaPrincipal, cliente])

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

  // Lista de pendências a incluir: apenas a conta selecionada ou todas as do cliente
  const pendenciasConsideradas = useMemo(() => {
    if (!contaPrincipal) return []
    if (modoAgrupado && todasPendenciasCliente.length > 1) {
      return todasPendenciasCliente
    }
    return [contaPrincipal]
  }, [contaPrincipal, modoAgrupado, todasPendenciasCliente])

  const valorTotal = useMemo(() => {
    return pendenciasConsideradas.reduce((sum, c) => sum + Number(c.valor || 0), 0)
  }, [pendenciasConsideradas])

  const nomeDestinatario = useMemo(() => {
    if (infoContratante?.nome) return infoContratante.nome
    if (cliente?.nome) return cliente.nome
    if (contaPrincipal?.expand?.cliente?.nome) return contaPrincipal.expand.cliente.nome
    return 'Prezado(a) Cliente'
  }, [infoContratante, cliente, contaPrincipal])

  const telefoneDestinatario = useMemo(() => {
    if (infoContratante?.telefone) return infoContratante.telefone.replace(/\D/g, '')
    const raw = cliente?.telefone || contaPrincipal?.expand?.cliente?.telefone || ''
    return raw.replace(/\D/g, '')
  }, [infoContratante, cliente, contaPrincipal])

  const emailDestinatario = useMemo(() => {
    if (infoContratante?.email) return infoContratante.email
    return cliente?.email || contaPrincipal?.expand?.cliente?.email || ''
  }, [infoContratante, cliente, contaPrincipal])

  // Geração determinística da mensagem por Tom
  const mensagemGerada = useMemo(() => {
    if (!contaPrincipal && pendenciasConsideradas.length === 0) return ''

    const emitenteNome = emitente.nomeFantasia || 'INFOLEGIS'
    const telFinanceiro = financeiroFormatado || '(67) 3272-5750 e (67) 99932-9516'
    const emailFinanceiro = emitente.email || 'infolegis.contabil@gmail.com'
    const rodapeContatos =
      `\n\nEm caso de dúvidas ou envio do comprovante:\n` +
      `Tel/WhatsApp: ${telFinanceiro}\n` +
      `E-mail: ${emailFinanceiro}\n` +
      `Atenciosamente,\n` +
      `*Setor Financeiro — ${emitenteNome}*`
    const assinatura = ''

    // Citação do aluno beneficiário quando direcionado ao responsável
    const linhaAlunoBeneficiario = infoContratante?.alunoNome
      ? `• *Referente ao aluno:* ${infoContratante.alunoNome}\n\n`
      : ''

    // Detalhamento das pendências
    const ehMultiplo = pendenciasConsideradas.length > 1

    let detalhamento = ''
    if (ehMultiplo) {
      const linhas = pendenciasConsideradas.map((c, idx) => {
        const infoAtraso = calcularDiasAtraso(c.data_vencimento)
        const vencFormatado = formatarData(c.data_vencimento)
        const atrasoStr =
          infoAtraso.dias > 0
            ? ` (${infoAtraso.dias} dias em atraso)`
            : infoAtraso.dias === 0
              ? ' (vence hoje)'
              : ''
        return `  ${idx + 1}. *${c.descricao}*: ${formatarMoeda(c.valor)} — Vencimento: ${vencFormatado}${atrasoStr}`
      })
      detalhamento = `\n\n*Relação de pendências em aberto (${pendenciasConsideradas.length} títulos):*\n${linhas.join('\n')}\n*VALOR TOTAL:* ${formatarMoeda(valorTotal)}`
    } else {
      const c = contaPrincipal || pendenciasConsideradas[0]
      const infoAtraso = calcularDiasAtraso(c.data_vencimento)
      const vencFormatado = formatarData(c.data_vencimento)
      const atrasoStr =
        infoAtraso.dias > 0
          ? `*Dias em atraso:* ${infoAtraso.dias} dia(s)\n`
          : infoAtraso.dias === 0
            ? `*Situação:* Vence hoje!\n`
            : `*Situação:* A vencer em ${Math.abs(infoAtraso.dias)} dia(s)\n`

      detalhamento = `\n\n*Dados do título em aberto:*\n• *Descrição:* ${c.descricao}${c.curso ? ` (${c.curso})` : ''}\n• *Valor:* ${formatarMoeda(c.valor)}\n• *Vencimento:* ${vencFormatado}\n• ${atrasoStr.replace('\n', '')}`
    }

    // Variações de tom
    switch (tom) {
      case 'amigavel': {
        const saudacao = `Olá, ${nomeDestinatario}! Tudo bem com você?`
        const corpo = ehMultiplo
          ? `Esperamos que esteja tendo um ótimo dia! Entramos em contato gentilmente para lembrá-lo(a) sobre algumas pendências financeiras em aberto registradas junto à ${emitenteNome}. Compreendemos que a rotina é bastante dinâmica e isso pode ter passado despercebido.`
          : `Esperamos que esteja tendo um ótimo dia! Entramos em contato gentilmente para lembrá-lo(a) sobre um título financeiro em aberto registrado junto à ${emitenteNome}. Compreendemos que na correria do dia a dia isso pode ter passado despercebido.`

        const fechamento = `\n\nSe o pagamento já foi efetuado, por gentileza desconsidere esta mensagem ou nos envie o comprovante. Caso precise de 2ª via do boleto, nova chave PIX ou qualquer apoio para regularização, estamos inteiramente à disposição para te ajudar!`

        return `${saudacao}\n\n${corpo}\n\n${linhaAlunoBeneficiario}${detalhamento}${fechamento}${rodapeContatos}${assinatura}`
      }

      case 'profissional': {
        const saudacao = `Prezado(a) ${nomeDestinatario},`
        const corpo = ehMultiplo
          ? `Comunicamos que, em consulta ao nosso sistema financeiro na ${emitenteNome}, identificamos pendências em aberto vinculadas ao seu cadastro.`
          : `Comunicamos que, em consulta ao nosso sistema financeiro na ${emitenteNome}, identificamos que a fatura indicada abaixo encontra-se em aberto.`

        const fechamento = `\n\nSolicitamos a gentileza de regularizar a situação ou nos encaminhar o respectivo comprovante de quitação caso o pagamento já tenha sido realizado. Caso necessite de 2ª via ou informações atualizadas para pagamento, estamos à disposição.`

        return `${saudacao}\n\n${corpo}\n\n${linhaAlunoBeneficiario}${detalhamento}${fechamento}${rodapeContatos}${assinatura}`
      }

      case 'firme': {
        const saudacao = `A/C: ${nomeDestinatario}`
        const corpo = ehMultiplo
          ? `Constatamos que os títulos discriminados abaixo permanecem em aberto junto ao departamento financeiro da ${emitenteNome}, constando atraso nos pagamentos.`
          : `Constatamos que o título discriminado abaixo permanece em aberto junto ao departamento financeiro da ${emitenteNome}, constando atraso no pagamento.`

        const fechamento = `\n\n*Solicitamos com prioridade a quitação dos valores ou o envio do comprovante*, a fim de manter seu cadastro regularizado e evitar encargos adicionais ou suspensão de serviços/acessos vinculados.\n\nAguardamos seu retorno para confirmação da regularização.`

        return `${saudacao}\n\n${corpo}\n\n${linhaAlunoBeneficiario}${detalhamento}${fechamento}${rodapeContatos}${assinatura}`
      }

      case 'urgente': {
        const saudacao = `*NOTIFICAÇÃO DE COBRANÇA PENDENTE*\n*Destinatário:* ${nomeDestinatario}`
        const corpo = ehMultiplo
          ? `Servimo-nos deste aviso formal para notificar a existência de débitos vencidos e não quitados junto à ${emitenteNome}. A ausência de regularização poderá acarretar a adoção de medidas administrativas cabíveis.`
          : `Servimo-nos deste aviso formal para notificar a existência de débito vencido e não quitado junto à ${emitenteNome}. A ausência de regularização poderá acarretar a adoção de medidas administrativas cabíveis.`

        const fechamento = `\n\n*PRAZO DE REGULARIZAÇÃO:* Solicitamos a quitação imediata dos valores ou envio do comprovante em até 24 horas úteis para baixa definitiva em nosso sistema financeiro.\n\nCaso o débito já tenha sido liquidado recentemente, solicitamos o envio urgente do comprovante para sustação dos procedimentos de cobrança.`

        return `${saudacao}\n\n${corpo}\n\n${linhaAlunoBeneficiario}${detalhamento}${fechamento}${rodapeContatos}${assinatura}`
      }
    }
  }, [
    tom,
    nomeDestinatario,
    infoContratante,
    pendenciasConsideradas,
    contaPrincipal,
    valorTotal,
    emitente,
    financeiroFormatado,
  ])

  useEffect(() => {
    if (!editadoManualmente) {
      setTextoEditado(mensagemGerada)
    }
  }, [mensagemGerada, editadoManualmente])

  const textoFinalDisparo = textoEditado !== '' ? textoEditado : mensagemGerada

  const tomParaHistorico = useMemo(() => {
    if (tom === 'amigavel') return 'Leve e Amigável'
    if (tom === 'firme') return 'Firme'
    if (tom === 'urgente') return 'Notificação Extrajudicial'
    return 'Formal e Direto'
  }, [tom])

  const registrarHistoricoAviso = async (
    canal: 'WhatsApp' | 'E-mail',
    textoDisparado: string,
    sucessoFlag = true,
  ) => {
    try {
      await cobrancasHistoricoService.criar({
        nome_contato: nomeDestinatario,
        canal,
        data_hora: new Date().toISOString(),
        tom: tomParaHistorico,
        teor_mensagem: textoDisparado,
        resultado: 'sem_resposta',
        proximos_passos: `Aviso gerado via modal de cobrança (${canal}). Aguardando retorno.`,
        valor_cobrado: Number(valorTotal || 0),
        sucesso: sucessoFlag,
      })
    } catch (err) {
      console.warn('Registro de aviso no histórico:', err)
    }
  }

  const handleCopiarMensagem = async () => {
    try {
      await navigator.clipboard.writeText(textoFinalDisparo)
      setCopiado(true)
      toast({
        title: 'Mensagem copiada e registrada!',
        description: 'Texto pronto copiado e tentativa anotada no histórico.',
      })
      setTimeout(() => setCopiado(false), 2500)
      await registrarHistoricoAviso('WhatsApp', textoFinalDisparo, true)
    } catch {
      toast({
        title: 'Erro ao copiar',
        description: 'Selecione o texto manualmente para copiar.',
        variant: 'destructive',
      })
    }
  }

  // Envio DIRETO pela instância WhatsApp conectada (Evolution API). O manual (wa.me) continua igual.
  const [enviandoApi, setEnviandoApi] = useState(false)
  const handleEnviarWhatsAppApi = async () => {
    if (!telefoneDestinatario) {
      toast({ title: 'Cliente sem telefone', variant: 'destructive' })
      return
    }
    const textoParaEnviar = textoFinalDisparo.trim()
    if (!textoParaEnviar) {
      toast({ title: 'Mensagem vazia', variant: 'destructive' })
      return
    }

    setEnviandoApi(true)
    try {
      const res = await instanciasWhatsAppService.enviarDireto({
        numero: telefoneDestinatario,
        texto: textoParaEnviar,
      })
      if (res.success) {
        toast({
          title: '✅ Enviado pela instância ' + (res.instancia || ''),
          description: 'Mensagem entregue ao WhatsApp do cliente.',
        })
        await registrarHistoricoAviso('WhatsApp', textoParaEnviar, true)
      } else {
        toast({
          title: 'Falha no envio',
          description:
            res.error ||
            'Instância WhatsApp não conectada — conecte em Configurações → Instâncias WhatsApp.',
          variant: 'destructive',
        })
        await registrarHistoricoAviso('WhatsApp', textoParaEnviar, false)
      }
    } catch (err: unknown) {
      const e2 = err as {
        response?: { message?: string; data?: { error?: string } }
        message?: string
      }
      toast({
        title: 'Falha no envio',
        description:
          e2?.response?.data?.error ||
          e2?.response?.message ||
          e2?.message ||
          'Instância WhatsApp não conectada — conecte em Configurações → Instâncias WhatsApp.',
        variant: 'destructive',
      })
      await registrarHistoricoAviso('WhatsApp', textoParaEnviar, false)
    } finally {
      setEnviandoApi(false)
    }
  }

  const handleEnviarWhatsApp = async () => {
    const encoded = encodeURIComponent(textoFinalDisparo)
    const url = telefoneDestinatario
      ? `https://wa.me/55${telefoneDestinatario}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`
    window.open(url, '_blank')
    await registrarHistoricoAviso('WhatsApp', textoFinalDisparo, true)
  }

  const handleEnviarEmail = async () => {
    const assunto = encodeURIComponent(
      `Aviso de Cobrança — ${emitente.nomeFantasia || 'INFOLEGIS'}`,
    )
    const corpo = encodeURIComponent(textoFinalDisparo.replace(/\*/g, ''))
    const mailto = emailDestinatario
      ? `mailto:${emailDestinatario}?subject=${assunto}&body=${corpo}`
      : `mailto:?subject=${assunto}&body=${corpo}`
    window.location.href = mailto
    await registrarHistoricoAviso('E-mail', textoFinalDisparo, true)
  }

  if (!contaPrincipal && pendenciasConsideradas.length === 0) return null

  const infoContaUnica = contaPrincipal ? calcularDiasAtraso(contaPrincipal.data_vencimento) : null
  const temMaisDeUma = todasPendenciasCliente.length > 1

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[92vh] flex flex-col bg-[#151821] border-[#222736] text-slate-100 p-0 overflow-hidden shadow-2xl">
        {/* Cabeçalho */}
        <div className="p-5 sm:p-6 border-b border-[#222736] bg-[#11131B]">
          <DialogHeader className="space-y-1 text-left">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20">
                <MessageSquare className="h-3.5 w-3.5 text-[#D4AF37]" />
                Aviso de Cobrança Inteligente
              </span>
              {contaPrincipal && (
                <StatusContaBadge
                  status={contaPrincipal.status}
                  dataVencimento={contaPrincipal.data_vencimento}
                  tipo="receber"
                />
              )}
              {infoContaUnica && infoContaUnica.jaVenceu && (
                <Badge className="bg-rose-500/15 text-rose-400 border border-rose-500/30 font-bold text-[10px]">
                  <Clock className="h-3 w-3 mr-1" />
                  {infoContaUnica.texto}
                </Badge>
              )}
            </div>
            <DialogTitle className="text-xl font-bold text-slate-100">
              Gerar Mensagem de Cobrança
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              Mensagem pronta personalizada com dados de vencimento, valor e atraso. Escolha o tom
              ideal para cada cliente e envie por WhatsApp ou e-mail.
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs">
          {/* Card Resumo do Cliente e Valores */}
          <div className="p-3.5 rounded-xl border border-[#222736] bg-[#0B0C11] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  {infoContratante ? 'Destinatário da Cobrança' : 'Cliente Notificado'}
                </p>
                {infoContratante && (
                  <Badge className="bg-[#D4AF37] text-slate-950 font-bold text-[10px] px-2 py-0 flex items-center gap-1">
                    <UserCheck className="h-3 w-3" />
                    Contratante responsável
                  </Badge>
                )}
              </div>
              <h4 className="text-sm font-bold text-slate-100 mt-0.5">{nomeDestinatario}</h4>
              {infoContratante && (
                <p className="text-[11px] text-[#D4AF37] font-medium">
                  Referente ao aluno: <strong>{infoContratante.alunoNome}</strong>
                </p>
              )}
              <p className="text-[11px] text-slate-400">
                {infoContratante?.cpf
                  ? `CPF: ${infoContratante.cpf} • `
                  : cliente?.cpf_cnpj
                    ? `CPF/CNPJ: ${cliente.cpf_cnpj} • `
                    : ''}
                {telefoneDestinatario
                  ? `Tel/WhatsApp: ${telefoneDestinatario}`
                  : 'Sem telefone cadastrado'}
              </p>
            </div>

            <div className="sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-[#222736]">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                {modoAgrupado && temMaisDeUma ? 'Total de Pendências' : 'Valor do Título'}
              </p>
              <p className="text-lg font-black text-rose-400 font-mono tabular-nums tracking-tight">
                {formatarMoeda(valorTotal)}
              </p>
              <p className="text-[11px] text-slate-400">
                {pendenciasConsideradas.length === 1
                  ? `Venc.: ${contaPrincipal ? formatarData(contaPrincipal.data_vencimento) : '-'}`
                  : `${pendenciasConsideradas.length} títulos agrupados`}
              </p>
            </div>
          </div>

          {/* Opção de Agrupamento de Cobranças (quando houver mais de uma) */}
          {temMaisDeUma && (
            <div className="p-3 bg-sky-500/10 border border-sky-500/20 rounded-xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-400 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-200 text-xs">
                    Este cliente possui {todasPendenciasCliente.length} contas em aberto
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Deseja unificar todas as pendências em um único aviso de cobrança?
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant={modoAgrupado ? 'default' : 'outline'}
                  onClick={() => setModoAgrupado(!modoAgrupado)}
                  className={
                    modoAgrupado
                      ? 'bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 text-xs h-7 px-3 font-bold'
                      : 'text-xs h-7 px-3 border-[#222736] text-slate-300 hover:bg-[#151821] bg-[#0B0C11]'
                  }
                >
                  {modoAgrupado ? 'Agrupado (Todos)' : 'Apenas Esta Conta'}
                </Button>
              </div>
            </div>
          )}

          {/* Seletor de Tons da Mensagem */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                Selecione o Tom da Mensagem
              </Label>
              <span className="text-[11px] text-slate-400">
                Determina o estilo de comunicação com o cliente
              </span>
            </div>

            <RadioGroup
              value={tom}
              onValueChange={(val) => setTom(val as TomMensagem)}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            >
              {TONS_DISPONIVEIS.map((t) => {
                const ativo = tom === t.id
                return (
                  <label
                    key={t.id}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      ativo
                        ? 'border-[#D4AF37] bg-[#D4AF37]/10 shadow-xs'
                        : 'border-[#222736] bg-[#0B0C11] hover:bg-[#151821]'
                    }`}
                  >
                    <RadioGroupItem value={t.id} id={t.id} className="mt-0.5 text-[#D4AF37]" />
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-slate-100">{t.label}</span>
                        <Badge
                          variant="outline"
                          className="text-[9px] px-1.5 py-0 font-medium bg-[#151821] border-[#222736] text-slate-300"
                        >
                          {t.destaque}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{t.descricao}</p>
                    </div>
                  </label>
                )
              })}
            </RadioGroup>
          </div>

          {/* Área de Visualização e Edição da Mensagem */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="preview-mensagem" className="text-xs font-bold text-slate-200">
                Mensagem Pronta para Envio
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
                    title="Restaura o texto original sugerido"
                  >
                    Restaurar padrão
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopiarMensagem}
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
              id="preview-mensagem"
              value={textoEditado}
              onChange={(e) => {
                setTextoEditado(e.target.value)
                setEditadoManualmente(true)
              }}
              rows={11}
              className="font-sans text-xs bg-[#0B0C11] border-[#222736] resize-y leading-relaxed text-slate-100 focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
              placeholder="Digite ou personalize o texto a ser enviado..."
            />
          </div>

          {/* Rodapé informativo do emitente */}
          <div className="p-2.5 rounded-xl bg-[#0B0C11] border border-[#222736] flex items-start gap-2 text-[11px] text-slate-400">
            <Info className="h-4 w-4 text-[#D4AF37] shrink-0 mt-0.5" />
            <p>
              Os dados de contato ({emitente.nomeFantasia}, telefones e e-mail) no rodapé da
              mensagem são sincronizados a partir das{' '}
              <strong className="text-slate-300">Configurações do Emitente</strong>.
            </p>
          </div>
        </div>

        {/* Ações do Rodapé */}
        <div className="p-4 sm:p-5 border-t border-[#222736] bg-[#11131B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs bg-[#0B0C11] border-[#222736] text-slate-300 hover:bg-[#151821]"
          >
            Fechar
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopiarMensagem}
              className="text-xs border-[#222736] text-slate-300 hover:text-[#D4AF37] hover:bg-[#151821] font-semibold bg-[#0B0C11]"
            >
              {copiado ? (
                <>
                  <Check className="h-3.5 w-3.5 mr-1.5 text-emerald-400" />
                  Copiado para Área de Transferência
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 mr-1.5 text-slate-400" />
                  Copiar Mensagem
                </>
              )}
            </Button>
            {emailDestinatario && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleEnviarEmail}
                className="text-xs border-[#222736] text-slate-300 hover:bg-[#151821] bg-[#0B0C11]"
                title={`Enviar e-mail para ${emailDestinatario}`}
              >
                <Mail className="h-3.5 w-3.5 mr-1.5 text-sky-400" />
                E-mail
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={enviandoApi}
              onClick={handleEnviarWhatsAppApi}
              className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-xs"
              title="Envia direto pela instância WhatsApp conectada (Evolution API)"
            >
              {enviandoApi ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5 mr-1.5" />
              )}
              Enviar via WhatsApp (API)
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleEnviarWhatsApp}
              className="text-xs border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 shadow-xs bg-[#0B0C11]"
              title="Abrir no WhatsApp Web / App (manual)"
            >
              <Share2 className="h-3.5 w-3.5 mr-1" />
              WhatsApp Web
            </Button>{' '}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
