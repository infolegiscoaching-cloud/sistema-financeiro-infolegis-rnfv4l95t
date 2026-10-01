import { describe, it, expect } from 'vitest'
import { gerarSeloAssinaturaIntegrado, integrarSeloEmHtml } from './AssinarDocumento'

describe('AssinarDocumento - Selo Integrado', () => {
  it('gerarSeloAssinaturaIntegrado: gera HTML compacto com as classes e estilos solicitados', () => {
    const selo = gerarSeloAssinaturaIntegrado({
      assinaturaImagem: 'data:image/png;base64,mock',
      assinanteNome: 'CRISLAINE MIRANDA LEMES',
      assinadoEm: '2026-09-30T20:42:00.000Z',
      tokenUnico: 'hasUxErUih4COTDcf0MSbe9X1JAAtgMSYtng',
      pacoteToken: 'tkKg1ddhs0EFTCFZlmHtZHliBADpHKwKMyIB',
    })

    expect(selo).toContain('doc-selo-autenticidade-integrado')
    expect(selo).toContain('DOCUMENTO ASSINADO DIGITALMENTE')
    expect(selo).toContain('Infolegis Autenticidade Digital')
    expect(selo).toContain('CRISLAINE MIRANDA LEMES')
    expect(selo).toContain('hasUxErUih4COTDcf0MSbe9X1JAAtgMSYtng')
    expect(selo).toContain('tkKg1ddhs0EFTCFZlmHtZHliBADpHKwKMyIB')
    expect(selo).toContain('max-height: 38px;')
    expect(selo).toContain('break-inside: avoid;')
  })

  it('integrarSeloEmHtml: injeta o selo ANTES do rodapé .doc-rodape-contrato sem virar página separada', () => {
    const fakeDoc = `
      <div class="doc-page doc-page-contrato doc-page-ultima">
        <div style="flex: 1;">
          <div class="bloco-testemunhas-contrato">Testemunhas</div>
        </div>
        <div class="doc-rodape-contrato" style="position: absolute; bottom: 1.2cm;">
          Página 5 de 5
        </div>
      </div>
    `
    const selo = '<div class="doc-selo-autenticidade-integrado">SELO</div>'
    const resultado = integrarSeloEmHtml(fakeDoc, selo)

    // O selo deve estar posicionado antes do rodapé
    const posSelo = resultado.indexOf('class="doc-selo-autenticidade-integrado"')
    const posRodape = resultado.indexOf('class="doc-rodape-contrato"')
    expect(posSelo).toBeGreaterThan(0)
    expect(posRodape).toBeGreaterThan(posSelo)
    // Não deve adicionar doc-page-assinatura-extra quando tiver doc-rodape-contrato
    expect(resultado).not.toContain('doc-page-assinatura-extra')
  })

  it('integrarSeloEmHtml: fallback defensivo usa doc-page-assinatura-extra quando não há rodapé nem doc-page-ultima', () => {
    const fakeAvulso = '<div>Documento Avulso Sem Estrutura A4</div>'
    const selo = '<div class="doc-selo-autenticidade-integrado">SELO</div>'
    const resultado = integrarSeloEmHtml(fakeAvulso, selo)

    expect(resultado).toContain('doc-page-assinatura-extra')
    expect(resultado).toContain('doc-selo-autenticidade-integrado')
  })
})
