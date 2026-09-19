import type { Cliente, ClienteSocio, TipoCliente } from '@/types/financeiro'
import type { DadosConsultaCnpj } from '@/services/cnpj'

export type CampoClienteRastreavel =
  | 'nome'
  | 'nome_socio'
  | 'cpf'
  | 'cnpj'
  | 'telefone'
  | 'email'
  | 'endereco'
  | 'observacao'
  | 'cidade'
  | 'estado'
  | 'cep'
  | 'endereco_socio'
  | 'cidade_socio'
  | 'estado_socio'
  | 'cep_socio'
  | 'nome_fantasia'
  | 'situacao_cadastral'
  | 'data_situacao_cadastral'
  | 'cnae_principal_codigo'
  | 'cnae_principal_descricao'
  | 'natureza_juridica'
  | 'porte'
  | 'data_abertura'
  | 'capital_social'
  | 'quadro_socios'

export interface EstadoFormularioCliente {
  nome: string
  nomeSocio: string
  tipo: TipoCliente
  cpf: string
  cnpj: string
  telefone: string
  email: string
  endereco: string
  observacao: string
  nomeFantasia: string
  cidade: string
  estado: string
  cep: string
  enderecoSocio: string
  cidadeSocio: string
  estadoSocio: string
  cepSocio: string
  situacaoCadastral: string
  dataSituacaoCadastral: string
  cnaePrincipalCodigo: string
  cnaePrincipalDescricao: string
  naturezaJuridica: string
  porte: string
  quadroSocios: ClienteSocio[]
  dataAbertura: string
  capitalSocial: number | undefined
}

/**
 * Aplica os dados retornados pela consulta da Receita Federal (BrasilAPI / ReceitaWS).
 *
 * REQUISITO MANDATÓRIO:
 * No modo edição (isEdicao = true):
 * "só preencher campos vazios — nunca sobrescreve razão social, nome fantasia,
 * quadro de sócios (QSA), situação cadastral, CNAE, natureza jurídica, porte,
 * data de abertura, capital social nem nenhum dado que o usuário já tenha digitado
 * ou que já esteja gravado no registro".
 *
 * No modo criação (isEdicao = false):
 * preenche todos os dados normalmente vindos da Receita Federal,
 * mantendo o nome do sócio e CPF se o usuário já tiver preenchido.
 */
