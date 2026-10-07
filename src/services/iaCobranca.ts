import type { Devedor, CobrancaHistoricoItem, CanalCobranca, TomCobranca } from '@/types/financeiro'
import { formatarMoeda, formatarData } from '@/types/financeiro'
import { parseDataLocalZerada, obterHojeLocalIso } from '@/utils/datasFinanceiras'

export type PrioridadeCobranca = 'alta' | 'media' | 'baixa'

export interface SugestaoCobrancaIA {
  canalSugerido: CanalCobranca
  tomSugerido: TomCobranca
  dataSugerida: string // YYYY-MM-DD
  prioridade: PrioridadeCobranca
  scorePrioridade: number // 0-100
  motivoJustificativa: string
  deveCobrarHoje: boolean
  historicoContatosTotal: number
  diasSemContato: number
  proximoPassoTexto: string
}

export interface AlertaCobrancaDia {
  devedor: Devedor
  diasAtraso: number
  valorEmAberto: number
  sugestao: SugestaoCobrancaIA
  ultimoContato?: CobrancaHistoricoItem
}

/**
 * Calcula dias entre duas datas (ou até hoje se d2 omitido), imune a fuso UTC
 */
export function diferencaEmDias(data1Str?: string, data2: Date = new Date()): number {
  if (!data1Str) return 999
  const d1 = parseDataLocalZerada(data1Str)
  if (!d1) return 999
  const d2 = new Date(data2.getFullYear(), data2.getMonth(), data2.getDate(), 0, 0, 0, 0)
  const diffMs = d2.getTime() - d1.getTime()
  return Math.round(diffMs / (1000 * 60 * 60 * 24))
}

/**
 * Gera as mensagens prontas nos 3 tons padrão solicitados pelo usuário:
 * 1. Tom leve e amigável (primeiro contato)
 * 2. Tom formal e direto (segundo contato)
 * 3. Tom firme (terceiro contato)
 * Citando nome do devedor, valor em aberto e vencimento.
 */
