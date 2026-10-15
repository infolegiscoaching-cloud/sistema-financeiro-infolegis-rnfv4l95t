import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Search,
  Building,
  User,
  Phone,
  Mail,
  MapPin,
  Loader2,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Info,
  ChevronDown,
  ChevronUp,
  FileText,
  Briefcase,
  Share2,
  RefreshCw,
  History,
} from 'lucide-react'
import { AtualizarCnpjsModal } from '@/components/AtualizarCnpjsModal'
import { ModalHistoricoCliente } from '@/components/ModalHistoricoCliente'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ClientResponseError } from 'pocketbase'
import { extractFieldErrors } from '@/lib/pocketbase/errors'
import { useToast } from '@/hooks/use-toast'
import { clientesService } from '@/services/clientes'
import {
  formatarMoeda,
  type Cliente,
  type TipoCliente,
  type ClienteSocio,
} from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'
import { consultarCnpjPublico, formatarCnpj, limparCnpj, validarCnpj } from '@/services/cnpj'
import { parseValorBrasileiro, validarCpf } from '@/services/importacaoParser'
import {
  mesclarDadosConsultaCnpj,
  prepararPayloadCliente,
  type CampoClienteRastreavel,
  type EstadoFormularioCliente,
} from '@/services/clientesEdicao'