export function mesclarDadosConsultaCnpj(
  formAtual: EstadoFormularioCliente,
  dados: DadosConsultaCnpj,
  opcoes: { isEdicao: boolean },
): EstadoFormularioCliente {
  const { isEdicao } = opcoes

  // Helper para verificar se um campo está vazio
  const estaVazio = (val: string | undefined | null) => !(val || '').trim()

  if (!isEdicao) {
    // Modo NOVO cadastro: preenche dados obtidos da Receita para a empresa PJ
    // REQUISITOS MANDATÓRIOS:
    // 1. A busca de CNPJ é da empresa e NUNCA preenche automaticamente CPF nem os dados do sócio/PF
    //    (nomeSocio, cpf, enderecoSocio, cidadeSocio, estadoSocio, cepSocio).
    // 2. O quadro de sócios (QSA) continua sendo salvo na empresa em quadroSocios.
    return {
      ...formAtual,
      nome: dados.razaoSocial || formAtual.nome,
      nomeFantasia: dados.nomeFantasia || formAtual.nomeFantasia,
      telefone: dados.telefone && !formAtual.telefone ? dados.telefone : formAtual.telefone,
      email: dados.email && !formAtual.email ? dados.email : formAtual.email,
      endereco:
        dados.enderecoCompleto && !formAtual.endereco ? dados.enderecoCompleto : formAtual.endereco,
      cidade: dados.municipio && !formAtual.cidade ? dados.municipio : formAtual.cidade,
      estado: dados.uf && !formAtual.estado ? dados.uf : formAtual.estado,
      cep: dados.cep && !formAtual.cep ? dados.cep : formAtual.cep,
      situacaoCadastral: dados.situacaoCadastral || formAtual.situacaoCadastral,
      dataSituacaoCadastral: dados.dataSituacaoCadastral || formAtual.dataSituacaoCadastral,
      cnaePrincipalCodigo: dados.cnaePrincipalCodigo || formAtual.cnaePrincipalCodigo,
      cnaePrincipalDescricao: dados.cnaePrincipalDescricao || formAtual.cnaePrincipalDescricao,
      naturezaJuridica: dados.naturezaJuridica || formAtual.naturezaJuridica,
      porte: dados.porte || formAtual.porte,
      quadroSocios:
        dados.quadroSocios && dados.quadroSocios.length > 0
          ? dados.quadroSocios
          : formAtual.quadroSocios,
      // NUNCA preencher nomeSocio nem CPF a partir da busca de CNPJ:
      nomeSocio: formAtual.nomeSocio,
      cpf: formAtual.cpf,
      dataAbertura: dados.dataAbertura || formAtual.dataAbertura,
      capitalSocial:
        dados.capitalSocial !== undefined ? dados.capitalSocial : formAtual.capitalSocial,
      // enderecoSocio, cidadeSocio, estadoSocio, cepSocio NÃO são tocados pela busca de CNPJ
    }
  }

  // Modo EDIÇÃO: SÓ preenche campos vazios da EMPRESA!
  // NUNCA sobrescreve nenhum campo que já possua valor (nem razão social, nem QSA, nem CNAE, nem endereço, etc.)
  // E NUNCA preenche nomeSocio, cpf nem endereço do sócio a partir da consulta de CNPJ!
  const novoForm = { ...formAtual }

  if (estaVazio(novoForm.nome) && dados.razaoSocial) {
    novoForm.nome = dados.razaoSocial
  }
  if (estaVazio(novoForm.nomeFantasia) && dados.nomeFantasia) {
    novoForm.nomeFantasia = dados.nomeFantasia
  }
  if (estaVazio(novoForm.telefone) && dados.telefone) {
    novoForm.telefone = dados.telefone
  }
  if (estaVazio(novoForm.email) && dados.email) {
    novoForm.email = dados.email
  }
  if (estaVazio(novoForm.endereco) && dados.enderecoCompleto) {
    novoForm.endereco = dados.enderecoCompleto
  }
  if (estaVazio(novoForm.cidade) && dados.municipio) {
    novoForm.cidade = dados.municipio
  }
  if (estaVazio(novoForm.estado) && dados.uf) {
    novoForm.estado = dados.uf
  }
  if (estaVazio(novoForm.cep) && dados.cep) {
    novoForm.cep = dados.cep
  }
  if (estaVazio(novoForm.situacaoCadastral) && dados.situacaoCadastral) {
    novoForm.situacaoCadastral = dados.situacaoCadastral
  }
  if (estaVazio(novoForm.dataSituacaoCadastral) && dados.dataSituacaoCadastral) {
    novoForm.dataSituacaoCadastral = dados.dataSituacaoCadastral
  }
  if (estaVazio(novoForm.cnaePrincipalCodigo) && dados.cnaePrincipalCodigo) {
    novoForm.cnaePrincipalCodigo = dados.cnaePrincipalCodigo
  }
  if (estaVazio(novoForm.cnaePrincipalDescricao) && dados.cnaePrincipalDescricao) {
    novoForm.cnaePrincipalDescricao = dados.cnaePrincipalDescricao
  }
  if (estaVazio(novoForm.naturezaJuridica) && dados.naturezaJuridica) {
    novoForm.naturezaJuridica = dados.naturezaJuridica
  }
  if (estaVazio(novoForm.porte) && dados.porte) {
    novoForm.porte = dados.porte
  }
  if (
    (!novoForm.quadroSocios || novoForm.quadroSocios.length === 0) &&
    dados.quadroSocios &&
    dados.quadroSocios.length > 0
  ) {
    novoForm.quadroSocios = dados.quadroSocios
  }
  // nomeSocio, cpf e dados de endereço do sócio NUNCA são preenchidos pela busca de CNPJ
  if (estaVazio(novoForm.dataAbertura) && dados.dataAbertura) {
    novoForm.dataAbertura = dados.dataAbertura
  }
  if (
    (novoForm.capitalSocial === undefined || isNaN(novoForm.capitalSocial)) &&
    dados.capitalSocial !== undefined
  ) {
    novoForm.capitalSocial = dados.capitalSocial
  }

  return novoForm
}

export interface PrepararPayloadEdicaoParams {
  form: EstadoFormularioCliente
  registroOriginal: Cliente | null
  camposTocados: Set<string>
  tipoFinal: TipoCliente
  nomeFinal: string
  socioFinal: string
  cpfFinal: string
  cnpjFinal: string
  cpfCnpjPrincipal: string
}