export function gerarMensagensProntas3Tons(params: {
  nomeDevedor: string
  valorEmAberto: number
  dataVencimento?: string
  parcelasEmAberto?: number
  descricaoDivida?: string
  nomeEmitente?: string
  telefoneEmitente?: string
  emailEmitente?: string
}) {
  const {
    nomeDevedor,
    valorEmAberto,
    dataVencimento,
    parcelasEmAberto = 1,
    descricaoDivida,
    nomeEmitente = 'INFOLEGIS',
    telefoneEmitente = '(67) 99932-9516',
    emailEmitente,
  } = params

  const valorFmt = formatarMoeda(valorEmAberto)
  const vencFmt = dataVencimento ? formatarData(dataVencimento) : 'com vencimento recente'
  const parcTxt = parcelasEmAberto > 1 ? ` (${parcelasEmAberto} parcelas)` : ''
  const descTxt = descricaoDivida ? ` referente a ${descricaoDivida}` : ''

  const contatosRodapeLinhas: string[] = []
  if (telefoneEmitente) {
    contatosRodapeLinhas.push(`Tel/WhatsApp: ${telefoneEmitente}`)
  } else {
    contatosRodapeLinhas.push('Tel/WhatsApp: (67) 3272-5750 e (67) 99932-9516')
  }
  contatosRodapeLinhas.push(`E-mail: ${emailEmitente || 'infolegis.contabil@gmail.com'}`)

  const contatosRodape = contatosRodapeLinhas.join('\n')

  const rodape =
    `\n\nEm caso de dúvidas ou envio do comprovante:\n` +
    `${contatosRodape}\n` +
    `Atenciosamente,\n` +
    `*Setor Financeiro — ${nomeEmitente}*`

  // 1. TOM LEVE E AMIGÁVEL — PRIMEIRO CONTATO
  const leveAmigavel =
    `Olá, ${nomeDevedor}! Tudo bem com você?\n\n` +
    `Passamos por aqui para um lembrete gentil sobre a pendência financeira${descTxt} junto à ${nomeEmitente}.\n\n` +
    `• *Valor em aberto:* ${valorFmt}${parcTxt}\n` +
    `• *Data de vencimento:* ${vencFmt}\n\n` +
    `Sabemos que com a correria do dia a dia isso pode ter passado despercebido. Caso já tenha realizado o pagamento, desconsidere esta mensagem. Se precisar da 2ª via do boleto ou da chave PIX para facilitar, basta nos responder por aqui!` +
    rodape

  // 2. TOM FORMAL E DIRETO — SEGUNDO CONTATO
  const formalDireto =
    `Prezado(a) ${nomeDevedor},\n\n` +
    `Entramos em contato para verificar a regularização do débito pendente${descTxt} registrado no sistema financeiro da ${nomeEmitente}.\n\n` +
    `• *Devedor:* ${nomeDevedor}\n` +
    `• *Valor em aberto:* ${valorFmt}${parcTxt}\n` +
    `• *Vencimento original:* ${vencFmt}\n\n` +
    `Solicitamos a gentileza de nos encaminhar o comprovante de quitação ou nos informar a previsão de liquidação para atualização do seu cadastro.` +
    rodape

  // 3. TOM FIRME — TERCEIRO CONTATO
  const firme =
    `A/C: ${nomeDevedor}\n\n` +
    `*AVISO DE COBRANÇA — REGULARIZAÇÃO DE DÉBITO*\n\n` +
    `Constatamos que o débito${descTxt} no valor de *${valorFmt}*${parcTxt}, com vencimento em *${vencFmt}*, permanece em aberto após tentativas anteriores de contato.\n\n` +
    `Solicitamos a quitação prioritária do valor ou apresentação de proposta para acordo amigável nas próximas 24 horas, visando evitar o envio do processo para cobrança extrajudicial e demais medidas cabíveis.\n\n` +
    `Aguardamos seu retorno urgente com o respectivo comprovante.` +
    rodape

  return {
    leveAmigavel,
    formalDireto,
    firme,
  }
}

/**
 * Motor de IA / Heurístico de Cobrança:
 * Analisa o histórico de contatos do devedor, dias de atraso, respostas anteriores
 * e histórico global de sucessos (aprendizado) para sugerir:
 * - Próximo canal ideal (WhatsApp, E-mail ou Ligação)
 * - Tom mais adequado (Leve, Formal ou Firme)
 * - Data recomendada de próximo contato
 * - Prioridade no alerta diário
 */