export default function Clientes() {
  const { toast } = useToast()

  const [clientes, setClientes] = useState<Cliente[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<string>('todos')

  // Modais
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<Cliente | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<Cliente | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Formulário - Dados Básicos
  const [nome, setNome] = useState('')
  const [nomeSocio, setNomeSocio] = useState('')
  const [tipo, setTipo] = useState<TipoCliente>('pj')
  const [cpf, setCpf] = useState('')
  const [cnpj, setCnpj] = useState('')
  const [telefone, setTelefone] = useState('')
  const [email, setEmail] = useState('')
  // Endereço da Empresa PJ
  const [endereco, setEndereco] = useState('')
  const [observacao, setObservacao] = useState('')

  // Endereço Próprio do Sócio / Pessoa Física (completamente separado da empresa)
  const [enderecoSocio, setEnderecoSocio] = useState('')
  const [cidadeSocio, setCidadeSocio] = useState('')
  const [estadoSocio, setEstadoSocio] = useState('')
  const [cepSocio, setCepSocio] = useState('')

  // Formulário - Dados Avançados da Receita Federal / Empresa
  const [nomeFantasia, setNomeFantasia] = useState('')
  const [cidade, setCidade] = useState('')
  const [estado, setEstado] = useState('')
  const [cep, setCep] = useState('')
  const [situacaoCadastral, setSituacaoCadastral] = useState('')
  const [dataSituacaoCadastral, setDataSituacaoCadastral] = useState('')
  const [cnaePrincipalCodigo, setCnaePrincipalCodigo] = useState('')
  const [cnaePrincipalDescricao, setCnaePrincipalDescricao] = useState('')
  const [naturezaJuridica, setNaturezaJuridica] = useState('')
  const [porte, setPorte] = useState('')
  const [quadroSocios, setQuadroSocios] = useState<ClienteSocio[]>([])
  const [dataAbertura, setDataAbertura] = useState('')
  const [capitalSocial, setCapitalSocial] = useState<number | undefined>(undefined)
  const [capitalSocialInput, setCapitalSocialInput] = useState('')

  // Helper para formatar número em moeda BRL amigável (R$ 0.000,00)
  const formatarValorBrl = (num?: number): string => {
    if (num === undefined || isNaN(num) || num < 0) return ''
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(num)
  }

  // Máscara monetária BRL enquanto o usuário digita
  const handleCapitalSocialChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    marcarCampoTocado('capital_social')
    const digitos = e.target.value.replace(/\D/g, '')
    if (!digitos) {
      setCapitalSocialInput('')
      setCapitalSocial(undefined)
      return
    }
    const centavos = parseInt(digitos, 10) / 100
    const formatado = new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(centavos)
    setCapitalSocialInput(formatado)
    const parsed = parseValorBrasileiro(formatado)
    setCapitalSocial(parsed.valor !== null ? parsed.valor : centavos)
  }

  // Estado da Busca Automática de CNPJ
  const [buscandoCnpj, setBuscandoCnpj] = useState(false)
  const [cnpjBuscadoComSucesso, setCnpjBuscadoComSucesso] = useState(false)
  const [fonteUtilizada, setFonteUtilizada] = useState<string | null>(null)
  const [enderecoSemNumero, setEnderecoSemNumero] = useState(false)
  const [avisoSituacao, setAvisoSituacao] = useState<{
    tipo: 'alerta' | 'sucesso' | 'erro'
    texto: string
  } | null>(null)
  const [mostrarSecaoReceita, setMostrarSecaoReceita] = useState(true)

  // Rastreamento de campos ativamente tocados/limpos pelo usuário na edição
  // Para diferenciar "campo vazio que não carregou" de "campo que o usuário limpou de propósito"
  const [camposTocados, setCamposTocados] = useState<Set<string>>(new Set())

  const marcarCampoTocado = useCallback((campo: CampoClienteRastreavel) => {
    setCamposTocados((prev) => {
      if (prev.has(campo)) return prev
      const next = new Set(prev)
      next.add(campo)
      return next
    })
  }, [])

  // Modal para visualizar histórico geral e sócios/detalhes
  const [clienteHistorico, setClienteHistorico] = useState<Cliente | null>(null)
  const [clienteDetalhes, setClienteDetalhes] = useState<Cliente | null>(null)
  const [modalAtualizarLoteAberto, setModalAtualizarLoteAberto] = useState(false)

  // Estado para inclusão/edição manual de sócios no bloco QSA
  const [modalSocioAberto, setModalSocioAberto] = useState(false)
  const [indiceSocioEmEdicao, setIndiceSocioEmEdicao] = useState<number | null>(null)
  const [socioFormNome, setSocioFormNome] = useState('')
  const [socioFormQualificacao, setSocioFormQualificacao] = useState('')
  const [socioFormFaixaEtaria, setSocioFormFaixaEtaria] = useState('')

  // Proteção contra descarte acidental de dados não salvos
  const [confirmarDescarteClienteAberto, setConfirmarDescarteClienteAberto] = useState(false)
  const [confirmarDescarteSocioAberto, setConfirmarDescarteSocioAberto] = useState(false)

  // Determina se o formulário do cliente possui alterações não salvas
  const isClienteDirty = useMemo(() => {
    if (!modalAberto) return false
    if (!itemEmEdicao) {
      return Boolean(
        nome.trim() ||
        nomeSocio.trim() ||
        cpf.trim() ||
        cnpj.trim() ||
        telefone.trim() ||
        email.trim() ||
        endereco.trim() ||
        observacao.trim() ||
        nomeFantasia.trim() ||
        cidade.trim() ||
        estado.trim() ||
        cep.trim() ||
        quadroSocios.length > 0,
      )
    }
    return camposTocados.size > 0
  }, [
    modalAberto,
    itemEmEdicao,
    camposTocados,
    nome,
    nomeSocio,
    cpf,
    cnpj,
    telefone,
    email,
    endereco,
    observacao,
    nomeFantasia,
    cidade,
    estado,
    cep,
    quadroSocios,
  ])

  const isSocioDirty = Boolean(
    socioFormNome.trim() || socioFormQualificacao.trim() || socioFormFaixaEtaria.trim(),
  )

  const tentarFecharModalCliente = () => {
    if (isClienteDirty) {
      setConfirmarDescarteClienteAberto(true)
    } else {
      setModalAberto(false)
    }
  }

  const tentarFecharModalSocio = () => {
    if (isSocioDirty) {
      setConfirmarDescarteSocioAberto(true)
    } else {
      setModalSocioAberto(false)
    }
  }

  const abrirModalNovoSocio = () => {
    setIndiceSocioEmEdicao(null)
    setSocioFormNome('')
    setSocioFormQualificacao('')
    setSocioFormFaixaEtaria('')
    setModalSocioAberto(true)
  }

  const abrirModalEditarSocio = (index: number) => {
    const socio = quadroSocios[index]
    if (!socio) return
    setIndiceSocioEmEdicao(index)
    setSocioFormNome(socio.nome || '')
    setSocioFormQualificacao(socio.qualificacao || '')
    setSocioFormFaixaEtaria(socio.faixa_etaria || '')
    setModalSocioAberto(true)
  }

  const salvarSocioManual = (e: React.FormEvent) => {
    e.preventDefault()
    const nomeLimpo = socioFormNome.trim()
    if (!nomeLimpo) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome do sócio ou administrador.',
        variant: 'destructive',
      })
      return
    }

    marcarCampoTocado('quadro_socios')
    const novoSocioObj: ClienteSocio = {
      nome: nomeLimpo,
      qualificacao: socioFormQualificacao.trim() || undefined,
      faixa_etaria: socioFormFaixaEtaria.trim() || undefined,
    }

    if (indiceSocioEmEdicao !== null && indiceSocioEmEdicao >= 0) {
      // Editar existente preservando outros campos caso existissem (ex. pais)
      const copia = [...quadroSocios]
      copia[indiceSocioEmEdicao] = {
        ...copia[indiceSocioEmEdicao],
        ...novoSocioObj,
      }
      setQuadroSocios(copia)
      toast({
        title: 'Sócio atualizado',
        description: `Dados de "${nomeLimpo}" atualizados no quadro de sócios.`,
      })
    } else {
      // Adicionar novo
      setQuadroSocios((prev) => [...prev, novoSocioObj])
      toast({
        title: 'Sócio adicionado',
        description: `"${nomeLimpo}" incluído no quadro de sócios.`,
      })
    }

    setModalSocioAberto(false)
  }

  const carregarClientes = useCallback(async () => {
    try {
      const records = await clientesService.listar()
      setClientes(records)
    } catch (err) {
      console.error('Erro ao listar clientes:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar os clientes e empresas.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarClientes()
  }, [carregarClientes])

  useRealtime<Cliente>('clientes', () => {
    carregarClientes()
  })

  // Formatador de CPF enquanto digita (exclusivo para Pessoa Física)
  const handleCpfChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    marcarCampoTocado('cpf')
    const raw = e.target.value.replace(/\D/g, '')
    const digits = raw.slice(0, 11)
    let formatted = digits
    if (digits.length > 9) {
      formatted = digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{1,2})$/, '$1.$2.$3-$4')
    } else if (digits.length > 6) {
      formatted = digits.replace(/^(\d{3})(\d{3})(\d{1,3})$/, '$1.$2.$3')
    } else if (digits.length > 3) {
      formatted = digits.replace(/^(\d{3})(\d{1,3})$/, '$1.$2')
    }
    setCpf(formatted)
  }

  // Formatador de CNPJ enquanto digita (exclusivo para Pessoa Jurídica / Empresa)
  const handleCnpjChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    marcarCampoTocado('cnpj')
    const raw = e.target.value.replace(/\D/g, '')
    setCnpjBuscadoComSucesso(false)
    setAvisoSituacao(null)
    setCnpj(formatarCnpj(raw))
  }

  // Formatador de telefone brasileiro
  const handleTelefoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    marcarCampoTocado('telefone')
    const raw = e.target.value.replace(/\D/g, '').slice(0, 11)
    let formatted = raw
    if (raw.length > 10) {
      formatted = raw.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3')
    } else if (raw.length > 6) {
      formatted = raw.replace(/^(\d{2})(\d{4})(\d{0,4})$/, '($1) $2-$3')
    } else if (raw.length > 2) {
      formatted = raw.replace(/^(\d{2})(\d{0,5})$/, '($1) $2')
    }
    setTelefone(formatted)
  }

  // Formatador de CEP da Empresa
  const handleCepChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    marcarCampoTocado('cep')
    const raw = e.target.value.replace(/\D/g, '').slice(0, 8)
    if (raw.length > 5) {
      setCep(raw.replace(/^(\d{5})(\d{1,3})$/, '$1-$2'))
    } else {
      setCep(raw)
    }
  }

  // Formatador de CEP do Sócio
  const handleCepSocioChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    marcarCampoTocado('cep_socio')
    const raw = e.target.value.replace(/\D/g, '').slice(0, 8)
    if (raw.length > 5) {
      setCepSocio(raw.replace(/^(\d{5})(\d{1,3})$/, '$1-$2'))
    } else {
      setCepSocio(raw)
    }
  }

  /**
   * Busca de dados da empresa na Receita Federal via CNPJ.
   *
   * REGRAS DE OURO:
   * 1. No modo edição: a busca só dispara via ação explícita (botão).
   *    Ao preencher, SÓ preenche campos que estão vazios no formulário.
   *    NUNCA sobrescreve razão social, sócios, CNAE, situação ou dados já preenchidos/gravados.
   * 2. No modo novo cadastro: preenche todos os campos vazios da empresa normalmente.
   */
  const executarBuscaCnpj = async (cnpjParaConsultar?: string) => {
    const doc = cnpjParaConsultar || cnpj
    const digitos = limparCnpj(doc)

    if (!digitos) {
      toast({
        title: 'Informe o CNPJ',
        description: 'Digite o número do CNPJ para buscar os dados cadastrais da empresa.',
        variant: 'destructive',
      })
      return
    }

    if (digitos.length !== 14) {
      setAvisoSituacao({
        tipo: 'erro',
        texto: 'CNPJ deve conter 14 dígitos numéricos.',
      })
      toast({
        title: 'CNPJ incompleto',
        description: 'CNPJ inválido. Verifique o número digitado ou preencha os dados manualmente.',
        variant: 'destructive',
      })
      return
    }

    // Validação matemática local (módulo 11) antes da chamada de rede
    if (!validarCnpj(digitos)) {
      setAvisoSituacao({
        tipo: 'erro',
        texto:
          'CNPJ com dígitos verificadores inválidos. Verifique a digitação ou prossiga manualmente.',
      })
      toast({
        title: 'CNPJ inválido',
        description: 'CNPJ inválido. Verifique o número digitado ou preencha os dados manualmente.',
        variant: 'destructive',
      })
      return
    }

    setBuscandoCnpj(true)
    setAvisoSituacao(null)

    try {
      const resultado = await consultarCnpjPublico(digitos)

      if (resultado.sucesso && resultado.dados) {
        const d = resultado.dados
        const isEdicao = !!itemEmEdicao

        // Estado atual do formulário antes da mesclagem
        const formAtual: EstadoFormularioCliente = {
          nome,
          nomeSocio,
          tipo,
          cpf,
          cnpj,
          telefone,
          email,
          endereco,
          observacao,
          nomeFantasia,
          cidade,
          estado,
          cep,
          enderecoSocio,
          cidadeSocio,
          estadoSocio,
          cepSocio,
          situacaoCadastral,
          dataSituacaoCadastral,
          cnaePrincipalCodigo,
          cnaePrincipalDescricao,
          naturezaJuridica,
          porte,
          quadroSocios,
          dataAbertura,
          capitalSocial,
        }

        // Aplicar atualização dos dados da empresa PJ a partir da consulta oficial
        // Mantendo CPF, CNPJ e todo o bloco PF/sócio rigorosamente preservados!
        const formMesclado = mesclarDadosConsultaCnpj(formAtual, d, { isEdicao })

        setNome(formMesclado.nome)
        setNomeSocio(formMesclado.nomeSocio)
        setNomeFantasia(formMesclado.nomeFantasia)
        setTelefone(formMesclado.telefone)
        setEmail(formMesclado.email)
        setEndereco(formMesclado.endereco)
        setCidade(formMesclado.cidade)
        setEstado(formMesclado.estado)
        setCep(formMesclado.cep)
        // Endereço do sócio permanece intocado pela busca de CNPJ
        setSituacaoCadastral(formMesclado.situacaoCadastral)
        setDataSituacaoCadastral(formMesclado.dataSituacaoCadastral)
        setCnaePrincipalCodigo(formMesclado.cnaePrincipalCodigo)
        setCnaePrincipalDescricao(formMesclado.cnaePrincipalDescricao)
        setNaturezaJuridica(formMesclado.naturezaJuridica)
        setPorte(formMesclado.porte)
        setQuadroSocios(formMesclado.quadroSocios)
        setDataAbertura(formMesclado.dataAbertura)
        setCapitalSocial(formMesclado.capitalSocial)
        setCapitalSocialInput(
          formMesclado.capitalSocial !== undefined && !isNaN(formMesclado.capitalSocial)
            ? formatarValorBrl(formMesclado.capitalSocial)
            : '',
        )

        // Marcar campos da empresa como tocados para que o salvamento grave os novos valores oficiais
        if (isEdicao) {
          marcarCampoTocado('nome')
          marcarCampoTocado('nome_fantasia')
          marcarCampoTocado('endereco')
          marcarCampoTocado('cidade')
          marcarCampoTocado('estado')
          marcarCampoTocado('cep')
          marcarCampoTocado('situacao_cadastral')
          marcarCampoTocado('data_situacao_cadastral')
          marcarCampoTocado('cnae_principal_codigo')
          marcarCampoTocado('cnae_principal_descricao')
          marcarCampoTocado('natureza_juridica')
          marcarCampoTocado('porte')
          marcarCampoTocado('quadro_socios')
          marcarCampoTocado('data_abertura')
          marcarCampoTocado('capital_social')
          if (d.telefone) marcarCampoTocado('telefone')
          if (d.email) marcarCampoTocado('email')
        }

        setCnpjBuscadoComSucesso(true)
        setFonteUtilizada(
          d.fonteUtilizada === 'brasilapi+receitaws'
            ? 'BrasilAPI + ReceitaWS (Consolidado)'
            : d.fonteUtilizada === 'brasilapi'
              ? 'BrasilAPI (Federal)'
              : 'ReceitaWS (Receita Federal)',
        )
        setEnderecoSemNumero(!!d.semNumero)
        setMostrarSecaoReceita(true)

        // Alerta de situação cadastral
        if (!d.situacaoAtiva) {
          const sitUpper = d.situacaoCadastral.toUpperCase()
          setAvisoSituacao({
            tipo: 'alerta',
            texto: `Atenção: Situação cadastral na Receita é ${sitUpper}. O cadastro pode ser concluído normalmente, mas verifique a regularidade da empresa.`,
          })
          toast({
            title: `Atenção: Situação ${sitUpper}`,
            description: `Empresa com situação cadastral diferente de Ativa na Receita Federal (${sitUpper}). Dados atualizados para revisão.`,
          })
        } else {
          setAvisoSituacao({
            tipo: 'sucesso',
            texto: isEdicao
              ? `Dados da empresa atualizados com sucesso via Receita Federal. O bloco de PF/sócio e os documentos foram rigorosamente preservados.`
              : `Empresa ATIVA na Receita Federal. ${d.quadroSocios.length > 0 ? `${d.quadroSocios.length} sócio(s) localizado(s).` : ''}`,
          })
          toast({
            title: isEdicao
              ? 'Dados da empresa atualizados!'
              : 'Dados preenchidos automaticamente!',
            description: isEdicao
              ? 'Razão social, fantasia, endereço, CNAE e QSA foram atualizados. Nome do sócio, CPF e dados residenciais foram mantidos.'
              : 'Razão social, endereço, CNAE e sócios obtidos com sucesso. Revise antes de salvar.',
          })
        }
      } else {
        setCnpjBuscadoComSucesso(false)
        const msg =
          resultado.erro ||
          'CNPJ não encontrado na consulta pública. Você pode preencher os dados manualmente.'
        setAvisoSituacao({
          tipo: 'erro',
          texto: msg,
        })
        toast({
          title: resultado.invalido ? 'CNPJ inválido' : 'CNPJ não localizado',
          description: msg,
          variant: 'destructive',
        })
      }
    } catch (err) {
      console.error('Erro na consulta CNPJ:', err)
      setAvisoSituacao({
        tipo: 'erro',
        texto: 'CNPJ não encontrado na consulta pública. Você pode preencher os dados manualmente.',
      })
      toast({
        title: 'Consulta pública indisponível',
        description:
          'CNPJ não encontrado na consulta pública. Você pode preencher os dados manualmente.',
        variant: 'destructive',
      })
    } finally {
      setBuscandoCnpj(false)
    }
  }

  // Ao sair do campo CNPJ (blur):
  // REQUISITO DO USUÁRIO: "A busca automática de CNPJ ao editar não pode redisparar ao sair do campo nem sobrescrever dados já gravados ou editados".
  // Portanto, no modo edição (itemEmEdicao !== null), o blur NÃO dispara nada!
  // Apenas no modo criação (itemEmEdicao === null) dispara ao preencher CNPJ novo.
  const handleCnpjBlur = () => {
    if (itemEmEdicao) {
      // No modo edição, NUNCA dispara busca ao sair de campo
      return
    }
    const digitos = limparCnpj(cnpj)
    if (digitos.length === 14 && !cnpjBuscadoComSucesso && !buscandoCnpj) {
      executarBuscaCnpj(cnpj)
    }
  }

  // Abrir modal para novo cadastro
  const handleNovo = () => {
    setItemEmEdicao(null)
    setCamposTocados(new Set())
    setNome('')
    setNomeSocio('')
    setTipo('pj')
    setCpf('')
    setCnpj('')
    setTelefone('')
    setEmail('')
    setEndereco('')
    setObservacao('')

    setEnderecoSocio('')
    setCidadeSocio('')
    setEstadoSocio('')
    setCepSocio('')

    setNomeFantasia('')
    setCidade('')
    setEstado('')
    setCep('')
    setSituacaoCadastral('')
    setDataSituacaoCadastral('')
    setCnaePrincipalCodigo('')
    setCnaePrincipalDescricao('')
    setNaturezaJuridica('')
    setPorte('')
    setQuadroSocios([])
    setDataAbertura('')
    setCapitalSocial(undefined)
    setCapitalSocialInput('')

    setCnpjBuscadoComSucesso(false)
    setFonteUtilizada(null)
    setEnderecoSemNumero(false)
    setAvisoSituacao(null)
    setMostrarSecaoReceita(true)
    setModalAberto(true)
  }

  // Abrir modal para editar
  const handleEditar = (item: Cliente) => {
    setItemEmEdicao(item)
    // Reseta o conjunto de campos tocados ao abrir a edição
    setCamposTocados(new Set())
    setNome(item.nome || '')
    // Nome do sócio desvinculado e independente da razão social:
    const socioInicial =
      item.nome_socio || (item.quadro_socios && item.quadro_socios[0]?.nome) || ''
    setNomeSocio(socioInicial)

    // Carregar CPF e CNPJ de forma totalmente independente
    let valorCpf = item.cpf || ''
    let valorCnpj = item.cnpj || ''

    // Fallback legado de cpf_cnpj caso os novos campos ainda não estivessem povoados
    if (!valorCpf && !valorCnpj && item.cpf_cnpj) {
      const limpo = item.cpf_cnpj.replace(/\D/g, '')
      if (limpo.length === 14) {
        valorCnpj = item.cpf_cnpj
      } else if (limpo.length === 11) {
        valorCpf = item.cpf_cnpj
      } else if (item.tipo === 'pj') {
        valorCnpj = item.cpf_cnpj
      } else if (item.tipo === 'pf') {
        valorCpf = item.cpf_cnpj
      }
    }

    // REQUISITO MANDATÓRIO:
    // O tipo (PF/PJ) deve respeitar a escolha do usuário gravada no registro.
    // NUNCA re-inferir a partir da existência de CNPJ!
    // Se o registro tem item.tipo gravado ('pf' ou 'pj'), USA EXATAMENTE ELE!
    // Cadastros legados antigos sem tipo gravado podem inferir uma única vez como fallback.
    const tipoDefinido: TipoCliente =
      item.tipo === 'pf' || item.tipo === 'pj'
        ? item.tipo
        : valorCnpj
          ? 'pj'
          : valorCpf
            ? 'pf'
            : 'pj'

    setTipo(tipoDefinido)
    setCpf(valorCpf)
    setCnpj(valorCnpj)
    setTelefone(item.telefone || '')
    setEmail(item.email || '')
    setEndereco(item.endereco || '')
    setObservacao(item.observacao || '')

    // Endereço próprio do sócio / pessoa física
    setEnderecoSocio(item.endereco_socio || '')
    setCidadeSocio(item.cidade_socio || '')
    setEstadoSocio(item.estado_socio || '')
    setCepSocio(item.cep_socio || '')

    setNomeFantasia(item.nome_fantasia || '')
    setCidade(item.cidade || '')
    setEstado(item.estado || '')
    setCep(item.cep || '')
    setSituacaoCadastral(item.situacao_cadastral || '')
    setDataSituacaoCadastral(item.data_situacao_cadastral || '')
    setCnaePrincipalCodigo(item.cnae_principal_codigo || '')
    setCnaePrincipalDescricao(item.cnae_principal_descricao || '')
    setNaturezaJuridica(item.natureza_juridica || '')
    setPorte(item.porte || '')
    setQuadroSocios(Array.isArray(item.quadro_socios) ? item.quadro_socios : [])
    setDataAbertura(item.data_abertura || '')
    setCapitalSocial(item.capital_social)
    setCapitalSocialInput(
      item.capital_social !== undefined && !isNaN(item.capital_social)
        ? formatarValorBrl(item.capital_social)
        : '',
    )

    setCnpjBuscadoComSucesso(false)
    setFonteUtilizada(null)
    setEnderecoSemNumero(false)
    setAvisoSituacao(
      item.situacao_cadastral
        ? {
            tipo: item.situacao_cadastral.toUpperCase().includes('ATIVA') ? 'sucesso' : 'alerta',
            texto: `Situação registrada: ${item.situacao_cadastral}`,
          }
        : null,
    )
    setMostrarSecaoReceita(
      !!(item.situacao_cadastral || item.cnae_principal_codigo || item.natureza_juridica),
    )
    setModalAberto(true)
  }

  // Salvar registro
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    const nomeInformado = nome.trim()
    const socioForm = nomeSocio.trim()
    const cnpjForm = cnpj.trim()
    const cpfForm = cpf.trim()

    // Nome final obrigatório para o cadastro no PocketBase:
    // Se 'nome' foi preenchido, usa 'nome' (Razão Social ou Nome PF principal).
    // Se 'nome' estiver vazio mas 'nomeSocio' foi preenchido, usa 'nomeSocio' como fallback.
    // Se estiver em edição e ambos estiverem vazios mas o usuário NÃO limpou de propósito, preserva original.
    let nomeFinal = nomeInformado || socioForm
    if (!nomeFinal && itemEmEdicao && !camposTocados.has('nome') && itemEmEdicao.nome) {
      nomeFinal = itemEmEdicao.nome
    }

    if (!nomeFinal) {
      toast({
        title: 'Nome / Razão Social obrigatório',
        description: 'Por favor, informe a razão social da empresa ou o nome do cliente / sócio.',
        variant: 'destructive',
      })
      return
    }

    // Resolução de CNPJ, CPF e Sócio com respeito ao rastreamento de campos tocados
    let cnpjFinal = cnpjForm
    if (!cnpjFinal && itemEmEdicao) {
      cnpjFinal = camposTocados.has('cnpj') ? '' : itemEmEdicao.cnpj || ''
    }

    let cpfFinal = cpfForm
    if (!cpfFinal && itemEmEdicao) {
      cpfFinal = camposTocados.has('cpf') ? '' : itemEmEdicao.cpf || ''
    }

    let socioFinal = socioForm
    if (!socioFinal && itemEmEdicao) {
      socioFinal = camposTocados.has('nome_socio') ? '' : itemEmEdicao.nome_socio || ''
    }

    let cnpjFinalLimpo = cnpjFinal.replace(/\D/g, '')
    let cpfFinalLimpo = cpfFinal.replace(/\D/g, '')

    // Validação mínima solicitada:
    // Exigir nome/razão social + pelo menos um documento (CPF ou CNPJ).
    // Se CPF do sócio estiver vazio, não bloquear quando há CNPJ (e vice-versa).
    const temCnpjValido = cnpjFinalLimpo.length === 14 && validarCnpj(cnpjFinalLimpo)
    let temCpfValido = cpfFinalLimpo.length === 11 && validarCpf(cpfFinalLimpo)

    // Se o CNPJ é válido e o usuário esvaziou o CPF ou sobraram apenas dígitos parciais/inválidos no campo,
    // tratar o CPF como vazio (não bloquear o salvamento por causa de CPF inválido quando há CNPJ válido).
    if (temCnpjValido && !temCpfValido) {
      cpfFinal = ''
      cpfFinalLimpo = ''
      temCpfValido = false
      if (itemEmEdicao) {
        camposTocados.add('cpf')
      }
    }

    if (cnpjFinalLimpo && !temCnpjValido) {
      toast({
        title: 'CNPJ inválido',
        description: 'O número de CNPJ informado não é válido. Verifique os dígitos digitados.',
        variant: 'destructive',
      })
      return
    }

    if (cpfFinalLimpo && !temCpfValido) {
      toast({
        title: 'CPF inválido',
        description: 'O número de CPF informado não é válido. Verifique os dígitos digitados.',
        variant: 'destructive',
      })
      return
    }

    if (!temCnpjValido && !temCpfValido) {
      toast({
        title: 'Documento obrigatório',
        description:
          'Informe ao menos um documento válido: CNPJ da empresa ou CPF do cliente/sócio.',
        variant: 'destructive',
      })
      return
    }

    // REQUISITO MANDATÓRIO:
    // O seletor de tipo (PF/PJ) deve respeitar a escolha do usuário ao salvar:
    // NUNCA re-inferir a partir da existência de CNPJ!
    // Um cliente MEI com CNPJ e tipo PF escolhido pelo usuário DEVE continuar tipo='pf'.
    const tipoFinal: TipoCliente =
      tipo === 'pf' || tipo === 'pj' ? tipo : temCnpjValido ? 'pj' : 'pf'

    // Documento principal (cpf_cnpj) para compatibilidade com buscas e recibos legados:
    let cpfCnpjPrincipal = ''
    if (tipoFinal === 'pj') {
      cpfCnpjPrincipal =
        cnpjFinal ||
        cpfFinal ||
        (camposTocados.has('cpf') && camposTocados.has('cnpj') ? '' : itemEmEdicao?.cpf_cnpj || '')
    } else {
      cpfCnpjPrincipal =
        cpfFinal ||
        cnpjFinal ||
        (camposTocados.has('cpf') && camposTocados.has('cnpj') ? '' : itemEmEdicao?.cpf_cnpj || '')
    }

    setSalvando(true)
    try {
      const estadoAtualForm: EstadoFormularioCliente = {
        nome,
        nomeSocio,
        tipo,
        cpf,
        cnpj,
        telefone,
        email,
        endereco,
        observacao,
        nomeFantasia,
        cidade,
        estado,
        cep,
        enderecoSocio,
        cidadeSocio,
        estadoSocio,
        cepSocio,
        situacaoCadastral,
        dataSituacaoCadastral,
        cnaePrincipalCodigo,
        cnaePrincipalDescricao,
        naturezaJuridica,
        porte,
        quadroSocios,
        dataAbertura,
        capitalSocial,
      }

      // Preparar payload aplicando preservação de campos não tocados
      const payload = prepararPayloadCliente({
        form: estadoAtualForm,
        registroOriginal: itemEmEdicao,
        camposTocados,
        tipoFinal,
        nomeFinal,
        socioFinal,
        cpfFinal,
        cnpjFinal,
        cpfCnpjPrincipal,
      })

      if (itemEmEdicao) {
        await clientesService.atualizar(itemEmEdicao.id, payload)
        toast({
          title: 'Cliente atualizado!',
          description: `Os dados do cliente foram alterados com sucesso com independência entre PF e PJ e preservação cadastral.`,
        })
      } else {
        await clientesService.criar(payload as any)
        toast({
          title: 'Cliente cadastrado!',
          description: `Novo cadastro salvo com sucesso.`,
        })
      }

      setModalAberto(false)
      await carregarClientes()
    } catch (err: unknown) {
      console.error('Erro detalhado ao salvar cliente:', err)
      let mensagemErro = 'Falha ao salvar informações no banco de dados.'

      if (err instanceof ClientResponseError) {
        const fieldErrors = extractFieldErrors(err)
        const entries = Object.entries(fieldErrors)
        if (entries.length > 0) {
          mensagemErro = entries.map(([campo, msg]) => `${campo}: ${msg}`).join(' | ')
        } else if (err.message) {
          mensagemErro = err.message
        }
      } else if (err instanceof Error) {
        mensagemErro = err.message
      }

      toast({
        title: 'Erro ao salvar cliente',
        description: mensagemErro,
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Confirmar exclusão
  const handleConfirmarExclusao = async () => {
    if (!itemParaExcluir) return
    try {
      await clientesService.excluir(itemParaExcluir.id)
      toast({
        title: 'Cliente excluído!',
        description: 'O cadastro do cliente foi removido com sucesso.',
      })
      setItemParaExcluir(null)
      await carregarClientes()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Falha ao remover cliente.',
        variant: 'destructive',
      })
    }
  }

  // Filtragem
  const clientesFiltrados = useMemo(() => {
    return clientes.filter((c) => {
      if (filtroTipo !== 'todos' && c.tipo !== filtroTipo) {
        return false
      }
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchNome = (c.nome || '').toLowerCase().includes(termo)
        const matchSocio = (c.nome_socio || '').toLowerCase().includes(termo)
        const matchFantasia = (c.nome_fantasia || '').toLowerCase().includes(termo)
        const matchDoc =
          (c.cpf || '').toLowerCase().includes(termo) ||
          (c.cnpj || '').toLowerCase().includes(termo) ||
          (c.cpf_cnpj || '').toLowerCase().includes(termo)
        const matchEmail = (c.email || '').toLowerCase().includes(termo)
        const matchTel = (c.telefone || '').toLowerCase().includes(termo)
        const matchEnd = (c.endereco || '').toLowerCase().includes(termo)
        const matchCnae = (c.cnae_principal_descricao || '').toLowerCase().includes(termo)
        if (
          !matchNome &&
          !matchSocio &&
          !matchFantasia &&
          !matchDoc &&
          !matchEmail &&
          !matchTel &&
          !matchEnd &&
          !matchCnae
        ) {
          return false
        }
      }
      return true
    })
  }, [clientes, filtroTipo, busca])

  // Contadores
  const totalGeral = clientes.length
  const totalEmpresas = clientes.filter((c) => c.tipo === 'pj').length
  const totalPF = clientes.filter((c) => c.tipo === 'pf').length

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Carregando clientes e empresas...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header Principal */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Clientes e Empresas</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gestão cadastral com busca automática de CNPJ pela Receita Federal para emissão de
            honorários, cursos e serviços
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setModalAtualizarLoteAberto(true)}
            className="border-[#0F4C81]/30 text-[#0F4C81] hover:bg-[#0F4C81]/5 font-medium text-xs sm:text-sm h-10 px-3.5 shadow-2xs"
            title="Consulta e atualiza os dados na Receita Federal para todos os clientes com CNPJ"
          >
            <RefreshCw className="h-4 w-4 mr-1.5 text-[#00A3A1]" />
            Atualizar CNPJs
          </Button>

          <Button
            onClick={handleNovo}
            className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
          >
            <Plus className="h-4 w-4 mr-2" />
            Novo Cliente / Empresa
          </Button>
        </div>
      </div>

      {/* Cards de Métricas Cadastrais */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Total de Cadastros
              </span>
              <p className="text-2xl font-bold text-[#0F4C81] mt-1">{totalGeral}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Base ativa no sistema</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Empresas (PJ)
              </span>
              <p className="text-2xl font-bold text-[#00A3A1] mt-1">{totalEmpresas}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Pessoas jurídicas cadastradas</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center">
              <Building className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Pessoas Físicas (PF)
              </span>
              <p className="text-2xl font-bold text-slate-700 mt-1">{totalPF}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Alunos e clientes individuais</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
              <User className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Barra de Busca e Filtro */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por nome, razão social, nome fantasia, CNPJ/CPF, e-mail, telefone..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            <div className="flex items-center gap-2">
              <Select value={filtroTipo} onValueChange={setFiltroTipo}>
                <SelectTrigger className="w-[180px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Tipo de cliente" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Tipos
                  </SelectItem>
                  <SelectItem value="pj" className="text-xs">
                    Empresas (PJ)
                  </SelectItem>
                  <SelectItem value="pf" className="text-xs">
                    Pessoas Físicas (PF)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela de Clientes */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
              <tr>
                <th className="py-2.5 px-3 text-left w-28">Tipo</th>
                <th className="py-2.5 px-3 text-left min-w-[200px]">Nome / Razão Social</th>
                <th className="py-2.5 px-3 text-left w-36">CPF / CNPJ</th>
                <th className="py-2.5 px-3 text-left min-w-[140px] max-w-[200px]">Contato</th>
                <th className="py-2.5 px-3 text-left min-w-[150px]">Endereço / Cidade</th>
                <th className="py-2.5 px-3 text-left min-w-[120px]">Situação Receita</th>
                <th className="py-2.5 px-3 text-center w-28">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clientesFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Users className="h-8 w-8 mx-auto mb-2 opacity-30" />
                    Nenhum cliente ou empresa encontrado para os critérios de busca.
                  </td>
                </tr>
              ) : (
                clientesFiltrados.map((c) => {
                  const isPJ = c.tipo === 'pj'
                  const sitUpper = (c.situacao_cadastral || '').toUpperCase()
                  const isAtiva = sitUpper.includes('ATIVA')
                  const hasSocios = Array.isArray(c.quadro_socios) && c.quadro_socios.length > 0

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Tipo */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className={
                            isPJ
                              ? 'bg-[#0F4C81]/10 text-[#0F4C81] border-[#0F4C81]/30 font-semibold text-[10px] px-2 py-0.5'
                              : 'bg-[#00A3A1]/10 text-[#00A3A1] border-[#00A3A1]/30 font-semibold text-[10px] px-2 py-0.5'
                          }
                        >
                          {isPJ ? (
                            <>
                              <Building className="h-3 w-3 mr-1" />
                              Empresa
                            </>
                          ) : (
                            <>
                              <User className="h-3 w-3 mr-1" />
                              PF
                            </>
                          )}
                        </Badge>
                      </td>

                      {/* Nome / Razão Social */}
                      <td className="py-2.5 px-3 break-words">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setClienteHistorico(c)}
                            className="font-semibold text-slate-900 hover:text-[#0F4C81] hover:underline text-xs sm:text-sm leading-snug text-left"
                            title="Clique para ver o histórico financeiro e cadastral completo"
                          >
                            {c.nome}
                          </button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setClienteHistorico(c)}
                            className="h-6 w-6 text-slate-400 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded shrink-0 p-0"
                            title="Histórico Geral do Cliente (Matrículas, Parcelas, Lançamentos)"
                          >
                            <History className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        {isPJ &&
                          (c.nome_socio || (c.quadro_socios && c.quadro_socios[0]?.nome)) && (
                            <div className="text-[11px] text-slate-600 font-normal mt-0.5 flex items-center gap-1">
                              <span className="text-slate-400 font-medium">Sócio:</span>
                              <span className="font-medium text-slate-700">
                                {c.nome_socio || c.quadro_socios![0].nome}
                              </span>
                            </div>
                          )}
                        {c.nome_fantasia && (
                          <div className="text-[11px] text-[#00A3A1] font-medium mt-0.5">
                            Fantasia: {c.nome_fantasia}
                          </div>
                        )}
                        {c.cnae_principal_descricao && (
                          <p
                            className="text-[10px] text-slate-500 mt-0.5 truncate max-w-xs"
                            title={c.cnae_principal_descricao}
                          >
                            CNAE: {c.cnae_principal_descricao}
                          </p>
                        )}
                        {c.observacao && (
                          <p
                            className="text-[11px] text-slate-400 mt-0.5 block break-words"
                            title={c.observacao}
                          >
                            <span className="font-medium text-slate-500">Obs:</span> {c.observacao}
                          </p>
                        )}
                      </td>

                      {/* CPF / CNPJ */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-medium">
                        {isPJ ? (
                          c.cnpj || c.cpf_cnpj ? (
                            <span className="font-mono bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100 text-[11px]">
                              {c.cnpj || c.cpf_cnpj}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Não informado</span>
                          )
                        ) : c.cpf || c.cpf_cnpj ? (
                          <span className="font-mono bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100 text-[11px]">
                            {c.cpf || c.cpf_cnpj}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Não informado</span>
                        )}
                      </td>

                      {/* Contato */}
                      <td className="py-2.5 px-3 break-words">
                        <div className="space-y-0.5">
                          {c.telefone ? (
                            <div className="flex items-center gap-1.5 text-slate-700">
                              <Phone className="h-3 w-3 text-slate-400 shrink-0" />
                              <span className="text-[11px]">{c.telefone}</span>
                            </div>
                          ) : null}
                          {c.email ? (
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <Mail className="h-3 w-3 text-slate-400 shrink-0" />
                              <span className="text-[11px] break-all">{c.email}</span>
                            </div>
                          ) : null}
                          {!c.telefone && !c.email && (
                            <span className="text-slate-400 italic text-[11px]">Sem contato</span>
                          )}
                        </div>
                      </td>

                      {/* Endereço */}
                      <td className="py-2.5 px-3 break-words">
                        {c.endereco ? (
                          <div className="flex items-start gap-1.5 text-slate-600 text-[11px]">
                            <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span className="leading-snug" title={c.endereco}>
                              {c.endereco}
                            </span>
                          </div>
                        ) : c.endereco_socio ? (
                          <div className="flex items-start gap-1.5 text-slate-600 text-[11px]">
                            <MapPin className="h-3.5 w-3.5 text-[#00A3A1] shrink-0 mt-0.5" />
                            <span className="leading-snug" title={c.endereco_socio}>
                              {c.endereco_socio}
                            </span>
                          </div>
                        ) : c.cidade || c.estado ? (
                          <span className="text-slate-600 text-[11px]">
                            {[c.cidade, c.estado].filter(Boolean).join(' - ')}
                          </span>
                        ) : c.cidade_socio || c.estado_socio ? (
                          <span className="text-slate-600 text-[11px]">
                            {[c.cidade_socio, c.estado_socio].filter(Boolean).join(' - ')}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Não informado</span>
                        )}
                      </td>

                      {/* Situação Cadastral Receita */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {c.situacao_cadastral ? (
                          <div className="space-y-1">
                            <Badge
                              variant="outline"
                              className={
                                isAtiva
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-semibold'
                                  : 'bg-amber-50 text-amber-700 border-amber-200 text-[10px] font-semibold'
                              }
                            >
                              {c.situacao_cadastral}
                            </Badge>
                            {hasSocios && (
                              <button
                                type="button"
                                onClick={() => setClienteDetalhes(c)}
                                className="text-[10px] text-[#0F4C81] hover:underline flex items-center gap-1 block"
                              >
                                <Users className="h-2.5 w-2.5" />
                                {c.quadro_socios!.length} sócio(s)
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">—</span>
                        )}
                      </td>

                      {/* Ações */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setClienteHistorico(c)}
                            className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded shrink-0"
                            title="Ver histórico completo (Matrículas, Parcelas, Lançamentos)"
                          >
                            <History className="h-3.5 w-3.5" />
                          </Button>
                          {(c.quadro_socios && c.quadro_socios.length > 0) ||
                          c.cnae_principal_descricao ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setClienteDetalhes(c)}
                              className="h-7 w-7 text-slate-500 hover:text-[#00A3A1] hover:bg-[#00A3A1]/10 rounded shrink-0"
                              title="Ver ficha completa / Sócios"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(c)}
                            className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded shrink-0"
                            title="Editar cliente"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setItemParaExcluir(c)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                            title="Excluir cliente"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Diálogo de confirmação de descarte de cliente */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteClienteAberto}
        onConfirm={() => {
          setConfirmarDescarteClienteAberto(false)
          setCamposTocados(new Set())
          setModalAberto(false)
        }}
        onCancel={() => setConfirmarDescarteClienteAberto(false)}
      />

      {/* MODAL CRIAR / EDITAR CLIENTE */}
      <Dialog
        open={modalAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalCliente()
          } else {
            setModalAberto(true)
          }
        }}
      >
        <DialogContent
          preventClose={isClienteDirty}
          onCloseAttempt={tentarFecharModalCliente}
          className="sm:max-w-2xl bg-[#151821] border-[#222736] text-slate-100 max-h-[92vh] overflow-y-auto shadow-2xl"
        >
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Users className="h-5 w-5 text-[#D4AF37]" />
                {itemEmEdicao ? 'Editar Cliente / Empresa' : 'Cadastrar Novo Cliente / Empresa'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                {tipo === 'pj'
                  ? 'Informe o CNPJ para preencher automaticamente os dados cadastrais da empresa na Receita Federal. Todos os campos podem ser revisados e ajustados.'
                  : 'Preencha os dados cadastrais do cliente pessoa física.'}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Seletor do Tipo Principal de Cadastro */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="tipo" className="text-xs font-semibold text-slate-300">
                    Tipo Principal de Cadastro *
                  </Label>
                  <span className="text-[10px] text-slate-400 font-normal">
                    Os dados de PF e PJ são independentes e salvos sem exclusão mútua
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTipo('pj')
                    }}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      tipo === 'pj'
                        ? 'bg-[#D4AF37] text-slate-950 border-[#D4AF37] font-semibold shadow-xs'
                        : 'bg-[#0B0C11] text-slate-300 border-[#222736] hover:bg-[#1a1f2e]'
                    }`}
                  >
                    <Building className="h-4 w-4" />
                    Empresa (Pessoa Jurídica)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTipo('pf')
                    }}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      tipo === 'pf'
                        ? 'bg-[#D4AF37] text-slate-950 border-[#D4AF37] font-semibold shadow-xs'
                        : 'bg-[#0B0C11] text-slate-300 border-[#222736] hover:bg-[#1a1f2e]'
                    }`}
                  >
                    <User className="h-4 w-4" />
                    Pessoa Física
                  </button>
                </div>
              </div>

              {/* BLOCO PESSOA JURÍDICA (PJ) */}
              <div className="p-3.5 bg-[#0B0C11]/70 border border-[#222736] rounded-xl space-y-3">
                <div className="flex items-center justify-between border-b border-[#222736] pb-2">
                  <div className="flex items-center gap-2">
                    <Building className="h-4 w-4 text-[#D4AF37]" />
                    <span className="font-bold text-xs text-[#D4AF37] uppercase tracking-wide">
                      Dados da Pessoa Jurídica (PJ)
                    </span>
                  </div>
                  {fonteUtilizada && (
                    <span className="text-[10px] text-slate-400 font-medium">
                      Fonte: <strong className="text-slate-200">{fonteUtilizada}</strong>
                    </span>
                  )}
                </div>

                {/* Linha CNPJ + Botão de Busca na Receita */}
                <div className="space-y-1.5">
                  <Label
                    htmlFor="campoCnpj"
                    className="text-xs font-semibold text-slate-300 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                      CNPJ (Busca Automática Receita Federal)
                    </span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      Preenche empresa sem apagar PF
                    </span>
                  </Label>
                  <div className="flex flex-col sm:row gap-2">
                    <div className="relative flex-1">
                      <Input
                        id="campoCnpj"
                        name="campoCnpj"
                        placeholder="00.000.000/0000-00"
                        value={cnpj}
                        onChange={handleCnpjChange}
                        onBlur={handleCnpjBlur}
                        className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 font-mono text-xs h-9 tracking-wider focus-visible:ring-[#D4AF37]/50"
                      />
                      {cnpjBuscadoComSucesso && (
                        <CheckCircle2 className="absolute right-2.5 top-2.5 h-4 w-4 text-emerald-400" />
                      )}
                    </div>

                    <Button
                      type="button"
                      onClick={() => executarBuscaCnpj()}
                      disabled={buscandoCnpj || limparCnpj(cnpj).length < 14}
                      className="bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold text-xs h-9 px-3.5 shrink-0 shadow-xs"
                    >
                      {buscandoCnpj ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                          Consultando...
                        </>
                      ) : (
                        <>
                          <Search className="h-3.5 w-3.5 mr-1.5" />
                          Buscar CNPJ
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {/* Alerta de Situação da Receita */}
                {avisoSituacao && (
                  <div
                    className={`p-2.5 rounded-lg text-xs flex items-start gap-2 border ${
                      avisoSituacao.tipo === 'sucesso'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : avisoSituacao.tipo === 'alerta'
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                    }`}
                  >
                    {avisoSituacao.tipo === 'sucesso' && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                    )}
                    {avisoSituacao.tipo === 'alerta' && (
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    {avisoSituacao.tipo === 'erro' && (
                      <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 leading-relaxed">
                      <span>{avisoSituacao.texto}</span>
                    </div>
                  </div>
                )}

                {/* Razão Social e Nome Fantasia */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="nome" className="text-xs font-semibold text-slate-300">
                      Razão Social da Empresa
                    </Label>
                    <Input
                      id="nome"
                      placeholder="Ex.: ACME Soluções Contábeis Ltda"
                      value={nome}
                      onChange={(e) => {
                        marcarCampoTocado('nome')
                        setNome(e.target.value)
                      }}
                      className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500"
                    />
                    <p className="text-[10px] text-slate-400">
                      Independente do nome do sócio ou pessoa física.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="nomeFantasia" className="text-xs font-semibold text-slate-300">
                      Nome Fantasia
                    </Label>
                    <Input
                      id="nomeFantasia"
                      placeholder="Ex.: ACME Contabilidade"
                      value={nomeFantasia}
                      onChange={(e) => {
                        marcarCampoTocado('nome_fantasia')
                        setNomeFantasia(e.target.value)
                      }}
                      className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500"
                    />
                  </div>
                </div>
              </div>

              {/* BLOCO PESSOA FÍSICA (PF / SÓCIO REPRESENTANTE) */}
              {tipo === 'pf' && (
                <div className="p-3.5 bg-[#0B0C11]/70 border border-[#222736] rounded-xl space-y-3">
                  <div className="flex items-center gap-2 border-b border-[#222736] pb-2">
                    <User className="h-4 w-4 text-[#D4AF37]" />
                    <span className="font-bold text-xs text-[#D4AF37] uppercase tracking-wide">
                      Dados da Pessoa Física (PF / Sócio)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Nome do Sócio / Pessoa Física */}
                    <div className="space-y-1.5">
                      <Label htmlFor="nomeSocio" className="text-xs font-semibold text-slate-300">
                        Nome do Sócio / Pessoa Física
                      </Label>
                      <Input
                        id="nomeSocio"
                        placeholder="Ex.: Carlos Alberto Ferreira"
                        value={nomeSocio}
                        onChange={(e) => {
                          marcarCampoTocado('nome_socio')
                          setNomeSocio(e.target.value)
                        }}
                        className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500"
                      />
                      <p className="text-[10px] text-slate-400">
                        Independente: editar este campo nunca apaga ou altera a Razão Social da
                        empresa.
                      </p>
                    </div>

                    {/* CPF */}
                    <div className="space-y-1.5">
                      <Label htmlFor="campoCpf" className="text-xs font-semibold text-slate-300">
                        CPF (Pessoa Física)
                      </Label>
                      <Input
                        id="campoCpf"
                        name="campoCpf"
                        placeholder="000.000.000-00"
                        value={cpf}
                        onChange={handleCpfChange}
                        className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 font-mono text-xs h-9 tracking-wider focus-visible:ring-[#D4AF37]/50"
                      />
                      <p className="text-[10px] text-slate-400">
                        Independente: editar este campo nunca apaga nem altera o CNPJ da empresa.
                      </p>
                    </div>
                  </div>

                  {/* ENDEREÇO PRÓPRIO DO SÓCIO / PESSOA FÍSICA */}
                  <div className="pt-2 border-t border-[#222736] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                        <MapPin className="h-3 w-3 text-[#D4AF37]" />
                        Endereço Próprio do Sócio / PF (Residencial)
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Totalmente separado do endereço da empresa
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="enderecoSocio"
                        className="text-[11px] font-medium text-slate-400"
                      >
                        Logradouro do Sócio (Rua, Número, Apto, Bairro)
                      </Label>
                      <Input
                        id="enderecoSocio"
                        placeholder="Ex.: Av. das Acácias, 450, Apto 502, Asa Sul"
                        value={enderecoSocio}
                        onChange={(e) => {
                          marcarCampoTocado('endereco_socio')
                          setEnderecoSocio(e.target.value)
                        }}
                        className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-9"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="space-y-1">
                        <Label
                          htmlFor="cidadeSocio"
                          className="text-[11px] font-medium text-slate-400"
                        >
                          Cidade do Sócio
                        </Label>
                        <Input
                          id="cidadeSocio"
                          placeholder="Brasília"
                          value={cidadeSocio}
                          onChange={(e) => {
                            marcarCampoTocado('cidade_socio')
                            setCidadeSocio(e.target.value)
                          }}
                          className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="estadoSocio"
                          className="text-[11px] font-medium text-slate-400"
                        >
                          UF do Sócio
                        </Label>
                        <Input
                          id="estadoSocio"
                          placeholder="DF"
                          maxLength={2}
                          value={estadoSocio}
                          onChange={(e) => {
                            marcarCampoTocado('estado_socio')
                            setEstadoSocio(e.target.value.toUpperCase())
                          }}
                          className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8 uppercase"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="cepSocio"
                          className="text-[11px] font-medium text-slate-400"
                        >
                          CEP do Sócio
                        </Label>
                        <Input
                          id="cepSocio"
                          placeholder="00000-000"
                          value={cepSocio}
                          onChange={handleCepSocioChange}
                          className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Contatos (Telefone e E-mail) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="telefone" className="text-xs font-semibold text-slate-300">
                    Telefone / Celular
                  </Label>
                  <Input
                    id="telefone"
                    placeholder="(00) 00000-0000"
                    value={telefone}
                    onChange={handleTelefoneChange}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs font-semibold text-slate-300">
                    E-mail de Contato
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="contato@cliente.com.br"
                    value={email}
                    onChange={(e) => {
                      marcarCampoTocado('email')
                      setEmail(e.target.value)
                    }}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  />
                </div>
              </div>

              {/* BLOCO ENDEREÇO DA EMPRESA (PJ) */}
              <div className="p-3 bg-[#0B0C11]/70 border border-[#222736] rounded-xl space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#222736] pb-1.5">
                  <span className="text-[11px] font-semibold text-[#D4AF37] flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" />
                    Endereço da Empresa (Pessoa Jurídica)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Preenchido via Receita Federal ou digitação
                  </span>
                </div>

                {/* Endereço Completo */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="endereco" className="text-[11px] font-medium text-slate-400">
                      Logradouro Comercial (Rua, Número, Sala/Conjunto, Bairro)
                    </Label>
                    {enderecoSemNumero && (
                      <span className="text-[10px] text-amber-400 font-medium flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Sem número na Receita
                      </span>
                    )}
                  </div>
                  <Input
                    id="endereco"
                    placeholder="Ex.: Rua das Flores, nº 100, Sala 302, Centro"
                    value={endereco}
                    onChange={(e) => {
                      marcarCampoTocado('endereco')
                      setEndereco(e.target.value)
                      if (enderecoSemNumero) {
                        setEnderecoSemNumero(false)
                      }
                    }}
                    className={`bg-[#151821] text-slate-100 placeholder:text-slate-500 text-xs h-9 transition-colors ${
                      enderecoSemNumero
                        ? 'border-amber-500/50 ring-2 ring-amber-500/20 focus-visible:ring-amber-500/40'
                        : 'border-[#222736]'
                    }`}
                  />
                  {enderecoSemNumero && (
                    <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-md p-1.5 flex items-center gap-1.5 mt-1 animate-fade-in">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>
                        Endereço sem número informado pela Receita — complete manualmente.
                      </span>
                    </p>
                  )}
                </div>

                {/* Grid Cidade, Estado e CEP */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <Label htmlFor="cidade" className="text-[11px] font-medium text-slate-400">
                      Cidade / Município da Empresa
                    </Label>
                    <Input
                      id="cidade"
                      placeholder="Brasília"
                      value={cidade}
                      onChange={(e) => {
                        marcarCampoTocado('cidade')
                        setCidade(e.target.value)
                      }}
                      className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="estado" className="text-[11px] font-medium text-slate-400">
                      UF da Empresa
                    </Label>
                    <Input
                      id="estado"
                      placeholder="DF"
                      maxLength={2}
                      value={estado}
                      onChange={(e) => {
                        marcarCampoTocado('estado')
                        setEstado(e.target.value.toUpperCase())
                      }}
                      className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8 uppercase"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="cep" className="text-[11px] font-medium text-slate-400">
                      CEP da Empresa
                    </Label>
                    <Input
                      id="cep"
                      placeholder="00000-000"
                      value={cep}
                      onChange={handleCepChange}
                      className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8"
                    />
                  </div>
                </div>
              </div>

              {/* SEÇÃO EXPANSÍVEL: DADOS DA RECEITA FEDERAL & QUADRO DE SÓCIOS */}
              {tipo === 'pj' && (
                <div className="border border-[#222736] rounded-xl overflow-hidden bg-[#151821]">
                  <button
                    type="button"
                    onClick={() => setMostrarSecaoReceita(!mostrarSecaoReceita)}
                    className="w-full flex items-center justify-between p-3 bg-[#0B0C11] hover:bg-[#1a1f2e] text-left transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-[#D4AF37]" />
                      <span className="font-semibold text-slate-200 text-xs">
                        Dados Oficiais da Receita Federal & Quadro de Sócios (QSA)
                      </span>
                      {situacaoCadastral && (
                        <Badge
                          variant="outline"
                          className={
                            situacaoCadastral.toUpperCase().includes('ATIVA')
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 text-[10px]'
                              : 'bg-amber-500/10 text-amber-400 border-amber-500/30 text-[10px]'
                          }
                        >
                          {situacaoCadastral}
                        </Badge>
                      )}
                    </div>
                    {mostrarSecaoReceita ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </button>

                  {mostrarSecaoReceita && (
                    <div className="p-3.5 space-y-3.5 border-t border-[#222736] bg-[#0B0C11]/50">
                      {/* Situação Cadastral + Porte */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <Label
                            htmlFor="situacaoCadastral"
                            className="text-[11px] font-medium text-slate-400"
                          >
                            Situação Cadastral
                          </Label>
                          <Input
                            id="situacaoCadastral"
                            placeholder="ATIVA / BAIXADA / SUSPENSA"
                            value={situacaoCadastral}
                            onChange={(e) => {
                              marcarCampoTocado('situacao_cadastral')
                              setSituacaoCadastral(e.target.value)
                            }}
                            className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="dataSituacaoCadastral"
                            className="text-[11px] font-medium text-slate-400"
                          >
                            Data da Situação
                          </Label>
                          <Input
                            id="dataSituacaoCadastral"
                            placeholder="DD/MM/AAAA"
                            value={dataSituacaoCadastral}
                            onChange={(e) => {
                              marcarCampoTocado('data_situacao_cadastral')
                              setDataSituacaoCadastral(e.target.value)
                            }}
                            className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label htmlFor="porte" className="text-[11px] font-medium text-slate-400">
                            Porte da Empresa
                          </Label>
                          <Input
                            id="porte"
                            placeholder="ME / EPP / DEMAIS"
                            value={porte}
                            onChange={(e) => {
                              marcarCampoTocado('porte')
                              setPorte(e.target.value)
                            }}
                            className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8"
                          />
                        </div>
                      </div>

                      {/* Natureza Jurídica */}
                      <div className="space-y-1">
                        <Label
                          htmlFor="naturezaJuridica"
                          className="text-[11px] font-medium text-slate-400"
                        >
                          Natureza Jurídica
                        </Label>
                        <Input
                          id="naturezaJuridica"
                          placeholder="Ex.: 206-2 - Sociedade Empresária Limitada"
                          value={naturezaJuridica}
                          onChange={(e) => {
                            marcarCampoTocado('natureza_juridica')
                            setNaturezaJuridica(e.target.value)
                          }}
                          className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8"
                        />
                      </div>

                      {/* CNAE Principal */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <Label
                            htmlFor="cnaeCodigo"
                            className="text-[11px] font-medium text-slate-400"
                          >
                            Código CNAE
                          </Label>
                          <Input
                            id="cnaeCodigo"
                            placeholder="Ex.: 6920-6/01"
                            value={cnaePrincipalCodigo}
                            onChange={(e) => {
                              marcarCampoTocado('cnae_principal_codigo')
                              setCnaePrincipalCodigo(e.target.value)
                            }}
                            className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8 font-mono"
                          />
                        </div>

                        <div className="sm:col-span-2 space-y-1">
                          <Label
                            htmlFor="cnaeDesc"
                            className="text-[11px] font-medium text-slate-400"
                          >
                            Atividade Econômica Principal (CNAE)
                          </Label>
                          <Input
                            id="cnaeDesc"
                            placeholder="Descrição da atividade..."
                            value={cnaePrincipalDescricao}
                            onChange={(e) => {
                              marcarCampoTocado('cnae_principal_descricao')
                              setCnaePrincipalDescricao(e.target.value)
                            }}
                            className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8"
                          />
                        </div>
                      </div>

                      {/* Data de Abertura & Capital Social */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label
                            htmlFor="dataAbertura"
                            className="text-[11px] font-medium text-slate-400"
                          >
                            Data de Início de Atividade (Abertura)
                          </Label>
                          <Input
                            id="dataAbertura"
                            placeholder="DD/MM/AAAA"
                            value={dataAbertura}
                            onChange={(e) => {
                              marcarCampoTocado('data_abertura')
                              setDataAbertura(e.target.value)
                            }}
                            className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="capitalSocial"
                            className="text-[11px] font-medium text-slate-400"
                          >
                            Capital Social (R$)
                          </Label>
                          <Input
                            id="capitalSocial"
                            type="text"
                            placeholder="R$ 0,00"
                            value={capitalSocialInput}
                            onChange={handleCapitalSocialChange}
                            className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-8 font-mono"
                          />
                        </div>
                      </div>

                      {/* Quadro de Sócios e Administradores (QSA) */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between gap-2">
                          <Label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                            <Share2 className="h-3 w-3 text-[#D4AF37]" />
                            <span>Quadro de Sócios e Administradores (QSA)</span>
                            <span className="text-[10px] text-slate-400 font-normal">
                              ({quadroSocios.length} cadastrado
                              {quadroSocios.length === 1 ? '' : 's'})
                            </span>
                          </Label>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={abrirModalNovoSocio}
                            className="h-6 px-2 text-[11px] text-[#D4AF37] border-[#D4AF37]/30 hover:bg-[#D4AF37]/10 hover:border-[#D4AF37] gap-1 font-medium bg-[#151821]"
                          >
                            <Plus className="h-3 w-3" />
                            Adicionar Sócio
                          </Button>
                        </div>

                        {quadroSocios.length === 0 ? (
                          <div className="p-3 bg-[#151821] border border-dashed border-[#222736] rounded-lg text-center text-slate-400 text-[11px] space-y-1">
                            <div>
                              Nenhum sócio informado ou obtido na consulta da Receita Federal.
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Clique em <strong>+ Adicionar Sócio</strong> acima para incluir
                              manualmente ou busque pelo CNPJ.
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                            {quadroSocios.map((s, idx) => (
                              <div
                                key={idx}
                                className="p-2.5 bg-[#151821] border border-[#222736] rounded-lg flex items-center justify-between gap-2 shadow-2xs hover:border-slate-600 transition-colors"
                              >
                                <div className="space-y-0.5 min-w-0 flex-1">
                                  <div className="font-semibold text-slate-200 text-[11px] flex items-center gap-1.5 truncate">
                                    <User className="h-3 w-3 text-slate-400 shrink-0" />
                                    <span className="truncate">{s.nome}</span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 flex items-center gap-2 flex-wrap">
                                    {s.qualificacao ? (
                                      <span className="text-[#D4AF37] font-medium bg-[#D4AF37]/10 border border-[#D4AF37]/30 px-1.5 py-0.5 rounded">
                                        {s.qualificacao}
                                      </span>
                                    ) : (
                                      <span className="text-slate-500 italic">
                                        Sem qualificação
                                      </span>
                                    )}
                                    {s.faixa_etaria && <span>Faixa: {s.faixa_etaria}</span>}
                                    {s.pais && <span>País: {s.pais}</span>}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => abrirModalEditarSocio(idx)}
                                    className="h-6 w-6 text-slate-400 hover:text-[#D4AF37] hover:bg-[#1a1f2e] rounded"
                                    title="Editar sócio"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => {
                                      marcarCampoTocado('quadro_socios')
                                      setQuadroSocios(quadroSocios.filter((_, i) => i !== idx))
                                    }}
                                    className="h-6 w-6 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded"
                                    title="Remover sócio"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Observação */}
              <div className="space-y-1.5">
                <Label htmlFor="observacao" className="text-xs font-semibold text-slate-300">
                  Observações Internas
                </Label>
                <Textarea
                  id="observacao"
                  rows={2}
                  placeholder="Anotações comerciais, detalhes do contrato, histórico..."
                  value={observacao}
                  onChange={(e) => {
                    marcarCampoTocado('observacao')
                    setObservacao(e.target.value)
                  }}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs resize-none"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2 border-t border-[#222736]">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModalCliente}
                className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvando || buscandoCnpj}
                className="text-xs bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold"
              >
                {salvando ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Salvando...
                  </>
                ) : (
                  'Salvar Cliente'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>{' '}
      </Dialog>

      {/* MODAL DETALHES CADASTRAIS / QUADRO DE SÓCIOS */}
      <Dialog open={!!clienteDetalhes} onOpenChange={(open) => !open && setClienteDetalhes(null)}>
        <DialogContent className="sm:max-w-xl bg-[#151821] border-[#222736] text-slate-100 max-h-[90vh] overflow-y-auto shadow-2xl">
          <DialogHeader>
            <div className="flex items-center gap-2 text-[#D4AF37]">
              <Building className="h-5 w-5" />
              <DialogTitle className="text-base font-bold text-slate-100">
                Ficha Cadastral da Empresa
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-slate-400">
              Dados detalhados consultados junto à Receita Federal e quadro de sócios.
            </DialogDescription>
          </DialogHeader>

          {clienteDetalhes && (
            <div className="space-y-4 py-2 text-xs">
              <div className="p-3 bg-[#0B0C11] rounded-xl border border-[#222736] space-y-1.5">
                <div className="text-sm font-bold text-slate-100">{clienteDetalhes.nome}</div>
                {clienteDetalhes.nome_fantasia && (
                  <div className="text-xs text-[#D4AF37] font-semibold">
                    Fantasia: {clienteDetalhes.nome_fantasia}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px] text-slate-400">
                  <span>
                    CNPJ: {clienteDetalhes.cnpj || clienteDetalhes.cpf_cnpj || 'Não informado'}
                  </span>
                  {clienteDetalhes.situacao_cadastral && (
                    <Badge
                      variant="outline"
                      className={
                        clienteDetalhes.situacao_cadastral.toUpperCase().includes('ATIVA')
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 text-[10px]'
                          : 'bg-amber-500/10 text-amber-400 border-amber-500/30 text-[10px]'
                      }
                    >
                      {clienteDetalhes.situacao_cadastral}
                    </Badge>
                  )}
                  {clienteDetalhes.porte && (
                    <Badge
                      variant="outline"
                      className="text-[10px] bg-slate-800 text-slate-300 border-slate-700"
                    >
                      Porte: {clienteDetalhes.porte}
                    </Badge>
                  )}
                </div>
              </div>

              {/* Detalhes Fiscais */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-300">
                {clienteDetalhes.cnae_principal_descricao && (
                  <div className="sm:col-span-2 p-2.5 bg-[#0B0C11] border border-[#222736] rounded-lg">
                    <span className="font-semibold text-slate-400 text-[11px] block">
                      Atividade Econômica Principal (CNAE):
                    </span>
                    <span className="text-slate-100 font-medium">
                      {clienteDetalhes.cnae_principal_codigo
                        ? `${clienteDetalhes.cnae_principal_codigo} - `
                        : ''}
                      {clienteDetalhes.cnae_principal_descricao}
                    </span>
                  </div>
                )}

                {clienteDetalhes.natureza_juridica && (
                  <div className="p-2.5 bg-[#0B0C11] border border-[#222736] rounded-lg">
                    <span className="font-semibold text-slate-400 text-[11px] block">
                      Natureza Jurídica:
                    </span>
                    <span className="text-slate-100">{clienteDetalhes.natureza_juridica}</span>
                  </div>
                )}

                {clienteDetalhes.data_abertura && (
                  <div className="p-2.5 bg-[#0B0C11] border border-[#222736] rounded-lg">
                    <span className="font-semibold text-slate-400 text-[11px] block">
                      Data de Abertura:
                    </span>
                    <span className="text-slate-100">{clienteDetalhes.data_abertura}</span>
                  </div>
                )}

                {clienteDetalhes.capital_social !== undefined &&
                  clienteDetalhes.capital_social !== null && (
                    <div className="p-2.5 bg-[#0B0C11] border border-[#222736] rounded-lg">
                      <span className="font-semibold text-slate-400 text-[11px] block">
                        Capital Social:
                      </span>
                      <span className="text-slate-100 font-semibold text-[#D4AF37]">
                        {formatarMoeda(clienteDetalhes.capital_social)}
                      </span>
                    </div>
                  )}

                {clienteDetalhes.endereco && (
                  <div className="sm:col-span-2 p-2.5 bg-[#0B0C11] border border-[#222736] rounded-lg">
                    <span className="font-semibold text-slate-400 text-[11px] block">
                      Endereço da Empresa:
                    </span>
                    <span className="text-slate-100">{clienteDetalhes.endereco}</span>
                  </div>
                )}

                {clienteDetalhes.endereco_socio && (
                  <div className="sm:col-span-2 p-2.5 bg-[#0B0C11] border border-[#222736] rounded-lg">
                    <span className="font-semibold text-slate-400 text-[11px] block">
                      Endereço Residencial do Sócio / PF:
                    </span>
                    <span className="text-slate-100">
                      {[
                        clienteDetalhes.endereco_socio,
                        clienteDetalhes.cidade_socio,
                        clienteDetalhes.estado_socio,
                        clienteDetalhes.cep_socio,
                      ]
                        .filter(Boolean)
                        .join(' - ')}
                    </span>
                  </div>
                )}
              </div>

              {/* Quadro Societário */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-200 text-xs">
                  <Share2 className="h-3.5 w-3.5 text-[#D4AF37]" />
                  Quadro de Sócios e Administradores (QSA)
                </div>

                {!clienteDetalhes.quadro_socios || clienteDetalhes.quadro_socios.length === 0 ? (
                  <div className="p-3 bg-[#0B0C11] rounded-lg text-slate-400 text-center border border-[#222736]">
                    Nenhum sócio registrado nesta ficha.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {clienteDetalhes.quadro_socios.map((socio, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 bg-[#0B0C11] border border-[#222736] rounded-lg flex items-center justify-between"
                      >
                        <div className="space-y-0.5">
                          <div className="font-semibold text-slate-100 text-xs">{socio.nome}</div>
                          <div className="text-[11px] text-slate-400 flex flex-wrap gap-2">
                            {socio.qualificacao && (
                              <span className="text-[#D4AF37] font-medium">
                                {socio.qualificacao}
                              </span>
                            )}
                            {socio.faixa_etaria && <span>Faixa: {socio.faixa_etaria}</span>}
                            {socio.pais && <span>País: {socio.pais}</span>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              onClick={() => setClienteDetalhes(null)}
              className="text-xs bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold"
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de confirmação de descarte de sócio */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteSocioAberto}
        onConfirm={() => {
          setConfirmarDescarteSocioAberto(false)
          setSocioFormNome('')
          setSocioFormQualificacao('')
          setSocioFormFaixaEtaria('')
          setModalSocioAberto(false)
        }}
        onCancel={() => setConfirmarDescarteSocioAberto(false)}
      />

      {/* MODAL INCLUIR / EDITAR SÓCIO MANUALMENTE NO QSA */}
      <Dialog
        open={modalSocioAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalSocio()
          } else {
            setModalSocioAberto(true)
          }
        }}
      >
        <DialogContent
          preventClose={isSocioDirty}
          onCloseAttempt={tentarFecharModalSocio}
          className="sm:max-w-md bg-[#151821] border-[#222736] text-slate-100 shadow-2xl"
        >
          <DialogHeader>
            <div className="flex items-center gap-2 text-[#D4AF37]">
              <User className="h-5 w-5" />
              <DialogTitle className="text-base font-bold text-slate-100">
                {indiceSocioEmEdicao !== null
                  ? 'Editar Sócio / Administrador'
                  : 'Incluir Sócio no QSA'}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-slate-400">
              {indiceSocioEmEdicao !== null
                ? 'Atualize o nome e a qualificação do sócio no quadro societário.'
                : 'Adicione um novo sócio ou administrador manualmente ao quadro societário da empresa.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarSocioManual} className="space-y-3.5 py-2">
            <div className="space-y-1">
              <Label htmlFor="socioNome" className="text-xs font-semibold text-slate-300">
                Nome do Sócio / Administrador <span className="text-rose-400">*</span>
              </Label>
              <Input
                id="socioNome"
                placeholder="Ex.: Carlos Eduardo Pereira"
                value={socioFormNome}
                onChange={(e) => setSocioFormNome(e.target.value)}
                className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-9"
                autoFocus
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="socioQualificacao" className="text-xs font-semibold text-slate-300">
                Qualificação / Cargo
              </Label>
              <Input
                id="socioQualificacao"
                placeholder="Ex.: Sócio-Administrador, Diretor, Sócio Capitalista..."
                value={socioFormQualificacao}
                onChange={(e) => setSocioFormQualificacao(e.target.value)}
                className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-9"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="socioFaixaEtaria" className="text-xs font-medium text-slate-400">
                Faixa Etária (opcional)
              </Label>
              <Input
                id="socioFaixaEtaria"
                placeholder="Ex.: 31 a 40 anos"
                value={socioFormFaixaEtaria}
                onChange={(e) => setSocioFormFaixaEtaria(e.target.value)}
                className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs h-9"
              />
            </div>

            <DialogFooter className="gap-2 pt-2 border-t border-[#222736]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={tentarFecharModalSocio}
                className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                className="text-xs bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold"
              >
                {indiceSocioEmEdicao !== null ? 'Atualizar Sócio' : 'Incluir Sócio'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL DE HISTÓRICO GERAL DO CLIENTE */}
      <ModalHistoricoCliente
        open={!!clienteHistorico}
        onOpenChange={(open) => !open && setClienteHistorico(null)}
        cliente={clienteHistorico}
      />

      {/* MODAL DE ATUALIZAÇÃO EM LOTE DOS CNPJS */}
      <AtualizarCnpjsModal
        aberto={modalAtualizarLoteAberto}
        onOpenChange={setModalAtualizarLoteAberto}
        clientes={clientes}
        onAtualizacaoConcluida={() => {
          carregarClientes()
        }}
      />

      {/* CONFIRMAÇÃO DE EXCLUSÃO */}
      <AlertDialog
        open={!!itemParaExcluir}
        onOpenChange={(open) => !open && setItemParaExcluir(null)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-rose-500">
              <AlertCircle className="h-5 w-5" />
              <AlertDialogTitle className="text-base font-bold text-slate-100">
                Confirmar Exclusão de Cliente
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-400">
              Deseja realmente remover o cliente{' '}
              <strong className="text-slate-200">"{itemParaExcluir?.nome}"</strong>? Esta ação
              removerá os dados do cadastro no banco de dados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              Excluir Cliente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