/**
 * Monta o payload para salvar um cliente no PocketBase.
 *
 * REQUISITO MANDATÓRIO:
 * "Ao salvar, campo vazio no formulário não pode apagar o valor já gravado no cliente,
 * exceto se o usuário limpar o campo de propósito".
 *
 * Ou seja:
 * - Se itemEmEdicao existir (modo edição):
 *   Para cada campo:
 *   - Se o campo está preenchido no formulário -> usa o valor do formulário.
 *   - Se o campo está VAZIO no formulário:
 *     - Se o campo foi "tocado" pelo usuário (o usuário ativamente limpou o campo) -> grava vazio ('').
 *     - Se o campo NÃO foi tocado pelo usuário (ex.: não carregou no formulário ou veio em branco)
 *       E havia valor gravado no registroOriginal -> PRESERVA o valor do registroOriginal!
 * - Se não for edição (modo criação) -> usa os valores do formulário normalmente.
 */
export function prepararPayloadCliente(
  params: PrepararPayloadEdicaoParams,
): Record<string, unknown> {
  const {
    form,
    registroOriginal,
    camposTocados,
    tipoFinal,
    nomeFinal,
    socioFinal,
    cpfFinal,
    cnpjFinal,
    cpfCnpjPrincipal,
  } = params

  if (!registroOriginal) {
    // Modo NOVO cadastro
    return {
      nome: nomeFinal,
      tipo: tipoFinal,
      nome_socio: socioFinal || '',
      cpf: cpfFinal || '',
      cnpj: cnpjFinal || '',
      cpf_cnpj: cpfCnpjPrincipal || '',
      telefone: form.telefone.trim(),
      email: form.email.trim(),
      endereco: form.endereco.trim(),
      observacao: form.observacao.trim(),
      cidade: form.cidade.trim(),
      estado: form.estado.trim(),
      cep: form.cep.trim(),
      endereco_socio: form.enderecoSocio?.trim() || '',
      cidade_socio: form.cidadeSocio?.trim() || '',
      estado_socio: form.estadoSocio?.trim() || '',
      cep_socio: form.cepSocio?.trim() || '',
      nome_fantasia: form.nomeFantasia.trim(),
      situacao_cadastral: form.situacaoCadastral.trim(),
      data_situacao_cadastral: form.dataSituacaoCadastral.trim(),
      cnae_principal_codigo: form.cnaePrincipalCodigo.trim(),
      cnae_principal_descricao: form.cnaePrincipalDescricao.trim(),
      natureza_juridica: form.naturezaJuridica.trim(),
      porte: form.porte.trim(),
      quadro_socios: form.quadroSocios || [],
      data_abertura: form.dataAbertura.trim(),
      capital_social:
        form.capitalSocial !== undefined && !isNaN(form.capitalSocial) ? form.capitalSocial : 0,
    }
  }

  // Modo EDIÇÃO: resolver campo a campo com preservação inteligente
  const resolverCampoTexto = (
    nomeCampo: CampoClienteRastreavel,
    valorForm: string | undefined,
    valorOriginal?: string,
  ): string => {
    const limpo = (valorForm || '').trim()
    if (limpo) {
      return limpo
    }
    // O formulário está vazio neste campo
    // O usuário limpou de propósito?
    if (camposTocados.has(nomeCampo)) {
      // Sim, o usuário limpou o campo ativamente
      return ''
    }
    // Não foi tocado ou não limpou de propósito -> preservar o original se houver
    return valorOriginal || ''
  }

  const telefoneResolvido = resolverCampoTexto('telefone', form.telefone, registroOriginal.telefone)
  const emailResolvido = resolverCampoTexto('email', form.email, registroOriginal.email)
  const enderecoResolvido = resolverCampoTexto('endereco', form.endereco, registroOriginal.endereco)
  const observacaoResolvido = resolverCampoTexto(
    'observacao',
    form.observacao,
    registroOriginal.observacao,
  )
  const cidadeResolvido = resolverCampoTexto('cidade', form.cidade, registroOriginal.cidade)
  const estadoResolvido = resolverCampoTexto('estado', form.estado, registroOriginal.estado)
  const cepResolvido = resolverCampoTexto('cep', form.cep, registroOriginal.cep)

  // Endereço próprio do sócio (independente do endereço da empresa)
  const enderecoSocioResolvido = resolverCampoTexto(
    'endereco_socio',
    form.enderecoSocio,
    registroOriginal.endereco_socio,
  )
  const cidadeSocioResolvido = resolverCampoTexto(
    'cidade_socio',
    form.cidadeSocio,
    registroOriginal.cidade_socio,
  )
  const estadoSocioResolvido = resolverCampoTexto(
    'estado_socio',
    form.estadoSocio,
    registroOriginal.estado_socio,
  )
  const cepSocioResolvido = resolverCampoTexto(
    'cep_socio',
    form.cepSocio,
    registroOriginal.cep_socio,
  )

  const nomeFantasiaResolvido = resolverCampoTexto(
    'nome_fantasia',
    form.nomeFantasia,
    registroOriginal.nome_fantasia,
  )
  const situacaoCadastralResolvido = resolverCampoTexto(
    'situacao_cadastral',
    form.situacaoCadastral,
    registroOriginal.situacao_cadastral,
  )
  const dataSituacaoCadastralResolvido = resolverCampoTexto(
    'data_situacao_cadastral',
    form.dataSituacaoCadastral,
    registroOriginal.data_situacao_cadastral,
  )
  const cnaeCodigoResolvido = resolverCampoTexto(
    'cnae_principal_codigo',
    form.cnaePrincipalCodigo,
    registroOriginal.cnae_principal_codigo,
  )
  const cnaeDescricaoResolvido = resolverCampoTexto(
    'cnae_principal_descricao',
    form.cnaePrincipalDescricao,
    registroOriginal.cnae_principal_descricao,
  )
  const naturezaJuridicaResolvido = resolverCampoTexto(
    'natureza_juridica',
    form.naturezaJuridica,
    registroOriginal.natureza_juridica,
  )
  const porteResolvido = resolverCampoTexto('porte', form.porte, registroOriginal.porte)
  const dataAberturaResolvido = resolverCampoTexto(
    'data_abertura',
    form.dataAbertura,
    registroOriginal.data_abertura,
  )

  // Quadro de sócios:
  // Se form.quadroSocios tem itens -> usa form.quadroSocios
  // Se está vazio:
  // - Se o usuário tocou no quadroSocios (ex.: removeu todos) -> salva vazio []
  // - Se não tocou -> preserva o original se existir
  let quadroSociosResolvido: ClienteSocio[] = []
  if (form.quadroSocios && form.quadroSocios.length > 0) {
    quadroSociosResolvido = form.quadroSocios
  } else if (camposTocados.has('quadro_socios')) {
    quadroSociosResolvido = []
  } else if (
    Array.isArray(registroOriginal.quadro_socios) &&
    registroOriginal.quadro_socios.length > 0
  ) {
    quadroSociosResolvido = registroOriginal.quadro_socios
  }

  // Capital social:
  let capitalSocialResolvido: number = 0
  if (form.capitalSocial !== undefined && !isNaN(form.capitalSocial)) {
    capitalSocialResolvido = form.capitalSocial
  } else if (camposTocados.has('capital_social')) {
    capitalSocialResolvido = 0
  } else if (
    registroOriginal.capital_social !== undefined &&
    !isNaN(registroOriginal.capital_social)
  ) {
    capitalSocialResolvido = registroOriginal.capital_social
  }

  return {
    nome: nomeFinal,
    tipo: tipoFinal,
    nome_socio: socioFinal || '',
    cpf: cpfFinal || '',
    cnpj: cnpjFinal || '',
    cpf_cnpj: cpfCnpjPrincipal || '',
    telefone: telefoneResolvido,
    email: emailResolvido,
    endereco: enderecoResolvido,
    observacao: observacaoResolvido,
    cidade: cidadeResolvido,
    estado: estadoResolvido,
    cep: cepResolvido,
    endereco_socio: enderecoSocioResolvido,
    cidade_socio: cidadeSocioResolvido,
    estado_socio: estadoSocioResolvido,
    cep_socio: cepSocioResolvido,
    nome_fantasia: nomeFantasiaResolvido,
    situacao_cadastral: situacaoCadastralResolvido,
    data_situacao_cadastral: dataSituacaoCadastralResolvido,
    cnae_principal_codigo: cnaeCodigoResolvido,
    cnae_principal_descricao: cnaeDescricaoResolvido,
    natureza_juridica: naturezaJuridicaResolvido,
    porte: porteResolvido,
    quadro_socios: quadroSociosResolvido,
    data_abertura: dataAberturaResolvido,
    capital_social: capitalSocialResolvido,
  }
}