export function analisarDevedorComIA(
  devedor: Devedor,
  historicoDevedor: CobrancaHistoricoItem[] = [],
  historicoGlobal: CobrancaHistoricoItem[] = [],
): SugestaoCobrancaIA {
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)

  // 1. Métricas temporais
  const diasAtrasoVencimento = devedor.data_vencimento
    ? Math.max(0, diferencaEmDias(devedor.data_vencimento, hoje))
    : 0

  const contatosOrdenados = [...historicoDevedor].sort(
    (a, b) => new Date(b.data_hora).getTime() - new Date(a.data_hora).getTime(),
  )

  const totalContatos = contatosOrdenados.length
  const ultimoContato = contatosOrdenados[0]
  const diasSemContato = ultimoContato
    ? Math.max(0, diferencaEmDias(ultimoContato.data_hora, hoje))
    : diasAtrasoVencimento

  // 2. Aprendizado estatístico de canais que funcionam (global + local)
  const contatosComSucesso = historicoGlobal.filter(
    (h) => h.sucesso || h.resultado === 'pagou' || h.resultado === 'prometeu_pagar',
  )
  const canalMaisEfetivoGlobal: CanalCobranca = (() => {
    const contagem: Record<CanalCobranca, number> = { WhatsApp: 0, 'E-mail': 0, Ligação: 0 }
    contatosComSucesso.forEach((c) => {
      if (c.canal && contagem[c.canal] !== undefined) contagem[c.canal]++
    })
    if (contagem.WhatsApp >= contagem.Ligação && contagem.WhatsApp >= contagem['E-mail'])
      return 'WhatsApp'
    if (contagem.Ligação >= contagem['E-mail']) return 'Ligação'
    return 'E-mail'
  })()

  // 3. Determinação do TOM
  let tomSugerido: TomCobranca = 'Leve e Amigável'
  let motivoTom = ''

  if (totalContatos === 0) {
    // Primeiro contato
    if (diasAtrasoVencimento <= 15) {
      tomSugerido = 'Leve e Amigável'
      motivoTom = 'Primeiro contato amigável (lembrete cordial de vencimento).'
    } else if (diasAtrasoVencimento <= 45) {
      tomSugerido = 'Formal e Direto'
      motivoTom = 'Primeiro contato, mas com atraso superior a 15 dias (tom formal).'
    } else {
      tomSugerido = 'Firme'
      motivoTom = 'Atraso crítico superior a 45 dias sem contato prévio.'
    }
  } else if (totalContatos === 1) {
    // Segundo contato
    if (ultimoContato?.resultado === 'sem_resposta' || ultimoContato?.resultado === 'negou') {
      tomSugerido = 'Formal e Direto'
      motivoTom = 'Segundo contato após ausência de retorno no primeiro (escalonamento formal).'
    } else if (
      ultimoContato?.resultado === 'pediu_prazo' ||
      ultimoContato?.resultado === 'prometeu_pagar'
    ) {
      tomSugerido = 'Formal e Direto'
      motivoTom = 'Acompanhamento de prazo acordado no contato anterior.'
    } else {
      tomSugerido = 'Formal e Direto'
      motivoTom = 'Segundo contato padrão corporativo.'
    }
  } else {
    // Terceiro contato ou mais
    if (diasAtrasoVencimento > 30 || totalContatos >= 3) {
      tomSugerido = 'Firme'
      motivoTom = `${totalContatos}º contato após tentativas anteriores sem quitação (tom firme/notificação).`
    } else {
      tomSugerido = 'Formal e Direto'
      motivoTom = 'Reiteração formal de cobrança.'
    }
  }

  // 4. Determinação do CANAL
  let canalSugerido: CanalCobranca = 'WhatsApp'
  let motivoCanal = ''

  const temWhatsapp = Boolean(devedor.whatsapp || devedor.telefone)
  const temEmail = Boolean(devedor.email)

  if (totalContatos === 0) {
    if (temWhatsapp) {
      canalSugerido = 'WhatsApp'
      motivoCanal = 'Canal de maior agilidade e taxa de resposta para primeiro contato.'
    } else if (temEmail) {
      canalSugerido = 'E-mail'
      motivoCanal = 'WhatsApp não cadastrado; recomendada notificação por e-mail.'
    } else {
      canalSugerido = 'Ligação'
      motivoCanal = 'Contato telefônico direto.'
    }
  } else {
    // Se o último canal não teve resposta há mais de 3 dias, alternar
    const ultimoCanal = ultimoContato?.canal
    if (ultimoContato?.resultado === 'sem_resposta' && diasSemContato >= 2) {
      if (ultimoCanal === 'WhatsApp' && temEmail) {
        canalSugerido = 'E-mail'
        motivoCanal = 'Sem retorno via WhatsApp; alternando para E-mail formal.'
      } else if (ultimoCanal === 'WhatsApp' || ultimoCanal === 'E-mail') {
        canalSugerido = 'Ligação'
        motivoCanal =
          'Sem retorno por canais escritos; recomendada Ligação direta com o responsável.'
      } else {
        canalSugerido = 'WhatsApp'
        motivoCanal = 'Tentativa de reengajamento via WhatsApp.'
      }
    } else if (ultimoContato?.resultado === 'prometeu_pagar') {
      canalSugerido = ultimoCanal || 'WhatsApp'
      motivoCanal = `Manter canal de sucesso anterior (${canalSugerido}) para confirmação do pagamento.`
    } else {
      canalSugerido = temWhatsapp ? canalMaisEfetivoGlobal : temEmail ? 'E-mail' : 'Ligação'
      motivoCanal = `Canal com maior taxa histórica de regularização no sistema (${canalSugerido}).`
    }
  }

  // 5. Determinação da DATA DO PRÓXIMO CONTATO e se DEVE COBRAR HOJE
  const hojeIso = obterHojeLocalIso(hoje)
  let dataSugerida = hojeIso
  let deveCobrarHoje = false
  let intervaloDiasRecomendado = 3

  if (totalContatos === 0) {
    // Nunca contatado e está vencido -> Cobrar HOJE
    deveCobrarHoje = diasAtrasoVencimento > 0
    dataSugerida = hojeIso
  } else {
    // Se havia uma data agendada no último contato
    if (ultimoContato?.data_proximo_contato) {
      const dataAgendadaIso = ultimoContato.data_proximo_contato.slice(0, 10)
      dataSugerida = dataAgendadaIso
      deveCobrarHoje = dataAgendadaIso <= hojeIso
    } else {
      // Define intervalo baseado no resultado do último
      if (ultimoContato?.resultado === 'prometeu_pagar') {
        intervaloDiasRecomendado = 3
      } else if (ultimoContato?.resultado === 'pediu_prazo') {
        intervaloDiasRecomendado = 5
      } else if (ultimoContato?.resultado === 'sem_resposta') {
        intervaloDiasRecomendado = 2 // recontatar mais rápido se não respondeu
      } else {
        intervaloDiasRecomendado = 4
      }

      const ultDate = parseDataLocalZerada(ultimoContato.data_hora) || new Date()
      const proximaData = new Date(ultDate)
      proximaData.setDate(proximaData.getDate() + intervaloDiasRecomendado)
      dataSugerida = obterHojeLocalIso(proximaData)
      deveCobrarHoje = diasSemContato >= intervaloDiasRecomendado
    }
  }

  // 6. Cálculo da PRIORIDADE e SCORE (0 a 100)
  // Fatores: valor em aberto (0-35), dias de atraso (0-35), dias sem contato (0-20), reincidência sem resposta (0-10)
  let score = 0

  // Valor
  const valor = Number(devedor.valor_em_aberto || 0)
  if (valor >= 5000) score += 35
  else if (valor >= 2000) score += 28
  else if (valor >= 800) score += 20
  else if (valor > 0) score += 12

  // Atraso
  if (diasAtrasoVencimento >= 60) score += 35
  else if (diasAtrasoVencimento >= 30) score += 28
  else if (diasAtrasoVencimento >= 15) score += 20
  else if (diasAtrasoVencimento > 0) score += 12

  // Dias sem contato
  if (diasSemContato >= 10) score += 20
  else if (diasSemContato >= 5) score += 15
  else if (diasSemContato >= 2) score += 10
  else score += 5

  // Devedor nunca contatado ganha prioridade de triagem
  if (totalContatos === 0 && diasAtrasoVencimento > 0) {
    score += 10
  }

  let prioridade: PrioridadeCobranca = 'baixa'
  if (score >= 65) prioridade = 'alta'
  else if (score >= 40) prioridade = 'media'

  const justificativa = `${motivoTom} ${motivoCanal}`
  const proximoPassoTexto = deveCobrarHoje
    ? `Entrar em contato HOJE via ${canalSugerido} com tom "${tomSugerido}".`
    : `Próximo contato previsto para ${formatarData(dataSugerida)} via ${canalSugerido}.`

  return {
    canalSugerido,
    tomSugerido,
    dataSugerida,
    prioridade,
    scorePrioridade: Math.min(score, 100),
    motivoJustificativa: justificativa,
    deveCobrarHoje,
    historicoContatosTotal: totalContatos,
    diasSemContato,
    proximoPassoTexto,
  }
}
