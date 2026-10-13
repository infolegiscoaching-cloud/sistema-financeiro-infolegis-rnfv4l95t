import React, { useState, useEffect, useMemo } from 'react'
import {
  Edit3,
  X,
  Check,
  ArrowLeft,
  AlertTriangle,
  Loader2,
  Calendar,
  DollarSign,
  User,
  FileText,
  Landmark,
  Layers,
} from 'lucide-react'
import { forcarDesbloqueioPointerEvents } from '@/lib/pointerEventsUnlock'
import { formatarMoeda, formatarData, CURSOS_OPCOES } from '@/types/financeiro'
import type { Cliente, ContaBancaria, Fornecedor } from '@/types/financeiro'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'

export interface DadosEdicaoLote {
  alterarValor: boolean
  valor: string
  alterarVencimento: boolean
  dataVencimento: string
  alterarPessoa: boolean // cliente para receber, fornecedor para pagar
  pessoaId: string
  alterarDescricao: boolean
  descricao: string
  alterarConta: boolean
  contaId: string
  alterarSetorOrigem?: boolean
  setor?: string
  origem?: string
  curso?: string
}

export interface ModalEdicaoLoteProps {
  open: boolean
  onClose: () => void
  onConfirmar: (dados: {
    valor?: number
    dataVencimento?: string
    pessoaId?: string | null // null se for remover vínculo
    descricao?: string
    contaId?: string | null
    setor?: string
    origem?: string
    curso?: string
  }) => Promise<void>
  quantidadeContas: number
  tipo: 'receber' | 'pagar'
  clientes?: Cliente[]
  fornecedores?: Fornecedor[]
  contasBancarias: ContaBancaria[]
  carregando?: boolean
}

