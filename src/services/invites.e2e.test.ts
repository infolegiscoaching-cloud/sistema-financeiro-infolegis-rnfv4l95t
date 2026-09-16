import { describe, it, expect, vi } from 'vitest'
import { invitesService } from './invites'

describe('invitesService', () => {
  it('gera URL de convite corretamente com base no token', () => {
    const token = 'abc123xyz'
    const url = invitesService.gerarUrlConvite(token)
    expect(url).toContain(`/convite/${token}`)
  })

  it('gera link de WhatsApp com o convite e código de segurança formatado', () => {
    const token = 'abc123xyz'
    const role = 'Operador'
    const securityCode = '882200'
    const wa = invitesService.gerarLinkWhatsApp(token, role, securityCode, 7)
    expect(wa).toContain('https://api.whatsapp.com/send?text=')
    expect(decodeURIComponent(wa)).toContain('Operador')
    expect(decodeURIComponent(wa)).toContain('882200')
    expect(decodeURIComponent(wa)).toContain(`/convite/${token}`)
  })

  it('valida estrutura básica dos parâmetros de criação', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: 'test_invite_id',
        token: 'test_token',
        email: 'novo@infolegis.com.br',
        security_code: '481920',
        role: 'Operador',
        status: 'pendente',
        email_enviado: true,
        expires_at: new Date().toISOString(),
      }),
    } as unknown as Response)

    const res = await invitesService.criar({
      email: 'novo@infolegis.com.br',
      role: 'Operador',
      diasValidade: 7,
    })

    expect(fetchSpy).toHaveBeenCalled()
    expect(res.id).toBe('test_invite_id')
    expect(res.email).toBe('novo@infolegis.com.br')
    expect(res.security_code).toBe('481920')
    fetchSpy.mockRestore()
  })

  it('permite reenviar e-mail de convite', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        message: 'E-mail reenviado com sucesso',
      }),
    } as unknown as Response)

    const res = await invitesService.reenviarEmail('invite_123')
    expect(fetchSpy).toHaveBeenCalled()
    expect(res.success).toBe(true)
    fetchSpy.mockRestore()
  })
})
