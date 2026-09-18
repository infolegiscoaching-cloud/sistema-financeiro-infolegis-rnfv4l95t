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
} from 'lucide-react'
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
import { useToast } from '@/hooks/use-toast'
import { clientesService } from '@/services/clientes'
import type { Cliente, TipoCliente, ClienteSocio } from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'
import { consultarCnpjPublico, formatarCnpj, limparCnpj, validarCnpj } from '@/services/cnpj'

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
  const [endereco, setEndereco] = useState('')
  const [observacao, setObservacao] = useState('')

  // Formulário - Dados Avançados da Receita Federal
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

  // Estado da Busca Automática de CNPJ
  const [buscandoCnpj, setBuscandoCnpj] = useState(false)
  const [cnpjBuscadoComSucesso, setCnpjBuscadoComSucesso] = useState(false)
  const [fonteUtilizada, setFonteUtilizada] = useState<string | null>(null)
  const [avisoSituacao, setAvisoSituacao] = useState<{
    tipo: 'alerta' | 'sucesso' | 'erro'
    texto: string
  } | null>(null)
  const [mostrarSecaoReceita, setMostrarSecaoReceita] = useState(true)

  // Modal para visualizar sócios/detalhes
  const [clienteDetalhes, setClienteDetalhes] = useState<Cliente | null>(null)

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
    const raw = e.target.value.replace(/\D/g, '')
    setCnpjBuscadoComSucesso(false)
    setAvisoSituacao(null)
    setCnpj(formatarCnpj(raw))
  }

  // Formatador de telefone brasileiro
  const handleTelefoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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

  // Formatador de CEP
  const handleCepChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 8)
    if (raw.length > 5) {
      setCep(raw.replace(/^(\d{5})(\d{1,3})$/, '$1-$2'))
    } else {
      setCep(raw)
    }
  }

  /**
   * Busca automática dos dados da empresa na Receita Federal via CNPJ.
   * Funciona APENAS para os campos de empresa, NUNCA alterando o campo CPF.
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

        // 1. Preencher campos principais se encontrados
        // IMPORTANTE: Razão social alimenta APENAS a empresa (nome); NUNCA toca em nomeSocio
        if (d.razaoSocial) setNome(d.razaoSocial)
        if (d.nomeFantasia) setNomeFantasia(d.nomeFantasia)
        if (d.telefone && !telefone) setTelefone(d.telefone)
        if (d.email && !email) setEmail(d.email)
        if (d.enderecoCompleto) setEndereco(d.enderecoCompleto)
        if (d.municipio) setCidade(d.municipio)
        if (d.uf) setEstado(d.uf)
        if (d.cep) setCep(d.cep)

        // 2. Preencher dados específicos da Receita
        setSituacaoCadastral(d.situacaoCadastral || '')
        setDataSituacaoCadastral(d.dataSituacaoCadastral || '')
        setCnaePrincipalCodigo(d.cnaePrincipalCodigo || '')
        setCnaePrincipalDescricao(d.cnaePrincipalDescricao || '')
        setNaturezaJuridica(d.naturezaJuridica || '')
        setPorte(d.porte || '')
        setQuadroSocios(d.quadroSocios || [])
        // O primeiro sócio do QSA alimenta APENAS nomeSocio como sugestão (se ainda vazio), sem vínculo reativo com a razão social
        if (d.quadroSocios && d.quadroSocios.length > 0 && !nomeSocio.trim()) {
          setNomeSocio(d.quadroSocios[0].nome || '')
        }
        setDataAbertura(d.dataAbertura || '')
        setCapitalSocial(d.capitalSocial)

        setCnpjBuscadoComSucesso(true)
        setFonteUtilizada(
          d.fonteUtilizada === 'brasilapi' ? 'BrasilAPI (Federal)' : 'ReceitaWS (Receita Federal)',
        )
        setMostrarSecaoReceita(true)

        // 3. Checar situação cadastral
        if (!d.situacaoAtiva) {
          const sitUpper = d.situacaoCadastral.toUpperCase()
          setAvisoSituacao({
            tipo: 'alerta',
            texto: `Atenção: Situação cadastral na Receita é ${sitUpper}. O cadastro pode ser concluído normalmente, mas verifique a regularidade da empresa.`,
          })
          toast({
            title: `Atenção: Situação ${sitUpper}`,
            description: `Empresa com situação cadastral diferente de Ativa na Receita Federal (${sitUpper}). Dados preenchidos para revisão.`,
          })
        } else {
          setAvisoSituacao({
            tipo: 'sucesso',
            texto: `Empresa ATIVA na Receita Federal. ${d.quadroSocios.length > 0 ? `${d.quadroSocios.length} sócio(s) localizado(s).` : ''}`,
          })
          toast({
            title: 'Dados preenchidos automaticamente!',
            description:
              'Razão social, endereço, CNAE e sócios obtidos com sucesso. Revise antes de salvar.',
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

  // Ao sair do campo CNPJ (blur), dispara busca automática se tiver 14 dígitos e for PJ
  const handleCnpjBlur = () => {
    if (tipo === 'pj') {
      const digitos = limparCnpj(cnpj)
      if (digitos.length === 14 && !cnpjBuscadoComSucesso && !buscandoCnpj) {
        executarBuscaCnpj(cnpj)
      }
    }
  }

  // Abrir modal para novo cadastro
  const handleNovo = () => {
    setItemEmEdicao(null)
    setNome('')
    setNomeSocio('')
    setTipo('pj')
    setCpf('')
    setCnpj('')
    setTelefone('')
    setEmail('')
    setEndereco('')
    setObservacao('')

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

    setCnpjBuscadoComSucesso(false)
    setFonteUtilizada(null)
    setAvisoSituacao(null)
    setMostrarSecaoReceita(true)
    setModalAberto(true)
  }

  // Abrir modal para editar
  const handleEditar = (item: Cliente) => {
    setItemEmEdicao(item)
    setNome(item.nome || '')
    // Nome do sócio desvinculado e independente da razão social:
    // Carrega o campo próprio ou fallback do primeiro sócio do quadro societário se houver
    const socioInicial =
      item.nome_socio || (item.quadro_socios && item.quadro_socios[0]?.nome) || ''
    setNomeSocio(socioInicial)

    // Carregar CPF e CNPJ de forma totalmente independente
    // Se os campos dedicados estiverem preenchidos, usa-os diretamente;
    // Caso contrário, faz fallback inteligente do cpf_cnpj legado com base no tamanho/tipo
    let valorCpf = item.cpf || ''
    let valorCnpj = item.cnpj || ''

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

    // O tipo do cliente é preservado do cadastro ou inferido pelo documento
    const tipoDefinido = item.tipo || (valorCnpj ? 'pj' : valorCpf ? 'pf' : 'pj')

    setTipo(tipoDefinido)
    setCpf(valorCpf)
    setCnpj(valorCnpj)
    setTelefone(item.telefone || '')
    setEmail(item.email || '')
    setEndereco(item.endereco || '')
    setObservacao(item.observacao || '')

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

    setCnpjBuscadoComSucesso(false)
    setFonteUtilizada(null)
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
    if (!nome.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Por favor, informe o nome ou a razão social do cliente.',
        variant: 'destructive',
      })
      return
    }

    // Regra de negócio mandatória:
    // O tipo do cliente (empresa ou pessoa física) deve ser definido pelo documento preenchido,
    // e não pela aba que está aberta na hora de salvar.
    // Se o cliente tem CNPJ preenchido, é sempre PJ (empresa).
    // Se tem CPF preenchido e não tem CNPJ, é sempre PF (pessoa física).
    // Se tiver ambos ou nenhum, preserva a natureza original do cadastro se já for PJ/PF,
    // ou usa a aba selecionada se nenhum documento foi informado.
    const cnpjLimpo = cnpj.replace(/\D/g, '')
    const cpfLimpo = cpf.replace(/\D/g, '')

    let tipoFinal: TipoCliente = tipo
    if (cnpjLimpo.length === 14 && (!cpfLimpo || cpfLimpo.length < 11)) {
      tipoFinal = 'pj'
    } else if (cpfLimpo.length === 11 && (!cnpjLimpo || cnpjLimpo.length < 14)) {
      tipoFinal = 'pf'
    } else if (itemEmEdicao?.tipo) {
      // Se já era cadastrado como empresa com CNPJ, continua sendo empresa
      if (
        itemEmEdicao.tipo === 'pj' &&
        (cnpjLimpo.length === 14 ||
          itemEmEdicao.cnpj ||
          itemEmEdicao.cpf_cnpj?.replace(/\D/g, '').length === 14)
      ) {
        tipoFinal = 'pj'
      } else {
        tipoFinal = itemEmEdicao.tipo
      }
    } else if (cnpjLimpo.length === 14) {
      tipoFinal = 'pj'
    } else if (cpfLimpo.length === 11) {
      tipoFinal = 'pf'
    }

    // Ao cadastrar empresa, CNPJ fica no campo da empresa e CPF fica vazio.
    // Ao cadastrar pessoa física, CPF fica no campo da pessoa física e CNPJ fica vazio.
    const cnpjParaSalvar = tipoFinal === 'pj' ? cnpj.trim() || undefined : undefined
    const cpfParaSalvar = tipoFinal === 'pf' ? cpf.trim() || undefined : undefined
    const cpfCnpjParaSalvar = (tipoFinal === 'pj' ? cnpjParaSalvar : cpfParaSalvar) || undefined

    setSalvando(true)
    try {
      const payload = {
        nome: nome.trim(), // Razão social da PJ ou Nome da PF
        tipo: tipoFinal,
        nome_socio: tipoFinal === 'pj' ? nomeSocio.trim() || undefined : undefined,
        cpf: cpfParaSalvar || '',
        cnpj: cnpjParaSalvar || '',
        cpf_cnpj: cpfCnpjParaSalvar || '',
        telefone: telefone.trim() || undefined,
        email: email.trim() || undefined,
        endereco: endereco.trim() || undefined,
        observacao: observacao.trim() || undefined,
        cidade: cidade.trim() || undefined,
        estado: estado.trim() || undefined,
        cep: cep.trim() || undefined,
        nome_fantasia: tipoFinal === 'pj' ? nomeFantasia.trim() || undefined : undefined,
        situacao_cadastral: tipoFinal === 'pj' ? situacaoCadastral.trim() || undefined : undefined,
        data_situacao_cadastral:
          tipoFinal === 'pj' ? dataSituacaoCadastral.trim() || undefined : undefined,
        cnae_principal_codigo:
          tipoFinal === 'pj' ? cnaePrincipalCodigo.trim() || undefined : undefined,
        cnae_principal_descricao:
          tipoFinal === 'pj' ? cnaePrincipalDescricao.trim() || undefined : undefined,
        natureza_juridica: tipoFinal === 'pj' ? naturezaJuridica.trim() || undefined : undefined,
        porte: tipoFinal === 'pj' ? porte.trim() || undefined : undefined,
        quadro_socios: tipoFinal === 'pj' && quadroSocios.length > 0 ? quadroSocios : undefined,
        data_abertura: tipoFinal === 'pj' ? dataAbertura.trim() || undefined : undefined,
        capital_social:
          tipoFinal === 'pj' && capitalSocial !== undefined && !isNaN(capitalSocial)
            ? capitalSocial
            : undefined,
      }

      if (itemEmEdicao) {
        await clientesService.atualizar(itemEmEdicao.id, payload)
        toast({
          title: 'Cliente atualizado!',
          description: `Os dados do cliente foram alterados com sucesso como ${tipoFinal === 'pj' ? 'Empresa (PJ)' : 'Pessoa Física (PF)'}.`,
        })
      } else {
        await clientesService.criar(payload)
        toast({
          title: 'Cliente cadastrado!',
          description: `Novo cadastro salvo com sucesso como ${tipoFinal === 'pj' ? 'Empresa (PJ)' : 'Pessoa Física (PF)'}.`,
        })
      }

      setModalAberto(false)
      await carregarClientes()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar cliente',
        description: error?.message || 'Falha ao salvar informações no banco de dados.',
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
        <Button
          onClick={handleNovo}
          className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
        >
          <Plus className="h-4 w-4 mr-2" />
          Novo Cliente / Empresa
        </Button>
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
                        <div className="font-semibold text-slate-900 text-xs sm:text-sm leading-snug">
                          {c.nome}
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
                        ) : c.cidade || c.estado ? (
                          <span className="text-slate-600 text-[11px]">
                            {[c.cidade, c.estado].filter(Boolean).join(' - ')}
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

      {/* MODAL CRIAR / EDITAR CLIENTE */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="sm:max-w-2xl bg-white border-[#E5E9F0] max-h-[92vh] overflow-y-auto">
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Users className="h-5 w-5 text-[#0F4C81]" />
                {itemEmEdicao ? 'Editar Cliente / Empresa' : 'Cadastrar Novo Cliente / Empresa'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                {tipo === 'pj'
                  ? 'Informe o CNPJ para preencher automaticamente os dados cadastrais da empresa na Receita Federal. Todos os campos podem ser revisados e ajustados.'
                  : 'Preencha os dados cadastrais do cliente pessoa física.'}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Seletor Tipo (Pessoa Física ou Empresa) */}
              <div className="space-y-1.5">
                <Label htmlFor="tipo" className="text-xs font-semibold text-slate-700">
                  Tipo de Cadastro *
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTipo('pj')
                      setAvisoSituacao(null)
                    }}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      tipo === 'pj'
                        ? 'bg-[#0F4C81] text-white border-[#0F4C81] shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-[#E5E9F0] hover:bg-slate-100'
                    }`}
                  >
                    <Building className="h-4 w-4" />
                    Empresa (Pessoa Jurídica)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTipo('pf')
                      setAvisoSituacao(null)
                    }}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      tipo === 'pf'
                        ? 'bg-[#0F4C81] text-white border-[#0F4C81] shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-[#E5E9F0] hover:bg-slate-100'
                    }`}
                  >
                    <User className="h-4 w-4" />
                    Pessoa Física
                  </button>
                </div>
              </div>

              {/* SEÇÃO CNPJ COM BUSCA AUTOMÁTICA (se for PJ) */}
              {tipo === 'pj' ? (
                <div className="p-3.5 bg-gradient-to-r from-[#0F4C81]/5 to-[#00A3A1]/5 border border-[#0F4C81]/20 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="cpfCnpj"
                      className="text-xs font-bold text-[#0F4C81] flex items-center gap-1.5"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#00A3A1]" />
                      Consulta Automática de CNPJ (Receita Federal)
                    </Label>
                    {fonteUtilizada && (
                      <span className="text-[10px] text-slate-500 font-medium">
                        Fonte: <strong className="text-slate-700">{fonteUtilizada}</strong>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Input
                        id="campoCnpj"
                        name="campoCnpj"
                        placeholder="00.000.000/0000-00"
                        value={cnpj}
                        onChange={handleCnpjChange}
                        onBlur={handleCnpjBlur}
                        className="bg-white border-[#E5E9F0] font-mono text-xs h-9 tracking-wider"
                      />
                      {cnpjBuscadoComSucesso && (
                        <CheckCircle2 className="absolute right-2.5 top-2.5 h-4 w-4 text-emerald-600" />
                      )}
                    </div>

                    <Button
                      type="button"
                      onClick={() => executarBuscaCnpj()}
                      disabled={buscandoCnpj || limparCnpj(cnpj).length < 14}
                      className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9 px-3.5 shrink-0 shadow-xs"
                    >
                      {buscandoCnpj ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                          Consultando...
                        </>
                      ) : (
                        <>
                          <Search className="h-3.5 w-3.5 mr-1.5" />
                          Buscar dados
                        </>
                      )}
                    </Button>
                  </div>

                  {/* Avisos de Situação Cadastral ou Erro */}
                  {avisoSituacao && (
                    <div
                      className={`p-2.5 rounded-lg text-xs flex items-start gap-2 border ${
                        avisoSituacao.tipo === 'sucesso'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : avisoSituacao.tipo === 'alerta'
                            ? 'bg-amber-50 border-amber-200 text-amber-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                      }`}
                    >
                      {avisoSituacao.tipo === 'sucesso' && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      )}
                      {avisoSituacao.tipo === 'alerta' && (
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      {avisoSituacao.tipo === 'erro' && (
                        <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 leading-relaxed">
                        <span>{avisoSituacao.texto}</span>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-500">
                    Ao digitar os 14 dígitos ou clicar em "Buscar dados", o sistema busca razão
                    social, fantasia, endereço completo, CNAE e sócios. Você pode ajustar qualquer
                    campo manualmente.
                  </p>
                </div>
              ) : (
                /* Campo CPF quando for Pessoa Física */
                <div className="space-y-1.5">
                  <Label htmlFor="campoCpf" className="text-xs font-semibold text-slate-700">
                    CPF (Pessoa Física)
                  </Label>
                  <Input
                    id="campoCpf"
                    name="campoCpf"
                    placeholder="000.000.000-00"
                    value={cpf}
                    onChange={handleCpfChange}
                    className="bg-slate-50 border-[#E5E9F0] font-mono text-xs h-9 tracking-wider"
                  />
                </div>
              )}

              {/* Razão Social / Nome e Nome Fantasia / Nome do Sócio */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="nome" className="text-xs font-semibold text-slate-700">
                    {tipo === 'pj' ? 'Razão Social da Empresa *' : 'Nome Completo *'}
                  </Label>
                  <Input
                    id="nome"
                    placeholder={
                      tipo === 'pj'
                        ? 'Ex.: ACME Soluções Contábeis Ltda'
                        : 'Ex.: João da Silva Pereira'
                    }
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="bg-slate-50 border-[#E5E9F0]"
                    required
                  />
                  {tipo === 'pj' && (
                    <p className="text-[10px] text-slate-400">
                      Nome oficial da pessoa jurídica (empresa). Independente do nome do sócio.
                    </p>
                  )}
                </div>

                {tipo === 'pj' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="nomeSocio" className="text-xs font-semibold text-slate-700">
                        Nome do Sócio / Representante Legal
                      </Label>
                      <span className="text-[10px] text-slate-400 font-normal">Independente</span>
                    </div>
                    <Input
                      id="nomeSocio"
                      placeholder="Ex.: Carlos Alberto Ferreira"
                      value={nomeSocio}
                      onChange={(e) => setNomeSocio(e.target.value)}
                      className="bg-slate-50 border-[#E5E9F0]"
                    />
                    <p className="text-[10px] text-slate-400">
                      Campo individual e desvinculado: alterar o sócio NUNCA altera a razão social
                      da empresa.
                    </p>
                  </div>
                )}

                {tipo === 'pf' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="telefone" className="text-xs font-semibold text-slate-700">
                      Telefone / Celular
                    </Label>
                    <Input
                      id="telefone"
                      placeholder="(00) 00000-0000"
                      value={telefone}
                      onChange={handleTelefoneChange}
                      className="bg-slate-50 border-[#E5E9F0]"
                    />
                  </div>
                )}
              </div>

              {tipo === 'pj' && (
                <div className="space-y-1.5">
                  <Label htmlFor="nomeFantasia" className="text-xs font-semibold text-slate-700">
                    Nome Fantasia
                  </Label>
                  <Input
                    id="nomeFantasia"
                    placeholder="Ex.: ACME Contabilidade"
                    value={nomeFantasia}
                    onChange={(e) => setNomeFantasia(e.target.value)}
                    className="bg-slate-50 border-[#E5E9F0]"
                  />
                </div>
              )}

              {/* Contatos (Telefone e E-mail) para PJ */}
              {tipo === 'pj' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="telefone" className="text-xs font-semibold text-slate-700">
                      Telefone / Celular
                    </Label>
                    <Input
                      id="telefone"
                      placeholder="(00) 00000-0000"
                      value={telefone}
                      onChange={handleTelefoneChange}
                      className="bg-slate-50 border-[#E5E9F0]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-xs font-semibold text-slate-700">
                      E-mail de Contato
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="contato@empresa.com.br"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="bg-slate-50 border-[#E5E9F0]"
                    />
                  </div>
                </div>
              )}

              {/* E-mail para PF */}
              {tipo === 'pf' && (
                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs font-semibold text-slate-700">
                    E-mail de Contato
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="contato@cliente.com.br"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="bg-slate-50 border-[#E5E9F0]"
                  />
                </div>
              )}

              {/* Endereço Completo */}
              <div className="space-y-1.5">
                <Label htmlFor="endereco" className="text-xs font-semibold text-slate-700">
                  Endereço Completo (Logradouro, Número, Complemento, Bairro)
                </Label>
                <Input
                  id="endereco"
                  placeholder="Ex.: Rua das Flores, nº 100, Sala 302, Centro"
                  value={endereco}
                  onChange={(e) => setEndereco(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0]"
                />
              </div>

              {/* Grid Cidade, Estado e CEP */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cidade" className="text-xs font-semibold text-slate-700">
                    Cidade / Município
                  </Label>
                  <Input
                    id="cidade"
                    placeholder="Brasília"
                    value={cidade}
                    onChange={(e) => setCidade(e.target.value)}
                    className="bg-slate-50 border-[#E5E9F0]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="estado" className="text-xs font-semibold text-slate-700">
                    Estado (UF)
                  </Label>
                  <Input
                    id="estado"
                    placeholder="DF"
                    maxLength={2}
                    value={estado}
                    onChange={(e) => setEstado(e.target.value.toUpperCase())}
                    className="bg-slate-50 border-[#E5E9F0] uppercase"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cep" className="text-xs font-semibold text-slate-700">
                    CEP
                  </Label>
                  <Input
                    id="cep"
                    placeholder="00000-000"
                    value={cep}
                    onChange={handleCepChange}
                    className="bg-slate-50 border-[#E5E9F0]"
                  />
                </div>
              </div>

              {/* SEÇÃO EXPANSÍVEL: DADOS DA RECEITA FEDERAL & QUADRO DE SÓCIOS */}
              {tipo === 'pj' && (
                <div className="border border-[#E5E9F0] rounded-xl overflow-hidden bg-white">
                  <button
                    type="button"
                    onClick={() => setMostrarSecaoReceita(!mostrarSecaoReceita)}
                    className="w-full flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 text-left transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-[#0F4C81]" />
                      <span className="font-semibold text-slate-800 text-xs">
                        Dados Oficiais da Receita Federal & Quadro de Sócios (QSA)
                      </span>
                      {situacaoCadastral && (
                        <Badge
                          variant="outline"
                          className={
                            situacaoCadastral.toUpperCase().includes('ATIVA')
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]'
                              : 'bg-amber-50 text-amber-700 border-amber-200 text-[10px]'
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
                    <div className="p-3.5 space-y-3.5 border-t border-[#E5E9F0] bg-slate-50/40">
                      {/* Situação Cadastral + Porte */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <Label
                            htmlFor="situacaoCadastral"
                            className="text-[11px] font-medium text-slate-600"
                          >
                            Situação Cadastral
                          </Label>
                          <Input
                            id="situacaoCadastral"
                            placeholder="ATIVA / BAIXADA / SUSPENSA"
                            value={situacaoCadastral}
                            onChange={(e) => setSituacaoCadastral(e.target.value)}
                            className="bg-white border-[#E5E9F0] text-xs h-8"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="dataSituacaoCadastral"
                            className="text-[11px] font-medium text-slate-600"
                          >
                            Data da Situação
                          </Label>
                          <Input
                            id="dataSituacaoCadastral"
                            placeholder="DD/MM/AAAA"
                            value={dataSituacaoCadastral}
                            onChange={(e) => setDataSituacaoCadastral(e.target.value)}
                            className="bg-white border-[#E5E9F0] text-xs h-8"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label htmlFor="porte" className="text-[11px] font-medium text-slate-600">
                            Porte da Empresa
                          </Label>
                          <Input
                            id="porte"
                            placeholder="ME / EPP / DEMAIS"
                            value={porte}
                            onChange={(e) => setPorte(e.target.value)}
                            className="bg-white border-[#E5E9F0] text-xs h-8"
                          />
                        </div>
                      </div>

                      {/* Natureza Jurídica */}
                      <div className="space-y-1">
                        <Label
                          htmlFor="naturezaJuridica"
                          className="text-[11px] font-medium text-slate-600"
                        >
                          Natureza Jurídica
                        </Label>
                        <Input
                          id="naturezaJuridica"
                          placeholder="Ex.: 206-2 - Sociedade Empresária Limitada"
                          value={naturezaJuridica}
                          onChange={(e) => setNaturezaJuridica(e.target.value)}
                          className="bg-white border-[#E5E9F0] text-xs h-8"
                        />
                      </div>

                      {/* CNAE Principal */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <Label
                            htmlFor="cnaeCodigo"
                            className="text-[11px] font-medium text-slate-600"
                          >
                            Código CNAE
                          </Label>
                          <Input
                            id="cnaeCodigo"
                            placeholder="Ex.: 6920-6/01"
                            value={cnaePrincipalCodigo}
                            onChange={(e) => setCnaePrincipalCodigo(e.target.value)}
                            className="bg-white border-[#E5E9F0] text-xs h-8 font-mono"
                          />
                        </div>

                        <div className="sm:col-span-2 space-y-1">
                          <Label
                            htmlFor="cnaeDesc"
                            className="text-[11px] font-medium text-slate-600"
                          >
                            Atividade Econômica Principal (CNAE)
                          </Label>
                          <Input
                            id="cnaeDesc"
                            placeholder="Descrição da atividade..."
                            value={cnaePrincipalDescricao}
                            onChange={(e) => setCnaePrincipalDescricao(e.target.value)}
                            className="bg-white border-[#E5E9F0] text-xs h-8"
                          />
                        </div>
                      </div>

                      {/* Data de Abertura & Capital Social */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label
                            htmlFor="dataAbertura"
                            className="text-[11px] font-medium text-slate-600"
                          >
                            Data de Início de Atividade (Abertura)
                          </Label>
                          <Input
                            id="dataAbertura"
                            placeholder="DD/MM/AAAA"
                            value={dataAbertura}
                            onChange={(e) => setDataAbertura(e.target.value)}
                            className="bg-white border-[#E5E9F0] text-xs h-8"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="capitalSocial"
                            className="text-[11px] font-medium text-slate-600"
                          >
                            Capital Social (R$)
                          </Label>
                          <Input
                            id="capitalSocial"
                            type="number"
                            step="0.01"
                            placeholder="0.00"
                            value={capitalSocial !== undefined ? capitalSocial : ''}
                            onChange={(e) =>
                              setCapitalSocial(
                                e.target.value ? parseFloat(e.target.value) : undefined,
                              )
                            }
                            className="bg-white border-[#E5E9F0] text-xs h-8 font-mono"
                          />
                        </div>
                      </div>

                      {/* Quadro de Sócios e Administradores (QSA) */}
                      <div className="space-y-1.5 pt-1">
                        <Label className="text-[11px] font-semibold text-slate-700 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Share2 className="h-3 w-3 text-[#0F4C81]" />
                            Quadro de Sócios e Administradores (QSA)
                          </span>
                          <span className="text-[10px] text-slate-400 font-normal">
                            {quadroSocios.length} sócio(s) cadastrado(s)
                          </span>
                        </Label>

                        {quadroSocios.length === 0 ? (
                          <div className="p-3 bg-white border border-dashed border-slate-200 rounded-lg text-center text-slate-400 text-[11px]">
                            Nenhum sócio informado ou obtido na consulta. Você pode buscar pelo CNPJ
                            para carregar o quadro societário automaticamente.
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                            {quadroSocios.map((s, idx) => (
                              <div
                                key={idx}
                                className="p-2.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between gap-2 shadow-2xs"
                              >
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-slate-800 text-[11px] flex items-center gap-1.5">
                                    <User className="h-3 w-3 text-slate-400 shrink-0" />
                                    {s.nome}
                                  </div>
                                  <div className="text-[10px] text-slate-500 flex items-center gap-2">
                                    {s.qualificacao && (
                                      <span className="text-[#0F4C81] font-medium">
                                        {s.qualificacao}
                                      </span>
                                    )}
                                    {s.faixa_etaria && <span>Faixa: {s.faixa_etaria}</span>}
                                    {s.pais && <span>País: {s.pais}</span>}
                                  </div>
                                </div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() =>
                                    setQuadroSocios(quadroSocios.filter((_, i) => i !== idx))
                                  }
                                  className="h-6 w-6 text-slate-400 hover:text-rose-600 rounded shrink-0"
                                  title="Remover sócio"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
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
                <Label htmlFor="observacao" className="text-xs font-semibold text-slate-700">
                  Observações Internas
                </Label>
                <Textarea
                  id="observacao"
                  rows={2}
                  placeholder="Anotações comerciais, detalhes do contrato, histórico..."
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0] text-xs resize-none"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalAberto(false)}
                className="text-xs border-[#E5E9F0]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvando || buscandoCnpj}
                className="text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white"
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
        </DialogContent>
      </Dialog>

      {/* MODAL DETALHES CADASTRAIS / QUADRO DE SÓCIOS */}
      <Dialog open={!!clienteDetalhes} onOpenChange={(open) => !open && setClienteDetalhes(null)}>
        <DialogContent className="sm:max-w-xl bg-white border-[#E5E9F0] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-2 text-[#0F4C81]">
              <Building className="h-5 w-5" />
              <DialogTitle className="text-base font-bold text-slate-800">
                Ficha Cadastral da Empresa
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-slate-500">
              Dados detalhados consultados junto à Receita Federal e quadro de sócios.
            </DialogDescription>
          </DialogHeader>

          {clienteDetalhes && (
            <div className="space-y-4 py-2 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
                <div className="text-sm font-bold text-slate-900">{clienteDetalhes.nome}</div>
                {clienteDetalhes.nome_fantasia && (
                  <div className="text-xs text-[#00A3A1] font-semibold">
                    Fantasia: {clienteDetalhes.nome_fantasia}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px] text-slate-600">
                  <span>
                    CNPJ: {clienteDetalhes.cnpj || clienteDetalhes.cpf_cnpj || 'Não informado'}
                  </span>
                  {clienteDetalhes.situacao_cadastral && (
                    <Badge
                      variant="outline"
                      className={
                        clienteDetalhes.situacao_cadastral.toUpperCase().includes('ATIVA')
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]'
                          : 'bg-amber-50 text-amber-700 border-amber-200 text-[10px]'
                      }
                    >
                      {clienteDetalhes.situacao_cadastral}
                    </Badge>
                  )}
                  {clienteDetalhes.porte && (
                    <Badge variant="outline" className="text-[10px]">
                      Porte: {clienteDetalhes.porte}
                    </Badge>
                  )}
                </div>
              </div>

              {/* Detalhes Fiscais */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-700">
                {clienteDetalhes.cnae_principal_descricao && (
                  <div className="sm:col-span-2 p-2.5 bg-white border border-slate-200 rounded-lg">
                    <span className="font-semibold text-slate-500 text-[11px] block">
                      Atividade Econômica Principal (CNAE):
                    </span>
                    <span className="text-slate-800 font-medium">
                      {clienteDetalhes.cnae_principal_codigo
                        ? `${clienteDetalhes.cnae_principal_codigo} - `
                        : ''}
                      {clienteDetalhes.cnae_principal_descricao}
                    </span>
                  </div>
                )}

                {clienteDetalhes.natureza_juridica && (
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                    <span className="font-semibold text-slate-500 text-[11px] block">
                      Natureza Jurídica:
                    </span>
                    <span className="text-slate-800">{clienteDetalhes.natureza_juridica}</span>
                  </div>
                )}

                {clienteDetalhes.data_abertura && (
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                    <span className="font-semibold text-slate-500 text-[11px] block">
                      Data de Abertura:
                    </span>
                    <span className="text-slate-800">{clienteDetalhes.data_abertura}</span>
                  </div>
                )}

                {clienteDetalhes.endereco && (
                  <div className="sm:col-span-2 p-2.5 bg-white border border-slate-200 rounded-lg">
                    <span className="font-semibold text-slate-500 text-[11px] block">
                      Endereço Cadastrado:
                    </span>
                    <span className="text-slate-800">{clienteDetalhes.endereco}</span>
                  </div>
                )}
              </div>

              {/* Quadro Societário */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 text-xs">
                  <Share2 className="h-3.5 w-3.5 text-[#0F4C81]" />
                  Quadro de Sócios e Administradores (QSA)
                </div>

                {!clienteDetalhes.quadro_socios || clienteDetalhes.quadro_socios.length === 0 ? (
                  <div className="p-3 bg-slate-50 rounded-lg text-slate-500 text-center">
                    Nenhum sócio registrado nesta ficha.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {clienteDetalhes.quadro_socios.map((socio, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 bg-slate-50/80 border border-slate-200 rounded-lg flex items-center justify-between"
                      >
                        <div className="space-y-0.5">
                          <div className="font-semibold text-slate-900 text-xs">{socio.nome}</div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                            {socio.qualificacao && (
                              <span className="text-[#0F4C81] font-medium">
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
              className="text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white"
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CONFIRMAÇÃO DE EXCLUSÃO */}
      <AlertDialog
        open={!!itemParaExcluir}
        onOpenChange={(open) => !open && setItemParaExcluir(null)}
      >
        <AlertDialogContent className="bg-white border-[#E5E9F0]">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-rose-600">
              <AlertCircle className="h-5 w-5" />
              <AlertDialogTitle className="text-base font-bold text-slate-800">
                Confirmar Exclusão de Cliente
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-500">
              Deseja realmente remover o cliente{' '}
              <strong className="text-slate-700">"{itemParaExcluir?.nome}"</strong>? Esta ação
              removerá os dados do cadastro no banco de dados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#E5E9F0]">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white"
            >
              Excluir Cliente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
