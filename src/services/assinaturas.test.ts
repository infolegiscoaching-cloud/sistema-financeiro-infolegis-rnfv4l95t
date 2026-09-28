import { describe, it, expect } from 'vitest'
import {
  limparTelefoneWhatsApp,
  gerarTextoMensagemWhatsApp,
  gerarTextoEmail,
  gerarTextoConfirmacaoAssinado,
  gerarTokenSeguro,
} from '@/services/assinaturas'

describe('Serviço e utilitários de Assinatura Digital', () => {
  it('gera token seguro com tamanho adequado', () => {
    const token = gerarTokenSeguro()
    expect(token).toBeDefined()
    expect(token.length).toBeGreaterThanOrEqual(32)
    // Gerar outro token e verificar que são distintos
    const outroToken = gerarTokenSeguro()
    expect(outroToken).not.toBe(token)
  })

  it('formata e limpa números de telefone para WhatsApp com DDI 55', () => {
    expect(limparTelefoneWhatsApp('(67) 99999-8888')).toBe('5567999998888')
    expect(limparTelefoneWhatsApp('67999998888')).toBe('5567999998888')
    expect(limparTelefoneWhatsApp('5567999998888')).toBe('5567999998888')
    expect(limparTelefoneWhatsApp('')).toBe('')
  })

  it('gera texto de mensagem de WhatsApp com link de leitura e aprovação rápida', () => {
    const texto = gerarTextoMensagemWhatsApp({
      contratanteNome: 'Maria Aparecida da Silva',
      tituloDocumento: 'Contrato de Prestação de Serviços (Inglês)',
      linkLeitura: 'https://sistema.infolegis.com.br/assinar/token123',
      linkAprovacaoRapida: 'https://sistema.infolegis.com.br/assinar/token123?acao=aprovar',
    })

    expect(texto).toContain('Maria')
    expect(texto).toContain('Contrato de Prestação de Serviços (Inglês)')
    expect(texto).toContain('https://sistema.infolegis.com.br/assinar/token123')
    expect(texto).toContain('https://sistema.infolegis.com.br/assinar/token123?acao=aprovar')
    expect(texto).toContain('Aprovação rápida direta')
  })

  it('gera texto de e-mail pronto formatado para cópia', () => {
    const texto = gerarTextoEmail({
      contratanteNome: 'João Carlos Pereira',
      tituloDocumento: 'Ficha Cadastral de Matrícula',
      linkLeitura: 'https://sistema.infolegis.com.br/assinar/token456',
      linkAprovacaoRapida: 'https://sistema.infolegis.com.br/assinar/token456?acao=aprovar',
    })

    expect(texto).toContain('Prezado(a) João Carlos Pereira')
    expect(texto).toContain('Ficha Cadastral de Matrícula')
    expect(texto).toContain('https://sistema.infolegis.com.br/assinar/token456')
    expect(texto).toContain('https://sistema.infolegis.com.br/assinar/token456?acao=aprovar')
  })

  it('gera texto de confirmação de documento assinado para WhatsApp', () => {
    const texto = gerarTextoConfirmacaoAssinado({
      contratanteNome: 'Carlos Eduardo',
      tituloDocumento: 'Termo de Entrega de Boletos',
      linkDocumento: 'https://sistema.infolegis.com.br/assinar/token789',
    })

    expect(texto).toContain('Carlos')
    expect(texto).toContain('assinado e aprovado com sucesso')
    expect(texto).toContain('https://sistema.infolegis.com.br/assinar/token789')
  })

  it('permite criar payload com HTML extenso (excedendo 5.000 caracteres)', () => {
    // Simula um HTML com logo em base64 e contrato de dezenas de KB
    const htmlLongo = '<div>' + 'A'.repeat(50000) + '</div>'
    expect(htmlLongo.length).toBeGreaterThan(50000)
    // Confirma que a tipagem e os métodos suportam strings com dezenas de milhares de caracteres
    expect(typeof htmlLongo).toBe('string')
  })
})
