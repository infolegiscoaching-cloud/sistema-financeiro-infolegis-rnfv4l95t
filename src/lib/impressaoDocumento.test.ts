import { describe, it, expect, vi } from 'vitest'
import {
  gerarHtmlDocumentoImpressaoCompleto,
  isDispositivoMovel,
  imprimirDocumentoViaIframe,
  abrirImpressaoEmNovaJanela,
} from './impressaoDocumento'

describe('impressaoDocumento', () => {
  it('gerarHtmlDocumentoImpressaoCompleto: gera estrutura HTML autocontida com CSS A4 isolado', () => {
    const htmlSnippet = '<div class="doc-page doc-page-contrato">Conteúdo Contrato</div>'
    const htmlCompleto = gerarHtmlDocumentoImpressaoCompleto(htmlSnippet, 'Contrato Aluno')

    expect(htmlCompleto).toContain('<!DOCTYPE html>')
    expect(htmlCompleto).toContain('<title>Contrato Aluno</title>')
    expect(htmlCompleto).toContain('size: A4 portrait;')
    expect(htmlCompleto).toContain('width: 210mm !important;')
    expect(htmlCompleto).toContain('bottom: 1.2cm !important;')
    expect(htmlCompleto).toContain('doc-rubrica-lateral')
    expect(htmlCompleto).toContain('Conteúdo Contrato')
    expect(htmlCompleto).toContain('doc-selo-autenticidade-integrado')
    expect(htmlCompleto).toContain('doc-page-assinatura-extra')
    expect(htmlCompleto).toContain('img-assinatura-cleiton')
  })

  it('isDispositivoMovel: detecta navegadores baseando-se no userAgent', () => {
    expect(typeof isDispositivoMovel()).toBe('boolean')
  })

  it('imprimirDocumentoViaIframe: cria iframe isolado e o anexa ao DOM', () => {
    const appendChildSpy = vi.spyOn(document.body, 'appendChild')
    const htmlSnippet = '<div class="doc-page">Documento Teste</div>'

    imprimirDocumentoViaIframe(htmlSnippet, {
      titulo: 'Teste Impressão',
    })

    expect(appendChildSpy).toHaveBeenCalled()
    const iframeCriado = appendChildSpy.mock.calls.find(
      (call) => call[0] instanceof HTMLIFrameElement,
    )?.[0] as HTMLIFrameElement | undefined

    expect(iframeCriado).toBeDefined()
    expect(iframeCriado?.tagName).toBe('IFRAME')
  })

  it('abrirImpressaoEmNovaJanela: chama window.open para criar visualização avulsa', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {
      const docMock = {
        open: vi.fn(),
        write: vi.fn(),
        close: vi.fn(),
        readyState: 'complete',
      }
      return {
        document: docMock,
        focus: vi.fn(),
        print: vi.fn(),
      } as unknown as Window
    })

    const janela = abrirImpressaoEmNovaJanela('<div>Teste Janela</div>', 'Doc Teste')
    expect(openSpy).toHaveBeenCalledWith('', '_blank')
    expect(janela).not.toBeNull()
    openSpy.mockRestore()
  })
})
