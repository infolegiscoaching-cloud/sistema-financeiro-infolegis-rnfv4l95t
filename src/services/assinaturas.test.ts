import { describe, it, expect } from 'vitest'
import {
  gerarTokenSeguro,
  limparTelefoneWhatsApp,
  gerarTextoMensagemWhatsApp,
  gerarTextoEmail,
  gerarTextoConfirmacaoAssinado,
} from './assinaturas'

describe('assinaturasService - utilitários de envio e links', () => {
  it('gerarTokenSeguro gera string alfanumérica de 36 caracteres', () => {
    const token = gerarTokenSeguro()
    expect(typeof token).toBe('string')
    expect(token.length).toBe(36)
    expect(/^[A-Za-z0-9]+$/.test(token)).toBe(true)

    // Duas chamadas consecutivas devem gerar tokens diferentes
    const token2 = gerarTokenSeguro()
    expect(token).not.toBe(token2)
  })

  it('limparTelefoneWhatsApp limpa formatação e adiciona DDI 55 quando necessário', () => {
    expect(limparTelefoneWhatsApp('(67) 99999-1234')).toBe('5567999991234')
    expect(limparTelefoneWhatsApp('67999991234')).toBe('5567999991234')
    expect(limparTelefoneWhatsApp('+55 67 99999-1234')).toBe('5567999991234')
    expect(limparTelefoneWhatsApp('5567999991234')).toBe('5567999991234')
    expect(limparTelefoneWhatsApp('')).toBe('')
    expect(limparTelefoneWhatsApp(undefined)).toBe('')
  })

  it('gerarTextoMensagemWhatsApp gera texto individual completo com links', () => {
    const texto = gerarTextoMensagemWhatsApp({
      contratanteNome: 'Maria Souza Silva',
      tituloDocumento: 'Contrato de Prestação de Serviços',
      linkLeitura: 'https://exemplo.com/assinar/abc1234',
      linkAprovacaoRapida: 'https://exemplo.com/assinar/abc1234?acao=aprovar',
    })

    expect(texto).toContain('Olá, Maria!')
    expect(texto).toContain('Infolegis Cursos')
    expect(texto).toContain('Contrato de Prestação de Serviços')
    expect(texto).toContain('https://exemplo.com/assinar/abc1234')
    expect(texto).toContain('https://exemplo.com/assinar/abc1234?acao=aprovar')
  })

  it('gerarTextoMensagemWhatsApp suporta pacote único com múltiplos documentos', () => {
    const texto = gerarTextoMensagemWhatsApp({
      contratanteNome: 'Carlos Eduardo',
      tituloDocumento: 'Pacote de Documentos',
      linkLeitura: 'https://exemplo.com/assinar/pacote_tok_123',
      linkAprovacaoRapida: 'https://exemplo.com/assinar/pacote_tok_123?acao=aprovar',
      linkPacoteUnico: 'https://exemplo.com/assinar/pacote_tok_123',
      itensPacote: [
        { tipo: 'ficha', titulo: 'Ficha Cadastral' },
        { tipo: 'contrato', titulo: 'Contrato de Prestação de Serviços' },
        { tipo: 'termo', titulo: 'Termo de Boletos Bancários' },
      ],
    })

    expect(texto).toContain('Olá, Carlos!')
    expect(texto).toContain('3 documentos oficiais')
    expect(texto).toContain('1. Ficha Cadastral')
    expect(texto).toContain('2. Contrato de Prestação de Serviços')
    expect(texto).toContain('3. Termo de Boletos Bancários')
    expect(texto).toContain('link único')
    expect(texto).toContain('https://exemplo.com/assinar/pacote_tok_123')
  })

  it('gerarTextoEmail gera formato formal com link único de pacote', () => {
    const email = gerarTextoEmail({
      contratanteNome: 'João da Silva',
      tituloDocumento: 'Pacote Completo',
      linkLeitura: 'https://exemplo.com/assinar/pacote_999',
      linkAprovacaoRapida: 'https://exemplo.com/assinar/pacote_999?acao=aprovar',
      linkPacoteUnico: 'https://exemplo.com/assinar/pacote_999',
      itensPacote: [
        { tipo: 'ficha', titulo: 'Ficha Cadastral' },
        { tipo: 'contrato', titulo: 'Contrato de Prestação de Serviços' },
      ],
    })

    expect(email).toContain('Prezado(a) João da Silva')
    expect(email).toContain('2 documentos oficiais')
    expect(email).toContain('LINK ÚNICO')
    expect(email).toContain('https://exemplo.com/assinar/pacote_999')
    expect(email).toContain('Infolegis Cursos')
  })

  it('gerarTextoConfirmacaoAssinado gera mensagem de confirmação para pacote e avulso', () => {
    const msgPacote = gerarTextoConfirmacaoAssinado({
      contratanteNome: 'Ana Paula',
      tituloDocumento: 'Pacote de Matrícula',
      linkDocumento: 'https://exemplo.com/assinar/pacote_xyz',
      isPacote: true,
    })

    expect(msgPacote).toContain('Olá, Ana!')
    expect(msgPacote).toContain(
      'todos os seus documentos de matrícula foram *assinados e aprovados com sucesso*',
    )
    expect(msgPacote).toContain('https://exemplo.com/assinar/pacote_xyz')

    const msgAvulso = gerarTextoConfirmacaoAssinado({
      contratanteNome: 'Ana Paula',
      tituloDocumento: 'Contrato',
      linkDocumento: 'https://exemplo.com/assinar/doc_123',
      isPacote: false,
    })

    expect(msgAvulso).toContain('seu documento (*Contrato*) foi *assinado e aprovado com sucesso*')
    expect(msgAvulso).toContain('https://exemplo.com/assinar/doc_123')
  })
})
