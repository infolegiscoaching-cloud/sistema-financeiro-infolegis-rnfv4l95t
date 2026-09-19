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
 * O botão "Buscar CNPJ" deve atualizar e substituir os dados da empresa mesmo se já estiverem
 * preenchidos: razão social (nome), nome fantasia, situação cadastral, data da situação,
 * endereço comercial, cidade, UF, CEP, CNAE (código e descrição), natureza jurídica,
 * porte, data de abertura, capital social e QSA (quadro de sócios).
 *
 * PRESERVAÇÕES INEGOCIÁVEIS:
 * 1. NUNCA substituir CPF e CNPJ já gravados ou informados.
 * 2. Bloco PF / Sócio 100% INTACTO: nomeSocio, cpf, enderecoSocio, cidadeSocio, estadoSocio, cepSocio
 *    permanecem rigorosamente com os valores que estavam no formulário.
 * 3. Telefone e email: substitui se a Receita trouxer novos dados válidos, ou mantém o que já existia
 *    se a Receita não informar contato comercial.
 * 4. Observações internas: permanecem 100% intactas.
 */
export function mesclarDadosConsultaCnpj(
  formAtual: EstadoFormularioCliente,
  dados: DadosConsultaCnpj,
  _opcoes?: { isEdicao?: boolean },
): EstadoFormularioCliente {
  return {
    ...formAtual,
    // 1. Dados da empresa PJ: substituídos pelos dados oficiais da consulta
    nome: dados.razaoSocial || formAtual.nome,
    nomeFantasia: dados.nomeFantasia || '',
    situacaoCadastral: dados.situacaoCadastral || formAtual.situacaoCadastral,
    dataSituacaoCadastral: dados.dataSituacaoCadastral || '',
    cnaePrincipalCodigo: dados.cnaePrincipalCodigo || '',
    cnaePrincipalDescricao: dados.cnaePrincipalDescricao || '',
    naturezaJuridica: dados.naturezaJuridica || '',
    porte: dados.porte || '',
    dataAbertura: dados.dataAbertura || '',
    capitalSocial:
      dados.capitalSocial !== undefined ? dados.capitalSocial : formAtual.capitalSocial,
    endereco: dados.enderecoCompleto || formAtual.endereco,
    cidade: dados.municipio || formAtual.cidade,
    estado: dados.uf || formAtual.estado,
    cep: dados.cep || formAtual.cep,
    quadroSocios:
      dados.quadroSocios && dados.quadroSocios.length > 0
        ? dados.quadroSocios
        : formAtual.quadroSocios,
    telefone: dados.telefone || formAtual.telefone,
    email: dados.email || formAtual.email,

    // 2. DOCUMENTOS E BLOCO PF / SÓCIO NUNCA SUBSTITUÍDOS:
    cnpj: formAtual.cnpj, // CNPJ já gravado/digitado mantido intacto
    cpf: formAtual.cpf, // CPF já gravado/digitado mantido intacto
    nomeSocio: formAtual.nomeSocio, // Nome do sócio mantido intacto
    enderecoSocio: formAtual.enderecoSocio, // Endereço residencial do sócio mantido intacto
    cidadeSocio: formAtual.cidadeSocio,
    estadoSocio: formAtual.estadoSocio,
    cepSocio: formAtual.cepSocio,

    // 3. Outros campos
    tipo: formAtual.tipo,
    observacao: formAtual.observacao,
  }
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
