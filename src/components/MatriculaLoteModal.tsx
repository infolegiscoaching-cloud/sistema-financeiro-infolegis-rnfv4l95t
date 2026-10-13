import React, { useState, useMemo, useEffect } from 'react'
import {
  Sparkles,
  Upload,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileSpreadsheet,
  Users,
  Calendar,
  CreditCard,
  Banknote,
  Loader2,
  ArrowRight,
  RefreshCw,
  Info,
  Check,
  ChevronDown,
  ChevronUp,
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
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  alunosService,
  calcularDatasParcelas,
  calcularValoresParcelas,
  labelMeioPagamento,
  type AlunoInput,
} from '@/services/alunos'
import type { Turma, Aluno, FormaPagamentoAluno, MeioPagamentoAluno } from '@/types/financeiro'
import { formatarMoeda, formatarData } from '@/types/financeiro'

export interface MatriculaLoteModalProps {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  turmas: Turma[]
  alunosExistentes: Aluno[]
  onConcluido: () => void | Promise<void>
  onAbrirDocumentosAluno?: (aluno: Aluno) => void
}

export interface RegistroParsed {
  linhaOriginal: number
  textoBruto: string
  nome: string
  cpf?: string
  cpfLimpo?: string
  email?: string
  telefone?: string
  endereco?: string
  valorIndividual?: number
  incompleto: boolean
  motivoIncompleto?: string
  duplicado: boolean
  motivoDuplicado?: string
  cadastradoId?: string
  alunoCompleto?: Aluno
  statusCadastro?: 'pendente' | 'criado' | 'erro'
  statusConfirmacao?: 'pendente' | 'confirmado' | 'erro'
  erroMensagem?: string
}

function normalizarCpf(str?: string): string {
  if (!str) return ''
  return str.replace(/\D/g, '')
}