export const ModalEdicaoLote: React.FC<ModalEdicaoLoteProps> = ({
  open,
  onClose,
  onConfirmar,
  quantidadeContas,
  tipo,
  clientes = [],
  fornecedores = [],
  contasBancarias = [],
  carregando = false,
}) => {
  // Estado dos campos e checkboxes de ativação
  const [alterarValor, setAlterarValor] = useState(false)
  const [valor, setValor] = useState('')

  const [alterarVencimento, setAlterarVencimento] = useState(false)
  const [dataVencimento, setDataVencimento] = useState('')

  const [alterarPessoa, setAlterarPessoa] = useState(false)
  const [pessoaId, setPessoaId] = useState<string>('nenhum')

  const [alterarDescricao, setAlterarDescricao] = useState(false)
  const [descricao, setDescricao] = useState('')

  const [alterarConta, setAlterarConta] = useState(false)
  const [contaId, setContaId] = useState<string>('nenhuma')

  const { setoresLista, obterSubdivisoesDoSetor, obterCorSetor, obterNomeSetor } =
    useConfiguracoes()

  const [alterarSetorOrigem, setAlterarSetorOrigem] = useState(false)
  const [setorSelecionado, setSetorSelecionado] = useState<string>('')
  const [origemSelecionada, setOrigemSelecionada] = useState<string>('')
  const [cursoSelecionado, setCursoSelecionado] = useState<string>('')

  // Subdivisões do setor selecionado
  const subdivisoesDoSetor = useMemo(() => {
    if (!setorSelecionado) return []
    return obterSubdivisoesDoSetor(setorSelecionado)
  }, [setorSelecionado, obterSubdivisoesDoSetor])

  const ehCursos = setorSelecionado === 'cursos_treinamentos'
  const possuiSubdivisoes = subdivisoesDoSetor.length > 0

  // Etapa: 'formulario' ou 'resumo'
  const [etapa, setEtapa] = useState<'formulario' | 'resumo'>('formulario')
  const [erroValidacao, setErroValidacao] = useState<string | null>(null)

  // Ajusta a origem/curso quando o setor muda
  const handleSetorChange = (novoSetor: string) => {
    setSetorSelecionado(novoSetor)
    if (novoSetor === 'cursos_treinamentos') {
      const primeiroCurso = CURSOS_OPCOES[0] || 'Curso de Inglês'
      setCursoSelecionado(primeiroCurso)
      setOrigemSelecionada(primeiroCurso)
    } else {
      setCursoSelecionado('')
      const subs = obterSubdivisoesDoSetor(novoSetor)
      if (subs.length > 0) {
        setOrigemSelecionada(subs[0])
      } else {
        setOrigemSelecionada('')
      }
    }
  }

  // Reset ao abrir
  useEffect(() => {
    if (open) {
      setAlterarValor(false)
      setValor('')
      setAlterarVencimento(false)
      setDataVencimento('')
      setAlterarPessoa(false)
      setPessoaId('nenhum')
      setAlterarDescricao(false)
      setDescricao('')
      setAlterarConta(false)
      setContaId('nenhuma')
      setAlterarSetorOrigem(false)
      setSetorSelecionado('')
      setOrigemSelecionada('')
      setCursoSelecionado('')
      setEtapa('formulario')
      setErroValidacao(null)
    } else {
      if (typeof document !== 'undefined') {
        document.body.style.pointerEvents = ''
      }
      forcarDesbloqueioPointerEvents()
    }
  }, [open])

  // ESC fecha o modal
  useEffect(() => {
    if (!open || carregando) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        handleClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [open, carregando])

  const handleClose = () => {
    if (carregando) return
    onClose()
    if (typeof document !== 'undefined') {
      document.body.style.pointerEvents = ''
    }
    forcarDesbloqueioPointerEvents()
  }

  // Lista de alterações ativas para o resumo
  const resumoAlteracoes = useMemo(() => {
    const itens: { rotulo: string; valorFormatado: string }[] = []

    if (alterarValor) {
      const vNum = parseFloat(valor.replace(',', '.'))
      if (!isNaN(vNum) && vNum > 0) {
        itens.push({
          rotulo: 'Novo valor',
          valorFormatado: formatarMoeda(vNum),
        })
      }
    }

    if (alterarVencimento && dataVencimento) {
      itens.push({
        rotulo: 'Novo vencimento',
        valorFormatado: formatarData(dataVencimento),
      })
    }

    if (alterarPessoa) {
      const rotuloPessoa = tipo === 'receber' ? 'Novo cliente' : 'Novo fornecedor'
      if (pessoaId === 'nenhum' || !pessoaId) {
        itens.push({
          rotulo: rotuloPessoa,
          valorFormatado: 'Nenhum (remover vínculo)',
        })
      } else {
        if (tipo === 'receber') {
          const cli = clientes.find((c) => c.id === pessoaId)
          itens.push({
            rotulo: rotuloPessoa,
            valorFormatado: cli ? cli.nome : 'Cliente selecionado',
          })
        } else {
          const forn = fornecedores.find((f) => f.id === pessoaId)
          itens.push({
            rotulo: rotuloPessoa,
            valorFormatado: forn ? forn.nome : 'Fornecedor selecionado',
          })
        }
      }
    }

    if (alterarDescricao && descricao.trim()) {
      itens.push({
        rotulo: 'Nova descrição',
        valorFormatado: `"${descricao.trim()}"`,
      })
    }

    if (alterarConta) {
      if (contaId === 'nenhuma' || !contaId) {
        itens.push({
          rotulo: 'Conta bancária',
          valorFormatado: 'Nenhuma (remover conta vinculada)',
        })
      } else {
        const cta = contasBancarias.find((c) => c.id === contaId)
        itens.push({
          rotulo: 'Conta bancária',
          valorFormatado: cta ? `${cta.nome} (${cta.instituicao})` : 'Conta selecionada',
        })
      }
    }

    if (alterarSetorOrigem && setorSelecionado) {
      const nomeDoSetor = obterNomeSetor(setorSelecionado) || setorSelecionado
      let detalheOrigem = ''
      if (ehCursos) {
        detalheOrigem = cursoSelecionado || CURSOS_OPCOES[0] || ''
      } else if (possuiSubdivisoes) {
        detalheOrigem = origemSelecionada || subdivisoesDoSetor[0] || ''
      } else {
        detalheOrigem = nomeDoSetor
      }

      const textoFinal =
        detalheOrigem && detalheOrigem !== nomeDoSetor
          ? `${nomeDoSetor} (${detalheOrigem})`
          : nomeDoSetor

      itens.push({
        rotulo: 'Setor / Origem',
        valorFormatado: textoFinal,
      })
    }

    return itens
  }, [
    alterarValor,
    valor,
    alterarVencimento,
    dataVencimento,
    alterarPessoa,
    pessoaId,
    alterarDescricao,
    descricao,
    alterarConta,
    contaId,
    alterarSetorOrigem,
    setorSelecionado,
    origemSelecionada,
    cursoSelecionado,
    ehCursos,
    possuiSubdivisoes,
    subdivisoesDoSetor,
    obterNomeSetor,
    tipo,
    clientes,
    fornecedores,
    contasBancarias,
  ])

  const totalAlteracoesSelecionadas = resumoAlteracoes.length

  const handleAvancarParaResumo = (e: React.FormEvent) => {
    e.preventDefault()
    setErroValidacao(null)

    // Validar se pelo menos um campo foi preenchido/marcado
    if (totalAlteracoesSelecionadas === 0) {
      setErroValidacao('Selecione e preencha pelo menos um campo para alterar em lote.')
      return
    }

    // Se marcou valor, validar se é maior que zero
    if (alterarValor) {
      const vNum = parseFloat(valor.replace(',', '.'))
      if (isNaN(vNum) || vNum <= 0) {
        setErroValidacao('Informe um valor numérico válido e maior que zero.')
        return
      }
    }

    // Se marcou vencimento, validar se data foi preenchida
    if (alterarVencimento && !dataVencimento) {
      setErroValidacao('Informe uma data de vencimento válida.')
      return
    }

    // Se marcou descrição, validar se não está em branco
    if (alterarDescricao && !descricao.trim()) {
      setErroValidacao('A descrição informada não pode ser vazia.')
      return
    }

    // Se marcou setor/origem, validar se escolheu o setor
    if (alterarSetorOrigem && !setorSelecionado) {
      setErroValidacao('Selecione o novo setor para aplicar.')
      return
    }

    setEtapa('resumo')
  }

  const handleConfirmarFinal = async () => {
    const payload: {
      valor?: number
      dataVencimento?: string
      pessoaId?: string | null
      descricao?: string
      contaId?: string | null
      setor?: string
      origem?: string
      curso?: string
    } = {}

    if (alterarValor) {
      const vNum = parseFloat(valor.replace(',', '.'))
      if (!isNaN(vNum) && vNum > 0) {
        payload.valor = vNum
      }
    }

    if (alterarVencimento && dataVencimento) {
      payload.dataVencimento = dataVencimento
    }

    if (alterarPessoa) {
      payload.pessoaId = pessoaId === 'nenhum' ? null : pessoaId
    }

    if (alterarDescricao && descricao.trim()) {
      payload.descricao = descricao.trim()
    }

    if (alterarConta) {
      payload.contaId = contaId === 'nenhuma' ? null : contaId
    }

    if (alterarSetorOrigem && setorSelecionado) {
      let origemFinal = origemSelecionada
      let cursoFinal: string | undefined = undefined

      if (ehCursos) {
        cursoFinal = cursoSelecionado || CURSOS_OPCOES[0]
        origemFinal = cursoFinal
      } else if (!possuiSubdivisoes) {
        origemFinal = obterNomeSetor(setorSelecionado) || setorSelecionado
      }

      payload.setor = setorSelecionado
      payload.origem = origemFinal
      payload.curso = cursoFinal
    }

    await onConfirmar(payload)
  }

  if (!open) return null

  const rotuloPessoa = tipo === 'receber' ? 'Cliente' : 'Fornecedor'
  const pluralContas = quantidadeContas === 1 ? 'conta' : 'contas'
  const tipoTexto = tipo === 'receber' ? 'a receber' : 'a pagar'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edicao-lote-titulo"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        handleClose()
      }}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[#222736] bg-[#151821] text-slate-100 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => {
          e.stopPropagation()
        }}
      >
        {/* Cabeçalho */}
        <div className="bg-[#11131B] border-b border-[#222736] text-slate-100 p-4 sm:p-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-[#D4AF37]/10 border border-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37] shrink-0">
              <Edit3 className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="edicao-lote-titulo"
                className="text-base font-bold text-slate-100 leading-tight"
              >
                Alteração em Lote de Contas
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {quantidadeContas} {pluralContas} {tipoTexto} selecionadas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={carregando}
            aria-label="Fechar modal"
            className="text-slate-400 hover:text-slate-100 rounded-lg p-1 hover:bg-[#222736] transition-colors disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corpo: Etapa 1 - Formulário */}
        {etapa === 'formulario' && (
          <form onSubmit={handleAvancarParaResumo} className="p-5 sm:p-6 space-y-4">
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/20 p-3 text-xs text-sky-300 leading-relaxed">
              💡 <strong className="text-sky-200">Dica:</strong> Marque ou preencha{' '}
              <strong>apenas os campos</strong> que você deseja modificar. Campos deixados
              desmarcados ou em branco não serão alterados nas contas selecionadas.
            </div>

            {erroValidacao && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-300 flex items-center gap-2 animate-in fade-in">
                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                <span>{erroValidacao}</span>
              </div>
            )}

            <div className="space-y-3.5 text-xs">
              {/* CAMPO 1: VALOR */}
              <div
                className={`p-3 rounded-xl border transition-colors ${
                  alterarValor ? 'bg-sky-500/10 border-sky-500/30' : 'bg-[#0B0C11] border-[#222736]'
                }`}
              >
                <label className="flex items-center gap-2 cursor-pointer select-none font-semibold text-slate-200">
                  <input
                    type="checkbox"
                    checked={alterarValor}
                    onChange={(e) => setAlterarValor(e.target.checked)}
                    className="h-4 w-4 rounded border-[#222736] text-[#D4AF37] focus:ring-[#D4AF37]"
                  />
                  <DollarSign className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Alterar Valor (R$)</span>
                </label>
                {alterarValor && (
                  <div className="mt-2.5 pl-6 space-y-1 animate-in fade-in">
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Ex.: 350,00"
                      value={valor}
                      onChange={(e) => setValor(e.target.value)}
                      className="w-full rounded-md border border-[#222736] bg-[#151821] px-3 py-1.5 text-xs text-slate-100 focus:border-[#D4AF37] focus:outline-none focus:ring-1 focus:ring-[#D4AF37]"
                      autoFocus
                    />
                    <p className="text-[11px] text-slate-400">
                      Nas contas com recebimento parcial, este valor será aplicado ao saldo
                      restante; nas integrais, ao valor total da conta.
                    </p>
                  </div>
                )}
              </div>

              {/* CAMPO 2: VENCIMENTO */}
              <div
                className={`p-3 rounded-xl border transition-colors ${
                  alterarVencimento
                    ? 'bg-sky-500/10 border-sky-500/30'
                    : 'bg-[#0B0C11] border-[#222736]'
                }`}
              >
                <label className="flex items-center gap-2 cursor-pointer select-none font-semibold text-slate-200">
                  <input
                    type="checkbox"
                    checked={alterarVencimento}
                    onChange={(e) => setAlterarVencimento(e.target.checked)}
                    className="h-4 w-4 rounded border-[#222736] text-[#D4AF37] focus:ring-[#D4AF37]"
                  />
                  <Calendar className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Alterar Data de Vencimento</span>
                </label>
                {alterarVencimento && (
                  <div className="mt-2.5 pl-6 space-y-1 animate-in fade-in">
                    <input
                      type="date"
                      value={dataVencimento}
                      onChange={(e) => setDataVencimento(e.target.value)}
                      className="w-full rounded-md border border-[#222736] bg-[#151821] px-3 py-1.5 text-xs text-slate-100 focus:border-[#D4AF37] focus:outline-none focus:ring-1 focus:ring-[#D4AF37]"
                    />
                    <p className="text-[11px] text-slate-400">
                      Atualizará a data de vencimento de todas as {quantidadeContas} contas
                      selecionadas.
                    </p>
                  </div>
                )}
              </div>

              {/* CAMPO 3: CLIENTE / FORNECEDOR */}
              <div
                className={`p-3 rounded-xl border transition-colors ${
                  alterarPessoa
                    ? 'bg-sky-500/10 border-sky-500/30'
                    : 'bg-[#0B0C11] border-[#222736]'
                }`}
              >
                <label className="flex items-center gap-2 cursor-pointer select-none font-semibold text-slate-200">
                  <input
                    type="checkbox"
                    checked={alterarPessoa}
                    onChange={(e) => setAlterarPessoa(e.target.checked)}
                    className="h-4 w-4 rounded border-[#222736] text-[#D4AF37] focus:ring-[#D4AF37]"
                  />
                  <User className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Alterar {rotuloPessoa}</span>
                </label>
                {alterarPessoa && (
                  <div className="mt-2.5 pl-6 space-y-1 animate-in fade-in">
                    <select
                      value={pessoaId}
                      onChange={(e) => setPessoaId(e.target.value)}
                      className="w-full rounded-md border border-[#222736] bg-[#151821] px-3 py-1.5 text-xs text-slate-100 focus:border-[#D4AF37] focus:outline-none focus:ring-1 focus:ring-[#D4AF37]"
                    >
                      <option value="nenhum">Nenhum (Sem vínculo)</option>
                      {tipo === 'receber'
                        ? clientes.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nome} {c.tipo === 'pj' ? '(PJ)' : '(PF)'}
                            </option>
                          ))
                        : fornecedores.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.nome} {f.tipo === 'pj' ? '(PJ)' : '(PF)'}
                            </option>
                          ))}
                    </select>
                    <p className="text-[11px] text-slate-400">
                      Vinculará o mesmo {rotuloPessoa.toLowerCase()} a todas as contas selecionadas.
                    </p>
                  </div>
                )}
              </div>

              {/* CAMPO 4: DESCRIÇÃO */}
              <div
                className={`p-3 rounded-xl border transition-colors ${
                  alterarDescricao
                    ? 'bg-sky-500/10 border-sky-500/30'
                    : 'bg-[#0B0C11] border-[#222736]'
                }`}
              >
                <label className="flex items-center gap-2 cursor-pointer select-none font-semibold text-slate-200">
                  <input
                    type="checkbox"
                    checked={alterarDescricao}
                    onChange={(e) => setAlterarDescricao(e.target.checked)}
                    className="h-4 w-4 rounded border-[#222736] text-[#D4AF37] focus:ring-[#D4AF37]"
                  />
                  <FileText className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Alterar Descrição</span>
                </label>
                {alterarDescricao && (
                  <div className="mt-2.5 pl-6 space-y-1 animate-in fade-in">
                    <input
                      type="text"
                      placeholder="Ex.: Mensalidade Curso - Lote Março"
                      value={descricao}
                      onChange={(e) => setDescricao(e.target.value)}
                      className="w-full rounded-md border border-[#222736] bg-[#151821] px-3 py-1.5 text-xs text-slate-100 focus:border-[#D4AF37] focus:outline-none focus:ring-1 focus:ring-[#D4AF37]"
                    />
                    <p className="text-[11px] text-slate-400">
                      Substituirá a descrição de todas as {quantidadeContas} contas selecionadas.
                    </p>
                  </div>
                )}
              </div>

              {/* CAMPO 5: CONTA BANCÁRIA */}
              <div
                className={`p-3 rounded-xl border transition-colors ${
                  alterarConta ? 'bg-sky-500/10 border-sky-500/30' : 'bg-[#0B0C11] border-[#222736]'
                }`}
              >
                <label className="flex items-center gap-2 cursor-pointer select-none font-semibold text-slate-200">
                  <input
                    type="checkbox"
                    checked={alterarConta}
                    onChange={(e) => setAlterarConta(e.target.checked)}
                    className="h-4 w-4 rounded border-[#222736] text-[#D4AF37] focus:ring-[#D4AF37]"
                  />
                  <Landmark className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Alterar Conta Bancária</span>
                </label>
                {alterarConta && (
                  <div className="mt-2.5 pl-6 space-y-1 animate-in fade-in">
                    <select
                      value={contaId}
                      onChange={(e) => setContaId(e.target.value)}
                      className="w-full rounded-md border border-[#222736] bg-[#151821] px-3 py-1.5 text-xs text-slate-100 focus:border-[#D4AF37] focus:outline-none focus:ring-1 focus:ring-[#D4AF37]"
                    >
                      <option value="nenhuma">Nenhuma (Sem conta vinculada)</option>
                      {contasBancarias.map((cb) => (
                        <option key={cb.id} value={cb.id}>
                          {cb.nome} ({cb.instituicao})
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-400">
                      Define a conta bancária/caixa padrão para os lançamentos selecionados.
                    </p>
                  </div>
                )}
              </div>

              {/* CAMPO 6: SETOR / ORIGEM */}
              <div
                className={`p-3 rounded-xl border transition-colors ${
                  alterarSetorOrigem
                    ? 'bg-sky-500/10 border-sky-500/30'
                    : 'bg-[#0B0C11] border-[#222736]'
                }`}
              >
                <label className="flex items-center gap-2 cursor-pointer select-none font-semibold text-slate-200">
                  <input
                    type="checkbox"
                    checked={alterarSetorOrigem}
                    onChange={(e) => setAlterarSetorOrigem(e.target.checked)}
                    className="h-4 w-4 rounded border-[#222736] text-[#D4AF37] focus:ring-[#D4AF37]"
                  />
                  <Layers className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Alterar Setor/Origem</span>
                </label>
                {alterarSetorOrigem && (
                  <div className="mt-2.5 pl-6 space-y-3 animate-in fade-in">
                    {/* Seleção do Setor */}
                    <div className="space-y-1">
                      <label
                        htmlFor="select-novo-setor-edicao-lote"
                        className="text-xs font-semibold text-slate-300 block"
                      >
                        Novo setor <span className="text-rose-400">*</span>
                      </label>
                      <select
                        id="select-novo-setor-edicao-lote"
                        aria-label="Novo setor"
                        value={setorSelecionado}
                        onChange={(e) => handleSetorChange(e.target.value)}
                        className="w-full rounded-md border border-[#222736] bg-[#151821] px-3 py-1.5 text-xs text-slate-100 focus:border-[#D4AF37] focus:outline-none focus:ring-1 focus:ring-[#D4AF37]"
                      >
                        <option value="">Selecione o novo setor...</option>
                        {setoresLista.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.nome}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Origem / Subdivisão Condicional */}
                    {setorSelecionado && (
                      <div className="space-y-1 animate-in fade-in">
                        {ehCursos ? (
                          <>
                            <label
                              htmlFor="select-curso-origem-edicao-lote"
                              className="text-xs font-semibold text-slate-300 block"
                            >
                              Curso específico (Origem) <span className="text-rose-400">*</span>
                            </label>
                            <select
                              id="select-curso-origem-edicao-lote"
                              aria-label="Curso específico (Origem)"
                              value={cursoSelecionado}
                              onChange={(e) => {
                                setCursoSelecionado(e.target.value)
                                setOrigemSelecionada(e.target.value)
                              }}
                              className="w-full rounded-md border border-[#222736] bg-[#151821] px-3 py-1.5 text-xs text-slate-100 focus:border-[#D4AF37] focus:outline-none focus:ring-1 focus:ring-[#D4AF37]"
                            >
                              {CURSOS_OPCOES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </>
                        ) : possuiSubdivisoes ? (
                          <>
                            <label
                              htmlFor="select-subdivisao-origem-edicao-lote"
                              className="text-xs font-semibold text-slate-300 block"
                            >
                              Origem / Subdivisão
                            </label>
                            <select
                              id="select-subdivisao-origem-edicao-lote"
                              aria-label="Origem / Subdivisão"
                              value={origemSelecionada}
                              onChange={(e) => setOrigemSelecionada(e.target.value)}
                              className="w-full rounded-md border border-[#222736] bg-[#151821] px-3 py-1.5 text-xs text-slate-100 focus:border-[#D4AF37] focus:outline-none focus:ring-1 focus:ring-[#D4AF37]"
                            >
                              {subdivisoesDoSetor.map((sub) => (
                                <option key={sub} value={sub}>
                                  {sub}
                                </option>
                              ))}
                            </select>
                          </>
                        ) : (
                          <div className="rounded-md border border-[#222736] bg-[#0B0C11] p-2.5 text-xs text-slate-400 italic">
                            Este setor não possui subdivisões cadastradas.
                          </div>
                        )}
                      </div>
                    )}

                    {/* Prévia da etiqueta de setor/origem */}
                    {setorSelecionado &&
                      (() => {
                        const corInfo = obterCorSetor(setorSelecionado)
                        return (
                          <div className="pt-2 border-t border-[#222736] flex items-center justify-between text-xs text-slate-400">
                            <span>Prévia da etiqueta:</span>
                            <div className="flex items-center gap-1.5">
                              {corInfo && (
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${corInfo.corBg}`}
                                  style={{ color: corInfo.cor }}
                                >
                                  {obterNomeSetor(setorSelecionado)}
                                </span>
                              )}
                              {(cursoSelecionado || origemSelecionada) && (
                                <span className="inline-flex items-center text-[10px] text-slate-300 font-medium bg-[#0B0C11] border border-[#222736] px-1.5 py-0.5 rounded">
                                  {ehCursos
                                    ? `🎓 ${cursoSelecionado}`
                                    : origemSelecionada || obterNomeSetor(setorSelecionado)}
                                </span>
                              )}
                            </div>
                          </div>
                        )
                      })()}

                    <p className="text-[11px] text-slate-400">
                      O novo setor e origem selecionados serão aplicados a todas as{' '}
                      {quantidadeContas} contas selecionadas.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Rodapé Form */}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-[#222736]">
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#222736] bg-[#0B0C11] px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-[#151821] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:ring-offset-2"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Cancelar
              </button>
              <button
                type="submit"
                disabled={totalAlteracoesSelecionadas === 0}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#c49f2f] px-4 py-2 text-xs font-bold text-slate-950 shadow-xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Revisar resumo ({totalAlteracoesSelecionadas})
              </button>
            </div>
          </form>
        )}

        {/* Corpo: Etapa 2 - Resumo de Confirmação */}
        {etapa === 'resumo' && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <Check className="h-5 w-5" />
              </div>
              <div className="space-y-1 text-left">
                <h3 className="text-base font-bold text-slate-100 leading-snug">
                  Confirmar alteração de {quantidadeContas} {pluralContas}?
                </h3>
                <p className="text-xs text-slate-400">
                  Revise abaixo as modificações que serão aplicadas simultaneamente:
                </p>
              </div>
            </div>

            {/* Lista com resumo visual */}
            <div className="rounded-xl border border-[#222736] bg-[#0B0C11] p-4 space-y-2.5 text-xs">
              <div className="font-semibold text-slate-300 pb-1.5 border-b border-[#222736]">
                {quantidadeContas} {pluralContas} {tipoTexto} serão alteradas com os seguintes novos
                valores:
              </div>
              <ul className="space-y-2">
                {resumoAlteracoes.map((item, idx) => (
                  <li key={idx} className="flex items-center justify-between text-slate-300">
                    <span className="font-medium text-slate-400">• {item.rotulo}:</span>
                    <strong className="text-slate-100 font-semibold">{item.valorFormatado}</strong>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-3 text-xs text-amber-300 leading-relaxed flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Esta alteração substituirá os dados atuais das contas selecionadas. Deseja
                continuar?
              </span>
            </div>

            {/* Rodapé Resumo */}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-[#222736]">
              <button
                type="button"
                disabled={carregando}
                onClick={() => setEtapa('formulario')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#222736] bg-[#0B0C11] px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-[#151821] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:ring-offset-2 disabled:opacity-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar e editar campos
              </button>
              <button
                type="button"
                disabled={carregando}
                onClick={handleConfirmarFinal}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:opacity-50"
              >
                {carregando ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Aplicando alterações...
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Confirmar alteração
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default ModalEdicaoLote
