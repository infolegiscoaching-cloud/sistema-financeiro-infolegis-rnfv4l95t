import { describe, it, expect, vi, afterAll } from 'vitest'
import pb from '@/lib/pocketbase/client'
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

  it('formata data no padrão PocketBase "YYYY-MM-DD HH:mm:ss.sssZ"', async () => {
    const d = new Date('2026-09-16T15:30:00.123Z')
    const { formatPbDate } = await import('./invites')
    const formatted = formatPbDate(d)
    expect(formatted).toBe('2026-09-16 15:30:00.123Z')
    expect(formatted).not.toContain('T')
  })

  it('fluxo ponta a ponta live contra o backend: autentica como admin e cria convite', async () => {
    // Autenticar com o usuário Administrador oficial
    const authData = await pb
      .collection('users')
      .authWithPassword('infolegis.coaching@gmail.com', 'Skip@Pass')
    expect(authData.token).toBeTruthy()
    expect(authData.record.role).toBe('Administrador')

    // Gerar convite ponta a ponta chamando o backend (/backend/v1/invites/create)
    const emailTeste = `convite.qa.${Date.now()}@infolegis.com.br`
    const resultado = await invitesService.criar({
      email: emailTeste,
      role: 'Operador',
      diasValidade: 7,
      permissoes: {
        'contas-pagar': { consultar: true, cadastrar: true, editar: false, excluir: false },
      },
    })

    expect(resultado).toBeDefined()
    expect(resultado.id).toBeTruthy()
    expect(resultado.email).toBe(emailTeste)
    expect(resultado.role).toBe('Operador')
    expect(resultado.security_code).toBeTruthy()
    expect(resultado.security_code?.length).toBe(6)
    expect(resultado.status).toBe('pendente')
    expect(resultado.expires_at).toBeTruthy()

    // Verificar se o registro foi salvo no banco PocketBase
    const rec = await pb.collection('user_invites').getOne(resultado.id)
    expect(rec.id).toBe(resultado.id)
    expect(rec.email).toBe(emailTeste)
    expect(rec.permissoes).toBeDefined()

    // Limpar o registro de teste
    await pb.collection('user_invites').delete(resultado.id)
  }, 20000)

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