function normalizarNome(str?: string): string {
  if (!str) return ''
  return str
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

// Lista de parcelas sequenciais de 2x até 48x (2, 3, 4, ..., 48)
const OPCOES_PARCELAS = Array.from({ length: 47 }, (_, i) => i + 2)

// Heurísticas de detecção inteligente de campos caso a planilha venha fora de ordem
function isCpfProvavel(token: string): boolean {
  const digits = token.replace(/\D/g, '')
  return (
    digits.length === 11 && (token.includes('.') || token.includes('-') || !/[a-zA-Z]/.test(token))
  )
}

function isEmailProvavel(token: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(token)
}

function isTelefoneProvavel(token: string): boolean {
  const digits = token.replace(/\D/g, '')
  return (
    (digits.length === 10 || digits.length === 11) &&
    (token.includes('(') || token.includes('-') || token.startsWith('+') || token.startsWith('9'))
  )
}

function isValorProvavel(token: string): number | null {
  const limpo = token.replace(/R\$/gi, '').trim()
  if (!limpo) return null
  // Formato brasileiro "1.500,00" ou internacional "1500.00"
  let parsed = NaN
  if (limpo.includes(',') && limpo.includes('.')) {
    parsed = parseFloat(limpo.replace(/\./g, '').replace(',', '.'))
  } else if (limpo.includes(',')) {
    parsed = parseFloat(limpo.replace(',', '.'))
  } else if (!isNaN(Number(limpo))) {
    parsed = parseFloat(limpo)
  }
  return isNaN(parsed) || parsed <= 0 ? null : parsed
}

export function MatriculaLoteModal({
  aberto,
  onOpenChange,
  turmas,
  alunosExistentes,
  onConcluido,
  onAbrirDocumentosAluno,
}: MatriculaLoteModalProps) {
  const { toast } = useToast()

  // Etapa do fluxo: 1 (Configuração, colagem e análise) | 2 (Resultado cadastro pendente e confirmação)
  const [etapa, setEtapa] = useState<1 | 2>(1)

  // Configurações do lote
  const [turmaId, setTurmaId] = useState<string>('')
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamentoAluno>('a_vista')
  const [meioPagamento, setMeioPagamento] = useState<MeioPagamentoAluno>('pix')
  const [valorPadrao, setValorPadrao] = useState<string>('1200')
  const [dataVencimento, setDataVencimento] = useState<string>('')
  const [numeroParcelas, setNumeroParcelas] = useState<string>('3')
  const [dataPrimeiraParcela, setDataPrimeiraParcela] = useState<string>('')
  const [dataIngressoLote, setDataIngressoLote] = useState<string>('')

  // Texto colado da planilha
  const [textoColado, setTextoColado] = useState<string>('')

  // Registros analisados
  const [registros, setRegistros] = useState<RegistroParsed[]>([])
  const [analisado, setAnalisado] = useState<boolean>(false)
  const [mostrarDetalhesLista, setMostrarDetalhesLista] = useState<boolean>(true)

  // Estados de execução
  const [cadastrando, setCadastrando] = useState<boolean>(false)
  const [confirmando, setConfirmando] = useState<boolean>(false)
  const [progressoTexto, setProgressoTexto] = useState<string>('')
  const [loteFinalizado, setLoteFinalizado] = useState<boolean>(false)

  // Inicializar dados padrão ao abrir
  useEffect(() => {
    if (aberto) {
      const hoje = new Date().toISOString().slice(0, 10)
      if (!dataVencimento) setDataVencimento(hoje)
      if (!dataPrimeiraParcela) setDataPrimeiraParcela(hoje)
      if (!turmaId) {
        const turmaAtiva = turmas.find((t) => t.ativa !== false) || turmas[0]
        if (turmaAtiva) setTurmaId(turmaAtiva.id)
      }
    }
  }, [aberto, turmas, dataVencimento, dataPrimeiraParcela, turmaId])

  // Reset ao fechar
  const handleFechar = (novoAberto: boolean) => {
    if (!novoAberto) {
      if (cadastrando || confirmando) return
      setEtapa(1)
      setTextoColado('')
      setRegistros([])
      setAnalisado(false)
      setLoteFinalizado(false)
      setProgressoTexto('')
    }
    onOpenChange(novoAberto)
  }

  // Troca de forma de pagamento
  const handleTrocaForma = (novaForma: FormaPagamentoAluno) => {
    setFormaPagamento(novaForma)
    if (novaForma === 'a_vista') {
      if (meioPagamento === 'cartao' || meioPagamento === 'boleto') {
        setMeioPagamento('pix')
      }
      if (!dataVencimento) {
        setDataVencimento(new Date().toISOString().slice(0, 10))
      }
    } else {
      if (meioPagamento === 'debito' || meioPagamento === 'pix' || meioPagamento === 'dinheiro') {
        setMeioPagamento('cartao')
      }
      if (!dataPrimeiraParcela) {
        setDataPrimeiraParcela(new Date().toISOString().slice(0, 10))
      }
    }
  }

  // Turma selecionada
  const turmaSelecionada = useMemo(() => {
    return turmas.find((t) => t.id === turmaId)
  }, [turmas, turmaId])

  // Turmas ativas
  const turmasDisponiveis = useMemo(() => {
    return turmas.filter((t) => t.ativa !== false)
  }, [turmas])

  // Cronograma de parcelas para exibição
  const cronogramaPrevia = useMemo(() => {
    if (formaPagamento !== 'parcelado') return []
    const valTotal = parseFloat(valorPadrao.replace(',', '.'))
    const n = parseInt(numeroParcelas, 10)
    if (isNaN(valTotal) || valTotal <= 0 || isNaN(n) || n < 1 || !dataPrimeiraParcela) {
      return []
    }
    const datas = calcularDatasParcelas(dataPrimeiraParcela, n)
    const valores = calcularValoresParcelas(valTotal, n)
    return datas.map((dt, idx) => ({
      numero: idx + 1,
      total: n,
      data: dt,
      valor: valores[idx],
    }))
  }, [formaPagamento, valorPadrao, numeroParcelas, dataPrimeiraParcela])

  // Parser inteligente do texto colado
  const analisarLista = () => {
    if (!textoColado.trim()) {
      toast({
        title: 'Nenhum dado informado',
        description: 'Cole ao menos uma linha contendo dados dos alunos.',
        variant: 'destructive',
      })
      return
    }

    if (!turmaId) {
      toast({
        title: 'Selecione a turma',
        description: 'Escolha a turma de destino para os alunos.',
        variant: 'destructive',
      })
      return
    }

    const valorBaseNum = parseFloat(valorPadrao.replace(',', '.'))
    if (isNaN(valorBaseNum) || valorBaseNum <= 0) {
      toast({
        title: 'Valor padrão inválido',
        description: 'Informe um valor padrão maior que zero.',
        variant: 'destructive',
      })
      return
    }

    const linhas = textoColado.split(/\r?\n/)
    const resultado: RegistroParsed[] = []

    // Mapas para verificar duplicidade interna do lote
    const cpfsVistosNoLote = new Set<string>()
    const nomesVistosNoLote = new Set<string>()

    // Conjunto de CPFs já cadastrados no banco
    const cpfsBanco = new Set(
      alunosExistentes.map((a) => normalizarCpf(a.cpf)).filter((c) => c.length >= 11),
    )

    // Conjunto de nomes já cadastrados NESTA mesma turma no banco
    const nomesTurmaBanco = new Set(
      alunosExistentes
        .filter((a) => a.turma === turmaId)
        .map((a) => normalizarNome(a.nome))
        .filter(Boolean),
    )

    let linhaIndex = 0

    for (const linhaBruta of linhas) {
      linhaIndex++
      const linha = linhaBruta.trim()
      if (!linha) continue

      // Detectar separador predominante (tab do Excel é \t, ou ; ou ,)
      let partes: string[] = []
      if (linha.includes('\t')) {
        partes = linha.split('\t').map((p) => p.trim())
      } else if (linha.includes(';')) {
        partes = linha.split(';').map((p) => p.trim())
      } else if (linha.includes(',')) {
        // Se tiver vírgula, tomar cuidado com vírgula de centavos caso haja apenas 1 ou 2 tokens
        // Dividir por vírgula somente se houver múltiplos campos
        const splits = linha.split(',').map((p) => p.trim())
        if (splits.length > 2) {
          partes = splits
        } else {
          partes = [linha]
        }
      } else {
        partes = [linha]
      }

      // Remover tokens vazios das bordas
      while (partes.length > 0 && !partes[partes.length - 1]) {
        partes.pop()
      }

      // Se a linha for cabeçalho clássico (ex.: "Nome\tCPF\tE-mail..."), ignorar com aviso amigável
      const linhaMin = linha.toLowerCase()
      if (
        linhaIndex === 1 &&
        linhaMin.includes('nome') &&
        (linhaMin.includes('cpf') || linhaMin.includes('email') || linhaMin.includes('telefone'))
      ) {
        continue
      }

      // Atribuição de campos: padrão esperado da especificação:
      // [nome, cpf, email, telefone, endereco, (opcional: valor)]
      let nome = ''
      let cpf = ''
      let email = ''
      let telefone = ''
      let endereco = ''
      let valorIndiv: number | undefined = undefined

      if (partes.length === 1) {
        // Apenas o nome na linha
        nome = partes[0]
      } else {
        // Tentar mapeamento posicional primeiro
        nome = partes[0] || ''
        const restante = partes.slice(1)

        // Se o restante contiver valor numérico ou campos em ordem
        restante.forEach((tok, idx) => {
          if (!tok) return

          // Checar se é valor monetário
          const valDetect = isValorProvavel(tok)
          if (valDetect && idx >= 3 && !valorIndiv) {
            valorIndiv = valDetect
            return
          }

          if (isEmailProvavel(tok) && !email) {
            email = tok
            return
          }

          if (isCpfProvavel(tok) && !cpf) {
            cpf = tok
            return
          }

          if (isTelefoneProvavel(tok) && !telefone) {
            telefone = tok
            return
          }

          // Atribuição posicional de fallback caso não atenda regex
          if (idx === 0 && !cpf && !tok.includes('@')) {
            cpf = tok
          } else if (idx === 1 && !email && tok.includes('@')) {
            email = tok
          } else if (idx === 2 && !telefone && !endereco) {
            telefone = tok
          } else if (!endereco) {
            endereco = tok
          } else {
            endereco = `${endereco}, ${tok}`
          }
        })
      }

      // Verificação de inconsistências
      const cpfLimpo = normalizarCpf(cpf)
      const nomeNorm = normalizarNome(nome)

      let incompleto = false
      let motivoIncompleto = ''
      let duplicado = false
      let motivoDuplicado = ''

      // 1. Nome é estritamente obrigatório
      if (!nome || nome.length < 2) {
        incompleto = true
        motivoIncompleto = 'Nome do aluno ausente ou inválido.'
      }

      // 2. Duplicidade por CPF (dentro da lista ou no banco de dados)
      if (cpfLimpo && cpfLimpo.length >= 11) {
        if (cpfsVistosNoLote.has(cpfLimpo)) {
          duplicado = true
          motivoDuplicado = `CPF ${cpf} duplicado dentro desta mesma lista.`
        } else if (cpfsBanco.has(cpfLimpo)) {
          duplicado = true
          motivoDuplicado = `CPF ${cpf} já cadastrado no sistema.`
        }
        cpfsVistosNoLote.add(cpfLimpo)
      }

      // 3. Duplicidade por Nome dentro da mesma turma
      if (nomeNorm && !duplicado) {
        if (nomesVistosNoLote.has(nomeNorm)) {
          duplicado = true
          motivoDuplicado = `Nome "${nome}" repetido nesta mesma lista para a turma selecionada.`
        } else if (nomesTurmaBanco.has(nomeNorm)) {
          duplicado = true
          motivoDuplicado = `Aluno "${nome}" já está cadastrado nesta turma (${turmaSelecionada?.nome || 'Turma selecionada'}).`
        }
        nomesVistosNoLote.add(nomeNorm)
      }

      resultado.push({
        linhaOriginal: linhaIndex,
        textoBruto: linha,
        nome,
        cpf: cpf || undefined,
        cpfLimpo: cpfLimpo || undefined,
        email: email || undefined,
        telefone: telefone || undefined,
        endereco: endereco || undefined,
        valorIndividual: valorIndiv,
        incompleto,
        motivoIncompleto: motivoIncompleto || undefined,
        duplicado,
        motivoDuplicado: motivoDuplicado || undefined,
        statusCadastro: 'pendente',
        statusConfirmacao: 'pendente',
      })
    }

    setRegistros(resultado)
    setAnalisado(true)

    const validos = resultado.filter((r) => !r.incompleto && !r.duplicado).length
    const incompletos = resultado.filter((r) => r.incompleto).length
    const duplicados = resultado.filter((r) => r.duplicado).length

    if (resultado.length === 0) {
      toast({
        title: 'Nenhum registro encontrado',
        description: 'Verifique os dados colados e tente novamente.',
        variant: 'destructive',
      })
    } else {
      toast({
        title: 'Análise concluída com sucesso',
        description: `${validos} válidos para cadastro${incompletos > 0 ? `, ${incompletos} incompletos` : ''}${duplicados > 0 ? `, ${duplicados} duplicados` : ''}.`,
      })
    }
  }

  // Métricas do resumo
  const metricasResumo = useMemo(() => {
    const totalLinhas = registros.length
    const validos = registros.filter((r) => !r.incompleto && !r.duplicado)
    const incompletos = registros.filter((r) => r.incompleto)
    const duplicados = registros.filter((r) => r.duplicado)
    const valorBase = parseFloat(valorPadrao.replace(',', '.')) || 0

    const valorTotalLote = validos.reduce((acc, r) => {
      const v = r.valorIndividual && r.valorIndividual > 0 ? r.valorIndividual : valorBase
      return acc + v
    }, 0)

    return {
      totalLinhas,
      validos,
      totalValidos: validos.length,
      incompletos,
      totalIncompletos: incompletos.length,
      duplicados,
      totalDuplicados: duplicados.length,
      valorTotalLote,
    }
  }, [registros, valorPadrao])

  // Etapa 2 — Executar Cadastro como Pendente de todos os válidos
  const handleCadastrarLotePendente = async () => {
    const validos = metricasResumo.validos
    if (validos.length === 0) {
      toast({
        title: 'Sem alunos válidos',
        description: 'Não há registros válidos para cadastrar.',
        variant: 'destructive',
      })
      return
    }

    if (!turmaId) {
      toast({
        title: 'Turma obrigatória',
        description: 'Selecione a turma de destino.',
        variant: 'destructive',
      })
      return
    }

    const valorBase = parseFloat(valorPadrao.replace(',', '.'))
    if (isNaN(valorBase) || valorBase <= 0) {
      toast({
        title: 'Valor inválido',
        description: 'Informe um valor padrão válido.',
        variant: 'destructive',
      })
      return
    }

    if (formaPagamento === 'a_vista' && !dataVencimento) {
      toast({
        title: 'Vencimento obrigatório',
        description: 'Informe a data de vencimento para pagamento à vista.',
        variant: 'destructive',
      })
      return
    }

    if (formaPagamento === 'parcelado') {
      const nParc = parseInt(numeroParcelas, 10)
      if (isNaN(nParc) || nParc < 1) {
        toast({
          title: 'Parcelas inválidas',
          description: 'Selecione a quantidade de parcelas.',
          variant: 'destructive',
        })
        return
      }
      if (!dataPrimeiraParcela) {
        toast({
          title: 'Primeira parcela obrigatória',
          description: 'Informe a data da primeira parcela.',
          variant: 'destructive',
        })
        return
      }
    }

    setCadastrando(true)
    setProgressoTexto(`Cadastrando 0 de ${validos.length} alunos...`)

    let sucesso = 0
    let falhas = 0

    const novosRegistros = [...registros]

    for (let i = 0; i < validos.length; i++) {
      const item = validos[i]
      const idxGlobal = novosRegistros.findIndex((r) => r.linhaOriginal === item.linhaOriginal)

      setProgressoTexto(`Cadastrando aluno ${i + 1} de ${validos.length}: ${item.nome}...`)

      const valorFinal =
        item.valorIndividual && item.valorIndividual > 0 ? item.valorIndividual : valorBase

      const payload: AlunoInput = {
        nome: item.nome.trim(),
        cpf: item.cpf?.trim() || undefined,
        email: item.email?.trim() || undefined,
        telefone: item.telefone?.trim() || undefined,
        endereco: item.endereco?.trim() || undefined,
        turma: turmaId,
        forma_pagamento: formaPagamento,
        meio_pagamento: meioPagamento,
        valor: valorFinal,
        numero_parcelas: formaPagamento === 'parcelado' ? parseInt(numeroParcelas, 10) : 1,
        data_vencimento: formaPagamento === 'a_vista' ? dataVencimento : undefined,
        data_primeira_parcela: formaPagamento === 'parcelado' ? dataPrimeiraParcela : undefined,
        data_ingresso: dataIngressoLote ? `${dataIngressoLote} 12:00:00.000Z` : undefined,
      }

      try {
        const criado = await alunosService.criar(payload)
        sucesso++
        if (idxGlobal >= 0) {
          novosRegistros[idxGlobal] = {
            ...novosRegistros[idxGlobal],
            cadastradoId: criado.id,
            alunoCompleto: criado,
            statusCadastro: 'criado',
          }
        }
      } catch (err: unknown) {
        falhas++
        const error = err as { message?: string }
        if (idxGlobal >= 0) {
          novosRegistros[idxGlobal] = {
            ...novosRegistros[idxGlobal],
            statusCadastro: 'erro',
            erroMensagem: error?.message || 'Falha ao cadastrar no banco.',
          }
        }
      }
    }

    setRegistros(novosRegistros)
    setCadastrando(false)
    setProgressoTexto('')
    setEtapa(2)

    toast({
      title: `${sucesso} alunos cadastrados como pendente!`,
      description:
        falhas > 0
          ? `${falhas} registros falharam ao cadastrar.`
          : 'Agora revise e clique em "Confirmar Matrículas" para emitir as contas.',
    })

    await onConcluido()
  }

  // Confirmar Matrículas em lote (chama confirmarMatricula de cada um)
  const handleConfirmarTodasMatriculas = async () => {
    const criados = registros.filter(
      (r) =>
        r.statusCadastro === 'criado' && r.cadastradoId && r.statusConfirmacao !== 'confirmado',
    )

    if (criados.length === 0) {
      toast({
        title: 'Nenhum aluno apto para confirmação',
        description: 'Não há alunos cadastrados pendentes nesta sessão.',
        variant: 'destructive',
      })
      return
    }

    setConfirmando(true)
    let sucesso = 0
    let falhas = 0
    let totalContasGeradas = 0

    const novosRegistros = [...registros]

    for (let i = 0; i < criados.length; i++) {
      const item = criados[i]
      const idxGlobal = novosRegistros.findIndex((r) => r.linhaOriginal === item.linhaOriginal)

      setProgressoTexto(`Confirmando matrícula ${i + 1} de ${criados.length}: ${item.nome}...`)

      try {
        if (!item.cadastradoId) throw new Error('ID do aluno não encontrado.')
        const res = await alunosService.confirmarMatricula(item.cadastradoId)
        sucesso++
        totalContasGeradas += res.contasReceberCriadas

        if (idxGlobal >= 0) {
          novosRegistros[idxGlobal] = {
            ...novosRegistros[idxGlobal],
            statusConfirmacao: 'confirmado',
            alunoCompleto: res.aluno,
          }
        }
      } catch (err: unknown) {
        falhas++
        const error = err as { message?: string }
        if (idxGlobal >= 0) {
          novosRegistros[idxGlobal] = {
            ...novosRegistros[idxGlobal],
            statusConfirmacao: 'erro',
            erroMensagem: error?.message || 'Erro ao efetivar matrícula.',
          }
        }
      }
    }

    setRegistros(novosRegistros)
    setConfirmando(false)
    setProgressoTexto('')
    setLoteFinalizado(true)

    toast({
      title: 'Matrículas confirmadas com sucesso!',
      description: `${sucesso} matrículas efetivadas. ${totalContasGeradas} contas a receber geradas no sistema${formaPagamento === 'a_vista' ? ' com entrada no caixa.' : '.'}`,
    })

    await onConcluido()
  }

  // Preencher exemplo de planilha
  const handleInserirExemplo = () => {
    const exemplo = `Lucas Fernandes da Silva\t345.678.901-22\tlucas.silva@exemplo.com\t(61) 98123-1122\tAsa Norte, SQN 210, Bloco C, Brasília - DF
Mariana Costa de Oliveira\t456.789.012-33\tmariana.costa@exemplo.com\t(61) 99234-2233\tÁguas Claras, Rua 25 Sul, Lote 4
Gabriel Santos Ribeiro\t567.890.123-44\tgabriel.santos@exemplo.com\t(61) 98345-3344\tTaguatinga Sul, QSB 10
Beatriz Lima Albuquerque\t\tbeatriz.lima@exemplo.com\t(61) 98456-4455\tGuará II, QE 15`
    setTextoColado(exemplo)
    setAnalisado(false)
    setRegistros([])
  }

  return (
    <Dialog open={aberto} onOpenChange={handleFechar}>
      <DialogContent className="max-w-4xl bg-white border-[#E5E9F0] max-h-[92vh] overflow-y-auto">
        <DialogHeader className="border-b pb-3 border-[#E5E9F0]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-[#0F4C81] to-[#00A3A1] text-white flex items-center justify-center shadow-xs">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
                  Matrícula em Lote pela Secretária Infolegis
                  <Badge className="bg-[#00A3A1]/10 text-[#00A3A1] border-0 text-[10px] font-semibold">
                    Etapa {etapa} de 2
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Importe listas do Excel ou texto e cadastre alunos com checagem automática de
                  duplicidade e geração das contas a receber.
                </DialogDescription>
              </div>
            </div>

            {/* Stepper simples */}
            <div className="hidden sm:flex items-center gap-2 text-xs">
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium ${
                  etapa === 1 ? 'bg-[#0F4C81] text-white' : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                <span>1</span>
                <span>Importar & Analisar</span>
              </div>
              <ArrowRight className="h-3 w-3 text-slate-400" />
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium ${
                  etapa === 2 ? 'bg-[#0F4C81] text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <span>2</span>
                <span>Confirmar Matrículas</span>
              </div>
            </div>
          </div>
        </DialogHeader>

        {/* ========================================================= */}
        {/* ETAPA 1: CONFIGURAÇÃO, COLAGEM E ANÁLISE                  */}
        {/* ========================================================= */}
        {etapa === 1 && (
          <div className="space-y-4 py-3 text-xs">
            {/* Bloco 1: Configurações Gerais da Matrícula */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-[#0F4C81]" />
                  1. Parâmetros da Matrícula do Lote
                </span>
                <span className="text-[11px] text-slate-500">
                  Aplicado para todos os alunos da lista
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {/* Turma Destino */}
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="turma-lote" className="text-xs font-semibold text-slate-700">
                    Turma de Destino *
                  </Label>
                  <Select
                    value={turmaId}
                    onValueChange={(val) => {
                      setTurmaId(val)
                      setAnalisado(false)
                    }}
                  >
                    <SelectTrigger id="turma-lote" className="bg-white border-[#E5E9F0]">
                      <SelectValue placeholder="Selecione a turma..." />
                    </SelectTrigger>
                    <SelectContent className="bg-white max-h-56">
                      {turmasDisponiveis.map((t) => (
                        <SelectItem key={t.id} value={t.id} className="text-xs">
                          {t.nome} &bull; {t.tipo === 'treinamento' ? 'Treinamento' : 'Curso'}:{' '}
                          {t.curso}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Data de Ingresso no Curso */}
                <div className="space-y-1.5">
                  <Label
                    htmlFor="data-ingresso-lote"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Data de Ingresso no Curso
                  </Label>
                  <Input
                    id="data-ingresso-lote"
                    type="date"
                    value={dataIngressoLote}
                    onChange={(e) => setDataIngressoLote(e.target.value)}
                    className="bg-white border-[#E5E9F0]"
                  />
                </div>

                {/* Forma de Pagamento */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    Forma de Pagamento *
                  </Label>
                  <Select
                    value={formaPagamento}
                    onValueChange={(val) => handleTrocaForma(val as FormaPagamentoAluno)}
                  >
                    <SelectTrigger className="bg-white border-[#E5E9F0]">
                      <SelectValue placeholder="Forma..." />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="a_vista" className="text-xs font-medium">
                        À Vista
                      </SelectItem>
                      <SelectItem value="parcelado" className="text-xs font-medium">
                        Parcelado
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Valor Padrão */}
                <div className="space-y-1.5">
                  <Label htmlFor="valor-lote" className="text-xs font-semibold text-slate-700">
                    Valor por Aluno (R$) *
                  </Label>
                  <Input
                    id="valor-lote"
                    type="number"
                    step="0.01"
                    placeholder="1200,00"
                    value={valorPadrao}
                    onChange={(e) => setValorPadrao(e.target.value)}
                    className="bg-white border-[#E5E9F0] font-semibold"
                  />
                </div>
              </div>

              {/* Condicionais de Meio e Vencimento */}
              {formaPagamento === 'a_vista' ? (
                <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="meio-lote-vista"
                      className="text-xs font-semibold text-emerald-950"
                    >
                      Meio de Pagamento À Vista *
                    </Label>
                    <Select
                      value={meioPagamento}
                      onValueChange={(val: MeioPagamentoAluno) => setMeioPagamento(val)}
                    >
                      <SelectTrigger id="meio-lote-vista" className="bg-white border-emerald-200">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="pix" className="text-xs">
                          PIX
                        </SelectItem>
                        <SelectItem value="debito" className="text-xs">
                          Cartão de Débito
                        </SelectItem>
                        <SelectItem value="dinheiro" className="text-xs">
                          Dinheiro
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="venc-lote-vista"
                      className="text-xs font-semibold text-emerald-950"
                    >
                      Data de Vencimento / Recebimento *
                    </Label>
                    <Input
                      id="venc-lote-vista"
                      type="date"
                      value={dataVencimento}
                      onChange={(e) => setDataVencimento(e.target.value)}
                      className="bg-white border-emerald-200"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="meio-lote-parc"
                        className="text-xs font-semibold text-blue-950"
                      >
                        Meio de Pagamento Parcelado *
                      </Label>
                      <Select
                        value={meioPagamento}
                        onValueChange={(val: MeioPagamentoAluno) => setMeioPagamento(val)}
                      >
                        <SelectTrigger id="meio-lote-parc" className="bg-white border-blue-200">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-white">
                          <SelectItem value="cartao" className="text-xs">
                            Cartão de Crédito
                          </SelectItem>
                          <SelectItem value="boleto" className="text-xs">
                            Boleto Bancário
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="parc-lote" className="text-xs font-semibold text-blue-950">
                        Número de Parcelas *
                      </Label>
                      <Select value={numeroParcelas} onValueChange={setNumeroParcelas}>
                        <SelectTrigger id="parc-lote" className="bg-white border-blue-200">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-white max-h-56">
                          {OPCOES_PARCELAS.map((num) => (
                            <SelectItem key={num} value={String(num)} className="text-xs">
                              {num}x parcelas
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="dt-primeira-lote"
                        className="text-xs font-semibold text-blue-950"
                      >
                        Data da 1ª Parcela *
                      </Label>
                      <Input
                        id="dt-primeira-lote"
                        type="date"
                        value={dataPrimeiraParcela}
                        onChange={(e) => setDataPrimeiraParcela(e.target.value)}
                        className="bg-white border-blue-200"
                      />
                    </div>
                  </div>

                  {cronogramaPrevia.length > 0 && (
                    <div className="pt-2 border-t border-blue-200/60">
                      <span className="text-[11px] font-semibold text-blue-900 flex items-center gap-1 mb-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        Prévia do cronograma mensal por aluno ({cronogramaPrevia.length}x):
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {cronogramaPrevia.map((p) => (
                          <div
                            key={p.numero}
                            className="bg-white px-2.5 py-1 rounded border border-blue-200 text-[11px]"
                          >
                            <span className="text-slate-500">{p.numero}ª: </span>
                            <strong className="text-[#0F4C81]">{formatarMoeda(p.valor)}</strong>
                            <span className="text-slate-400 text-[10px] ml-1">
                              ({formatarData(p.data)})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bloco 2: Textarea para Colar a Lista */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="textarea-lote"
                  className="text-xs font-semibold text-slate-800 flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#00A3A1]" />
                  2. Cole a Lista de Alunos (um aluno por linha)
                </Label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleInserirExemplo}
                    className="text-[11px] text-[#0F4C81] hover:underline font-medium"
                  >
                    + Preencher com exemplo
                  </button>
                  <span className="text-slate-300">|</span>
                  <span className="text-[11px] text-slate-500">
                    Formato:{' '}
                    <strong>
                      Nome [TAB / ; / ,] CPF [TAB] E-mail [TAB] Telefone [TAB] Endereço
                    </strong>
                  </span>
                </div>
              </div>

              <Textarea
                id="textarea-lote"
                rows={7}
                placeholder={`Cole aqui as linhas copiadas do Excel, Google Sheets ou bloco de notas.
Exemplo:
Lucas Fernandes da Silva\t345.678.901-22\tlucas.silva@exemplo.com\t(61) 98123-1122\tAsa Norte, Brasília - DF
Mariana Costa de Oliveira\t456.789.012-33\tmariana.costa@exemplo.com\t(61) 99234-2233\tÁguas Claras - DF
Gabriel Santos Ribeiro (apenas nome também é aceito!)`}
                value={textoColado}
                onChange={(e) => {
                  setTextoColado(e.target.value)
                  setAnalisado(false)
                }}
                className="font-mono text-xs bg-slate-50 border-[#E5E9F0] resize-y"
              />

              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                <div className="flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 text-slate-400" />
                  <span>
                    Apenas o <strong>Nome</strong> é obrigatório. CPF, e-mail, telefone e endereço
                    são opcionais.
                  </span>
                </div>
                <Button
                  type="button"
                  onClick={analisarLista}
                  className="bg-[#00A3A1] hover:bg-[#008f8d] text-white text-xs font-semibold h-8 px-3 shadow-xs"
                >
                  <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                  Analisar Lista com IA
                </Button>
              </div>
            </div>

            {/* Bloco 3: Resumo da Análise e Tabela de Conferência */}
            {analisado && (
              <div className="space-y-3 pt-2 border-t border-[#E5E9F0] animate-fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                      3. Resumo da Análise Prévia
                    </span>
                    <Badge variant="outline" className="text-[10px] text-slate-600">
                      {metricasResumo.totalLinhas} linhas processadas
                    </Badge>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMostrarDetalhesLista(!mostrarDetalhesLista)}
                    className="text-[11px] text-[#0F4C81] font-medium flex items-center gap-1 hover:underline"
                  >
                    {mostrarDetalhesLista ? (
                      <>
                        Ocultar detalhes <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        Ver todos os registros <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>

                {/* Cards de Métricas do Resumo */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                    <div className="flex items-center justify-between text-emerald-800 text-[11px] font-semibold">
                      <span>Válidos a Cadastrar</span>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div className="text-xl font-bold text-emerald-700 mt-1">
                      {metricasResumo.totalValidos}
                    </div>
                    <div className="text-[10px] text-emerald-600">
                      Total: {formatarMoeda(metricasResumo.valorTotalLote)}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
                    <div className="flex items-center justify-between text-amber-300 text-[11px] font-semibold">
                      <span>Incompletos</span>
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                    </div>
                    <div className="text-xl font-bold text-amber-300 mt-1">
                      {metricasResumo.totalIncompletos}
                    </div>
                    <div className="text-[10px] text-amber-400/90">Sem nome válido</div>
                  </div>

                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200">
                    <div className="flex items-center justify-between text-rose-800 text-[11px] font-semibold">
                      <span>Duplicados</span>
                      <XCircle className="h-4 w-4 text-rose-600" />
                    </div>
                    <div className="text-xl font-bold text-rose-700 mt-1">
                      {metricasResumo.totalDuplicados}
                    </div>
                    <div className="text-[10px] text-rose-600">CPF ou nome repetido</div>
                  </div>

                  <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
                    <div className="flex items-center justify-between text-blue-900 text-[11px] font-semibold">
                      <span>Turma Destino</span>
                      <Users className="h-4 w-4 text-[#0F4C81]" />
                    </div>
                    <div className="text-xs font-bold text-blue-950 mt-1 truncate">
                      {turmaSelecionada?.nome || 'Não selecionada'}
                    </div>
                    <div className="text-[10px] text-blue-700 truncate">
                      {turmaSelecionada?.curso || ''}
                    </div>
                  </div>
                </div>

                {/* Avisos de Duplicados e Incompletos se houver */}
                {(metricasResumo.totalDuplicados > 0 || metricasResumo.totalIncompletos > 0) && (
                  <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-1.5 text-[11px]">
                    <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                      Registros que serão ignorados automaticamente pelo sistema:
                    </div>
                    <ul className="list-disc pl-5 text-slate-300 space-y-0.5">
                      {metricasResumo.duplicados.map((d) => (
                        <li key={d.linhaOriginal}>
                          Linha {d.linhaOriginal} (
                          <strong className="text-amber-200">{d.nome || 'Sem nome'}</strong>):{' '}
                          {d.motivoDuplicado}
                        </li>
                      ))}
                      {metricasResumo.incompletos.map((inc) => (
                        <li key={inc.linhaOriginal}>
                          Linha {inc.linhaOriginal}: {inc.motivoIncompleto}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Tabela de Registros Analisados */}
                {mostrarDetalhesLista && (
                  <div className="border border-[#E5E9F0] rounded-lg overflow-hidden max-h-52 overflow-y-auto bg-white">
                    <table className="w-full text-[11px]">
                      <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold sticky top-0">
                        <tr>
                          <th className="py-2 px-3 text-left w-12">Linha</th>
                          <th className="py-2 px-3 text-left">Nome</th>
                          <th className="py-2 px-3 text-left">CPF</th>
                          <th className="py-2 px-3 text-left">Contato</th>
                          <th className="py-2 px-3 text-right">Valor</th>
                          <th className="py-2 px-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {registros.map((r) => {
                          const valorLinha =
                            r.valorIndividual && r.valorIndividual > 0
                              ? r.valorIndividual
                              : parseFloat(valorPadrao.replace(',', '.')) || 0

                          return (
                            <tr
                              key={r.linhaOriginal}
                              className={`hover:bg-slate-50/70 ${
                                r.incompleto ? 'bg-amber-50/30' : r.duplicado ? 'bg-rose-50/30' : ''
                              }`}
                            >
                              <td className="py-1.5 px-3 text-slate-400 font-mono text-[10px]">
                                #{r.linhaOriginal}
                              </td>
                              <td className="py-1.5 px-3 font-medium text-slate-800">
                                {r.nome || <span className="text-rose-500 italic">Vazio</span>}
                              </td>
                              <td className="py-1.5 px-3 text-slate-600 font-mono">
                                {r.cpf || <span className="text-slate-400 italic">-</span>}
                              </td>
                              <td className="py-1.5 px-3 text-slate-500">
                                {r.telefone || r.email || '-'}
                              </td>
                              <td className="py-1.5 px-3 text-right font-medium text-slate-700">
                                {formatarMoeda(valorLinha)}
                              </td>
                              <td className="py-1.5 px-3 text-center whitespace-nowrap">
                                {r.incompleto ? (
                                  <Badge className="bg-amber-100 text-amber-800 border-0 text-[10px]">
                                    Incompleto
                                  </Badge>
                                ) : r.duplicado ? (
                                  <Badge className="bg-rose-100 text-rose-800 border-0 text-[10px]">
                                    Duplicado
                                  </Badge>
                                ) : (
                                  <Badge className="bg-emerald-100 text-emerald-800 border-0 text-[10px]">
                                    Apto
                                  </Badge>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* ETAPA 2: RESULTADO DO CADASTRO E CONFIRMAÇÃO DE MATRÍCULAS */}
        {/* ========================================================= */}
        {etapa === 2 && (
          <div className="space-y-4 py-3 text-xs">
            {/* Resumo do Status do Lote */}
            <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                <h3 className="font-bold text-slate-100 text-sm">
                  Alunos Cadastrados com Sucesso (Status: Pendente)
                </h3>
              </div>
              <p className="text-xs text-slate-300">
                Os alunos válidos foram vinculados à turma <strong>{turmaSelecionada?.nome}</strong>{' '}
                como pendentes. Para que as contas a receber sejam geradas e os recebimentos entrem
                no fluxo financeiro, clique em <strong>"Confirmar Matrículas"</strong> abaixo.
              </p>
            </div>

            {/* Informações da regra de negócio */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] space-y-1.5 text-slate-700">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Info className="h-4 w-4 text-[#0F4C81]" />
                Regra de Emissão Financeira deste Lote:
              </div>
              {formaPagamento === 'a_vista' ? (
                <div className="space-y-1 text-emerald-900">
                  <p>
                    &bull; <strong>À Vista ({labelMeioPagamento(meioPagamento)}):</strong> Será
                    gerada <strong>1 conta a receber quitada</strong> por aluno com vencimento em{' '}
                    {formatarData(dataVencimento)}, registrando simultaneamente a entrada no caixa
                    com a descrição individual: aluno, turma, curso e meio.
                  </p>
                </div>
              ) : (
                <div className="space-y-1 text-blue-900">
                  <p>
                    &bull;{' '}
                    <strong>
                      Parcelado ({numeroParcelas}x via {labelMeioPagamento(meioPagamento)}):
                    </strong>{' '}
                    Serão geradas <strong>{numeroParcelas} contas a receber pendentes</strong> por
                    aluno com vencimentos mensais a partir de {formatarData(dataPrimeiraParcela)}. O
                    caixa receberá entrada conforme cada parcela for quitada individualmente.
                  </p>
                </div>
              )}
            </div>

            {/* Tabela de Alunos e Situação de Confirmação */}
            <div className="border border-[#E5E9F0] rounded-lg overflow-hidden max-h-60 overflow-y-auto bg-white">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold sticky top-0">
                  <tr>
                    <th className="py-2 px-3 text-left">Aluno</th>
                    <th className="py-2 px-3 text-left">Documento</th>
                    <th className="py-2 px-3 text-right">Valor</th>
                    <th className="py-2 px-3 text-center">Cadastro</th>
                    <th className="py-2 px-3 text-center">Matrícula Financeira</th>
                    <th className="py-2 px-3 text-center">Documentos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {registros
                    .filter((r) => r.statusCadastro === 'criado' || r.statusCadastro === 'erro')
                    .map((r) => {
                      const alunoObj =
                        r.alunoCompleto || alunosExistentes.find((a) => a.id === r.cadastradoId)

                      return (
                        <tr key={r.linhaOriginal} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-800">{r.nome}</div>
                            {r.email && <div className="text-[10px] text-slate-400">{r.email}</div>}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600">
                            {r.cpf || <span className="text-slate-400 italic">Sem CPF</span>}
                          </td>
                          <td className="py-2 px-3 text-right font-medium text-slate-700">
                            {formatarMoeda(
                              r.valorIndividual && r.valorIndividual > 0
                                ? r.valorIndividual
                                : parseFloat(valorPadrao.replace(',', '.')) || 0,
                            )}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {r.statusCadastro === 'criado' ? (
                              <Badge className="bg-slate-100 text-slate-700 border-0 text-[10px]">
                                Salvo
                              </Badge>
                            ) : (
                              <Badge className="bg-rose-100 text-rose-700 border-0 text-[10px]">
                                Falhou
                              </Badge>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {r.statusConfirmacao === 'confirmado' ? (
                              <Badge className="bg-emerald-100 text-emerald-800 border-0 text-[10px] gap-1">
                                <Check className="h-3 w-3" />
                                Matriculado
                              </Badge>
                            ) : r.statusConfirmacao === 'erro' ? (
                              <Badge className="bg-rose-100 text-rose-800 border-0 text-[10px]">
                                Erro
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-100 text-amber-800 border-0 text-[10px]">
                                Pendente
                              </Badge>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {alunoObj && onAbrirDocumentosAluno ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  // Assegurar vínculo da turma para exibição
                                  const alunoComTurma = {
                                    ...alunoObj,
                                    expand: {
                                      turma: turmaSelecionada,
                                    },
                                  }
                                  onAbrirDocumentosAluno(alunoComTurma)
                                }}
                                className="h-6 px-2 text-[10px] text-[#0F4C81] border-[#0F4C81]/30 hover:bg-[#0F4C81]/5 font-semibold"
                                title="Ver Ficha Cadastral, Contrato e Termo em PDF"
                              >
                                Ver PDFs
                              </Button>
                            ) : (
                              <span className="text-slate-300 text-[10px]">-</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>

            {/* Mensagem de progresso em tempo real se estiver executando */}
            {(cadastrando || confirmando) && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs">
                <Loader2 className="h-4 w-4 animate-spin text-[#0F4C81]" />
                <span className="font-medium">{progressoTexto}</span>
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* FOOTER DO MODAL                                           */}
        {/* ========================================================= */}
        <DialogFooter className="border-t pt-3 border-[#E5E9F0] gap-2">
          {etapa === 1 ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleFechar(false)}
                disabled={cadastrando}
                className="text-xs border-[#E5E9F0]"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleCadastrarLotePendente}
                disabled={!analisado || metricasResumo.totalValidos === 0 || cadastrando}
                className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-semibold shadow-xs"
              >
                {cadastrando ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Cadastrando Alunos...
                  </>
                ) : (
                  <>
                    <Users className="h-3.5 w-3.5 mr-1.5" />
                    Cadastrar {metricasResumo.totalValidos > 0
                      ? metricasResumo.totalValidos
                      : ''}{' '}
                    Alunos (Pendente)
                  </>
                )}
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleFechar(false)}
                disabled={confirmando}
                className="text-xs border-[#E5E9F0]"
              >
                {loteFinalizado ? 'Concluir & Fechar' : 'Fechar sem confirmar tudo'}
              </Button>

              {!loteFinalizado && (
                <Button
                  type="button"
                  onClick={handleConfirmarTodasMatriculas}
                  disabled={confirmando}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs"
                >
                  {confirmando ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      Efetivando Matrículas...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                      Confirmar Matrículas de Uma Vez (Gerar Contas)
                    </>
                  )}
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
