import { describe, it, expect, vi } from 'vitest'
import {
  gerarHtmlFichaCadastral,
  gerarHtmlTermoBoletos,
  gerarHtmlContratoAssistente,
  gerarHtmlContrato,
  DocumentosMatriculaParams,
  aplicarAssinaturaDigitalEmHtml,
} from './documentosMatricula'

// Mock para evitar chamadas reais de assets de imagem em teste de unidade
vi.mock('./assinaturaCleiton', () => ({
  ASSINATURA_CLEITON_URL: 'mock-assinatura-url',
  getAssinaturaProcessadaDataUrl: vi.fn().mockResolvedValue('data:image/png;base64,mockAssinatura'),
}))

vi.mock('./logoInfolegis', () => ({
  LOGO_INFOLEGIS_URL: 'mock-logo-url',
  getLogoInfolegisProcessadaDataUrl: vi.fn().mockResolvedValue('data:image/png;base64,mockLogo'),
}))

import type { Aluno } from '@/types/financeiro'

const baseAluno = {
  id: 'aluno-1',
  turma: 'turma-1',
  status: 'matriculado',
  collectionId: 'alunos',
  collectionName: 'alunos',
  nome: 'Larissa Carra da Silva',
  cpf: '123.456.789-00',
  telefone: '(67) 99999-8888',
  email: 'larissa@exemplo.com',
  endereco: 'Rua das Flores, 123',
  estado_civil: 'Solteira',
  profissao: 'Estudante',
  data_nascimento: '2004-05-10',
  naturalidade: 'Sidrolândia - MS',
  forma_pagamento: 'parcelado' as const,
  meio_pagamento: 'boleto' as const,
  numero_parcelas: 12,
  valor: 2400,
  valor_matricula: 150,
  matricula_paga: false,
  data_vencimento: '2026-03-10',
  expand: {
    turma: {
      id: 'turma-1',
      nome: 'Turma A',
      tipo: 'turma',
      collectionId: 'turmas',
      collectionName: 'turmas',
      curso: 'Assistente Administrativo',
    },
  },
} as unknown as Aluno

const baseEmitente = {
  id: 'emitente-1',
  razaoSocial: 'INFOLEGIS CURSOS LTDA',
  nomeFantasia: 'INFOLEGIS',
  cnpj: '22.587.394/0001-69',
  endereco: 'Rua Mato Grosso, 199',
  bairro: 'Porto Seguro',
  cidadeUf: 'Sidrolândia – MS',
  cep: '79170-000',
  telefones: '(67) 9855-4802',
  telefone1: '(67) 9855-4802',
  telefone2: '',
  telefoneAtendimento: '6798554802',
  telefoneFinanceiro: '67999329516',
  email: 'infolegis.cursos@gmail.com',
}

describe('documentosMatricula', () => {
  it('Ficha Cadastral: deve utilizar line-height: 1.5 e respiro vertical de assinatura entre 60px e 75px', async () => {
    const params: DocumentosMatriculaParams = {
      aluno: { ...baseAluno, menor_ou_dependente: false },
      emitente: baseEmitente,
    }
    const html = await gerarHtmlFichaCadastral(params)

    // Folha com line-height: 1.5 e sem quebra excessiva
    expect(html).toContain('line-height: 1.5;')
    expect(html).toContain('doc-page-ficha')
    // Respiro aumentado da assinatura
    expect(html).toMatch(/margin-top:\s*(6[0-9]|7[0-5])px;\s*text-align:\s*center;/)
  })

  it('Ficha Cadastral: deve sanitizar endereço do emitente quando vier com CEP e cidade embutidos', async () => {
    const emitenteComCepEmbutido = {
      ...baseEmitente,
      endereco: 'Rua Mato Grosso, 199, Loteamento Porto Seguro, Sidrolândia - MS, CEP 79.170-000',
    }
    const params: DocumentosMatriculaParams = {
      aluno: baseAluno,
      emitente: emitenteComCepEmbutido,
    }
    const html = await gerarHtmlFichaCadastral(params)

    // O cabeçalho deve conter o CEP uma única vez (no bloco próprio de cepEmitenteLinha)
    const matchesCep = html.match(/79\.?170-?000/g)
    expect(matchesCep).not.toBeNull()
    expect(matchesCep?.length).toBe(1)

    // Linha de endereço deve ter sido limpa do CEP e cidade embutidos
    expect(html).toContain('Rua Mato Grosso, 199, Loteamento Porto Seguro')
  })

  it('Termo de Boletos: deve ampliar o espaço de assinatura para 75px–85px', async () => {
    const params: DocumentosMatriculaParams = {
      aluno: baseAluno,
      emitente: baseEmitente,
    }
    const html = await gerarHtmlTermoBoletos(params)

    // Espaço de assinatura entre 75px e 85px
    expect(html).toMatch(/margin-top:\s*(7[5-9]|8[0-5])px;/)
  })

  it('Termo de Boletos: regra de matrícula paga junto (meio matricula boleto)', async () => {
    const params: DocumentosMatriculaParams = {
      aluno: {
        ...baseAluno,
        meio_pagamento_matricula: 'boleto',
      },
      emitente: baseEmitente,
    }
    const html = await gerarHtmlTermoBoletos(params)
    expect(html).toContain('correspondentes à matrícula e às parcelas do curso')
  })

  it('Termo de Boletos: regra de matrícula paga junto quando matricula_paga !== true e meio do parcelamento = boleto', async () => {
    const params: DocumentosMatriculaParams = {
      aluno: {
        ...baseAluno,
        meio_pagamento_matricula: undefined,
        meio_pagamento: 'boleto',
        valor_matricula: 150,
        matricula_paga: false,
      },
      emitente: baseEmitente,
    }
    const html = await gerarHtmlTermoBoletos(params)
    expect(html).toContain('correspondentes à matrícula e às parcelas do curso')
  })

  it('Termo de Boletos: matrícula quitada à parte via PIX não entra como paga junto', async () => {
    const params: DocumentosMatriculaParams = {
      aluno: {
        ...baseAluno,
        meio_pagamento_matricula: 'pix',
        matricula_paga: true,
      },
      emitente: baseEmitente,
    }
    const html = await gerarHtmlTermoBoletos(params)
    expect(html).toContain('correspondentes às parcelas do curso')
    expect(html).not.toContain('correspondentes à matrícula e às parcelas')
  })

  it('Termo de Boletos: dadosComplementares.matriculaPagaJunto forçado como true', async () => {
    const params: DocumentosMatriculaParams = {
      aluno: {
        ...baseAluno,
        meio_pagamento_matricula: 'pix',
        matricula_paga: true,
      },
      emitente: baseEmitente,
      dadosComplementares: {
        matriculaPagaJunto: true,
      },
    }
    const html = await gerarHtmlTermoBoletos(params)
    expect(html).toContain('correspondentes à matrícula e às parcelas do curso')
  })

  it('Contrato Assistente (5 páginas): .doc-page flexbox e rodapé ancorado de forma absoluta em todas as páginas', async () => {
    const params: DocumentosMatriculaParams = {
      aluno: baseAluno,
      emitente: baseEmitente,
    }
    const html = await gerarHtmlContratoAssistente(params)

    // Container flexbox com posicionamento relativo e overflow hidden
    expect(html).toContain('display: flex;')
    expect(html).toContain('flex-direction: column;')
    expect(html).toContain('position: relative;')
    expect(html).toContain('overflow: hidden;')
    // Rodapé ancorado de forma absoluta
    expect(html).toContain('position: absolute;')
    expect(html).toContain('bottom: 1.2cm;')

    // Todas as 5 páginas devem conter a numeração de página no rodapé
    expect(html).toContain('Página 1 de 5')
    expect(html).toContain('Página 2 de 5')
    expect(html).toContain('Página 3 de 5')
    expect(html).toContain('Página 4 de 5')
    expect(html).toContain('Página 5 de 5')

    // Testemunhas 1 e 2 com line-height: 1.5
    expect(html).toContain('TESTEMUNHA 1')
    expect(html).toContain('TESTEMUNHA 2')
    expect(html).toMatch(/<div style="line-height:\s*1\.5;"><strong>Nome:<\/strong>/)
    expect(html).toMatch(
      /<div style="margin-top:\s*3px;\s*line-height:\s*1\.5;"><strong>CPF:<\/strong>/,
    )

    // Assinatura da CONTRATADA presente na folha final de assinaturas
    expect(html).toContain('INFOLEGIS — CLEITON DA SILVA FRUTUOSO')
    expect(html).toContain('CONTRATADA')
    // Rodapé com assinatura ampliada height: 64px; max-width: 190px nas páginas intermediárias
    expect(html).toContain('height: 64px; max-width: 190px;')

    // Bloco do Contratante sem texto indicativo "(Assinatura do Contratante)", apenas linha limpa
    expect(html).not.toContain('(Assinatura do Contratante)')

    // A última página (Página 5) NÃO deve ter assinatura digital nem CONTRATADA — INFOLEGIS no rodapé
    const secoes = html.split(/class="doc-page(?: [^"]*)?"/)
    // secoes[0] é o que precede a primeira página, da página 1 a 5 temos secoes[1] até secoes[5]
    expect(secoes.length).toBe(6) // 1 prefixo + 5 páginas
    for (let p = 1; p <= 5; p++) {
      const folha = secoes[p]
      expect(folha).toContain(`Página ${p} de 5`)
      // Cada página tem rodapé ancorado com classe doc-rodape-contrato e ancoragem absoluta
      expect(folha).toContain('doc-rodape-contrato')
      expect(folha).toContain('position: absolute;')
      expect(folha).toContain('bottom: 1.2cm;')
      expect(folha).toContain('border-top: 0.8px solid #e2e8f0')
    }

    const paginaFinal = secoes[5]
    expect(paginaFinal).toContain('Página 5 de 5')
    const rodapePaginaFinal = paginaFinal.split('class="doc-rodape-contrato"')[1] || ''
    expect(rodapePaginaFinal).not.toContain('Assinatura Contratada')
    expect(rodapePaginaFinal).not.toContain('CONTRATADA — INFOLEGIS')

    // A última página deve ter exatamente UM bloco de assinatura da Contratada (sem o bloco duplicado INFOLEGIS CURSOS LTDA)
    expect(paginaFinal).not.toContain('INFOLEGIS CURSOS LTDA')
    expect(paginaFinal).toContain('alt="Assinatura Cleiton Frutuoso"')
    expect(paginaFinal).toContain('height: 54px; max-width: 240px;')
    expect(paginaFinal).toContain(
      'CNPJ: 22.587.394/0001-69 &bull; CPF: 020.763.931-02 &bull; Sócio-Representante / Contador',
    )
    // Numeração da última folha ancorada ao rodapé via position: absolute e min-height: 40px
    expect(rodapePaginaFinal).toContain('Página 5 de 5')
    expect(rodapePaginaFinal).toContain('min-height: 40px;')
  })

  it('Contrato Geral (6 páginas): .doc-page flexbox e rodapé ancorado de forma absoluta em todas as páginas', async () => {
    const alunoIngles = {
      ...baseAluno,
      expand: {
        turma: {
          id: 'turma-2',
          nome: 'Turma Inglês',
          tipo: 'turma',
          collectionId: 'turmas',
          collectionName: 'turmas',
          curso: 'Curso de Inglês Básico',
        },
      },
    } as unknown as Aluno
    const params: DocumentosMatriculaParams = {
      aluno: alunoIngles,
      emitente: baseEmitente,
    }
    const html = await gerarHtmlContrato(params)

    // Container flexbox com posicionamento relativo e overflow hidden
    expect(html).toContain('display: flex;')
    expect(html).toContain('flex-direction: column;')
    expect(html).toContain('position: relative;')
    expect(html).toContain('overflow: hidden;')
    // Rodapé ancorado de forma absoluta
    expect(html).toContain('position: absolute;')
    expect(html).toContain('bottom: 1.2cm;')

    // Todas as 6 páginas devem conter a numeração de página no rodapé ancorado
    const secoes = html.split(/class="doc-page(?: [^"]*)?"/)
    expect(secoes.length).toBe(7) // 1 prefixo + 6 páginas
    for (let p = 1; p <= 6; p++) {
      const folha = secoes[p]
      expect(folha).toContain(`Página ${p} de 6`)
      expect(folha).toContain('doc-rodape-contrato')
      expect(folha).toContain('position: absolute;')
      expect(folha).toContain('bottom: 1.2cm;')
      expect(folha).toContain('border-top: 0.8px solid #e2e8f0')
    }

    // Testemunhas 1 e 2 com line-height: 1.5
    expect(html).toContain('TESTEMUNHA 1')
    expect(html).toContain('TESTEMUNHA 2')
    expect(html).toMatch(/<div style="line-height:\s*1\.5;"><strong>Nome:<\/strong>/)
    expect(html).toMatch(
      /<div style="margin-top:\s*3px;\s*line-height:\s*1\.5;"><strong>CPF:<\/strong>/,
    )

    // Assinatura da CONTRATADA presente na folha final de assinaturas
    expect(html).toContain('INFOLEGIS — CLEITON DA SILVA FRUTUOSO')
    expect(html).toContain('CONTRATADA')
    // Rodapé com assinatura ampliada height: 64px; max-width: 190px nas páginas intermediárias
    expect(html).toContain('height: 64px; max-width: 190px;')

    // Bloco do Contratante sem texto indicativo "(Assinatura do Contratante)", apenas linha limpa
    expect(html).not.toContain('(Assinatura do Contratante)')

    // A última página (Página 6) NÃO deve ter assinatura digital nem CONTRATADA — INFOLEGIS no rodapé
    const paginaFinal = secoes[6]
    expect(paginaFinal).toContain('Página 6 de 6')
    const rodapePaginaFinal = paginaFinal.split('class="doc-rodape-contrato"')[1] || ''
    expect(rodapePaginaFinal).not.toContain('Assinatura Contratada')
    expect(rodapePaginaFinal).not.toContain('CONTRATADA — INFOLEGIS')

    // A última página deve ter exatamente UM bloco de assinatura da Contratada (sem o bloco duplicado INFOLEGIS CURSOS LTDA)
    expect(paginaFinal).not.toContain('INFOLEGIS CURSOS LTDA')
    expect(paginaFinal).toContain('alt="Assinatura Cleiton Frutuoso"')
    expect(paginaFinal).toContain('height: 54px; max-width: 240px;')
    expect(paginaFinal).toContain(
      'CNPJ: 22.587.394/0001-69 &bull; CPF: 020.763.931-02 &bull; Sócio-Representante / Contador',
    )
    // Numeração da última folha ancorada ao rodapé via position: absolute
    expect(rodapePaginaFinal).toContain('Página 6 de 6')
    expect(rodapePaginaFinal).toContain('min-height: 40px;')
  })

  it('Contrato: a última folha não deve ter page-break-after: always para evitar folha em branco na impressão', async () => {
    // 1. Contrato Assistente (5 páginas)
    const htmlAssistente = await gerarHtmlContratoAssistente({
      aluno: baseAluno,
      emitente: baseEmitente,
    })
    const paginasAssistente = htmlAssistente.split(/class="doc-page(?: [^"]*)?"/).slice(1)
    expect(paginasAssistente.length).toBe(5)

    // As páginas 1 a 4 têm page-break-after: always
    for (let i = 0; i < 4; i++) {
      expect(paginasAssistente[i]).toContain('page-break-after: always;')
    }
    // A última folha (página 5) tem page-break-after: auto e classe doc-page-ultima
    const ultimaAssistente = paginasAssistente[4]
    expect(ultimaAssistente).toContain('page-break-after: auto;')
    expect(htmlAssistente).toContain('doc-page-ultima')
    // Não pode haver divs ou elementos após a última .doc-page
    const depoisDaUltimaAssistente =
      htmlAssistente.split(/<!-- PÁGINA 5 -->[\s\S]*?<\/div>/)[1] || ''
    expect(depoisDaUltimaAssistente.trim()).toBe('')

    // 2. Contrato Geral (6 páginas)
    const alunoIngles = {
      ...baseAluno,
      expand: {
        turma: {
          id: 'turma-2',
          nome: 'Turma Inglês',
          tipo: 'turma',
          curso: 'Curso de Inglês Básico',
        },
      },
    } as unknown as Aluno

    const htmlGeral = await gerarHtmlContrato({
      aluno: alunoIngles,
      emitente: baseEmitente,
    })
    const paginasGeral = htmlGeral.split(/class="doc-page(?: [^"]*)?"/).slice(1)
    expect(paginasGeral.length).toBe(6)

    // As páginas 1 a 5 têm page-break-after: always
    for (let i = 0; i < 5; i++) {
      expect(paginasGeral[i]).toContain('page-break-after: always;')
    }
    // A última folha (página 6) tem page-break-after: auto e classe doc-page-ultima
    const ultimaGeral = paginasGeral[5]
    expect(ultimaGeral).toContain('page-break-after: auto;')
    expect(htmlGeral).toContain('doc-page-ultima')
    // Não pode haver divs ou elementos após a última .doc-page
    const depoisDaUltimaGeral = htmlGeral.split(/<!-- PÁGINA 6 -->[\s\S]*?<\/div>/)[1] || ''
    expect(depoisDaUltimaGeral.trim()).toBe('')
  })

  it('Ficha Cadastral e Termo de Boletos: a folha única deve ter page-break-after: auto e não gerar página em branco', async () => {
    const htmlFicha = await gerarHtmlFichaCadastral({
      aluno: baseAluno,
      emitente: baseEmitente,
    })
    expect(htmlFicha).toContain('page-break-after: auto;')
    expect(htmlFicha).toContain('doc-page-ultima')

    const htmlTermo = await gerarHtmlTermoBoletos({
      aluno: baseAluno,
      emitente: baseEmitente,
    })
    expect(htmlTermo).toContain('page-break-after: auto;')
    expect(htmlTermo).toContain('doc-page-ultima')
  })

  it('aplicarAssinaturaDigitalEmHtml: aplica assinatura principal no campo e rubrica lateral nas páginas adicionais', async () => {
    const htmlContrato = await gerarHtmlContrato({
      aluno: baseAluno,
      emitente: baseEmitente,
    })

    const fakeAssinatura =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const htmlAssinado = aplicarAssinaturaDigitalEmHtml(
      htmlContrato,
      fakeAssinatura,
      'Maria de Fátima',
    )

    // Deve conter a imagem da assinatura principal inserida
    expect(htmlAssinado).toContain(fakeAssinatura)
    // Deve conter a rubrica lateral nas páginas anteriores
    expect(htmlAssinado).toContain('doc-rubrica-lateral')
    expect(htmlAssinado).toContain('Rubrica Digital')
    expect(htmlAssinado).toContain('Maria de Fátima')

    // Contando quantas rubricas foram inseridas: em um documento de 5 páginas, páginas 1 a 4 recebem rubrica
    const matchesRubrica = htmlAssinado.match(/doc-rubrica-lateral/g)
    expect(matchesRubrica).not.toBeNull()
    expect(matchesRubrica!.length).toBe(4) // 4 páginas anteriores recebem rubrica lateral, página 5 tem assinatura principal
  })
})
