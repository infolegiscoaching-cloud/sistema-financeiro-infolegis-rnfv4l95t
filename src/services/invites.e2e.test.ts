import { describe, it, expect, vi } from 'vitest'
import pb from '@/lib/pocketbase/client'
import { invitesService } from './invites'
import {
  decodeJwt,
  getJwtRemainingSeconds,
  isTokenExpiringSoon,
  ensureFreshSession,
  refreshAuthSession,
  authenticatedFetch,
} from '@/lib/pocketbase/authSession'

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

  describe('Renovação automática de token e interceptores de sessão', () => {
    function criarJwtMock(
      expUnixSeconds: number,
      payloadExtra: Record<string, unknown> = {},
    ): string {
      const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
      const payload = btoa(
        JSON.stringify({
          id: 'usr_test_123',
          type: 'auth',
          collectionId: '_pb_users_auth_',
          exp: expUnixSeconds,
          ...payloadExtra,
        }),
      )
      return `${header}.${payload}.signatureMock`
    }

    it('decodifica corretamente um payload JWT e calcula expiração restante', () => {
      const now = Math.floor(Date.now() / 1000)
      const expFuturo = now + 3600 // 1 hora no futuro
      const token = criarJwtMock(expFuturo)

      const payload = decodeJwt(token)
      expect(payload).toBeDefined()
      expect(payload?.id).toBe('usr_test_123')
      expect(payload?.exp).toBe(expFuturo)

      const remaining = getJwtRemainingSeconds(token)
      expect(remaining).toBeGreaterThan(3500)
      expect(remaining).toBeLessThanOrEqual(3600)
    })

    it('detecta se o token está prestes a expirar ou já expirou', () => {
      const now = Math.floor(Date.now() / 1000)

      // Expirado há 28 horas (caso reportado no diagnóstico)
      const tokenExpirado28h = criarJwtMock(now - 28 * 3600)
      expect(isTokenExpiringSoon(tokenExpirado28h)).toBe(true)
      expect(getJwtRemainingSeconds(tokenExpirado28h)! < 0).toBe(true)

      // Expirando em 2 horas (abaixo do limiar padrão de 12 horas)
      const tokenQuaseExpirando = criarJwtMock(now + 2 * 3600)
      expect(isTokenExpiringSoon(tokenQuaseExpirando, 12 * 3600)).toBe(true)

      // Válido por mais 7 dias (bem acima do limiar de 12 horas)
      const tokenNovo = criarJwtMock(now + 7 * 24 * 3600)
      expect(isTokenExpiringSoon(tokenNovo, 12 * 3600)).toBe(false)
    })

    it('dispara refresh e refaz chamada (reativa) quando endpoint customizado retorna 401', async () => {
      const tokenAntigo = criarJwtMock(Math.floor(Date.now() / 1000) + 200000)
      const tokenNovo = criarJwtMock(Math.floor(Date.now() / 1000) + 700000)

      pb.authStore.save(tokenAntigo, {
        id: 'usr_1',
        email: 'admin@infolegis.com.br',
        collectionId: '_pb_users_auth_',
        collectionName: 'users',
      } as any)

      // Mock de authRefresh
      const authRefreshSpy = vi
        .spyOn(pb.collection('users'), 'authRefresh')
        .mockImplementation(async () => {
          pb.authStore.save(tokenNovo, {
            id: 'usr_1',
            email: 'admin@infolegis.com.br',
            collectionId: '_pb_users_auth_',
            collectionName: 'users',
          } as any)
          return {
            token: tokenNovo,
            record: { id: 'usr_1', email: 'admin@infolegis.com.br' } as any,
          } as any
        })

      let callCount = 0
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, opts) => {
        callCount++
        if (callCount === 1) {
          // Primeira chamada falha com 401 (token expirado no servidor)
          return {
            status: 401,
            ok: false,
            json: async () => ({ error: 'The request requires valid record authorization token.' }),
          } as unknown as Response
        }
        // Segunda chamada (após o refresh) obtém 200 OK
        const authHeader =
          (opts?.headers as any)?.get?.('Authorization') || (opts?.headers as any)?.Authorization
        expect(authHeader).toContain(tokenNovo)
        return {
          status: 200,
          ok: true,
          json: async () => ({ success: true, refizeram: true }),
        } as unknown as Response
      })

      const res = await authenticatedFetch('https://api.infolegis.com.br/test-endpoint', {
        method: 'POST',
      })

      expect(callCount).toBe(2)
      expect(authRefreshSpy).toHaveBeenCalledTimes(1)
      expect(res.status).toBe(200)

      fetchSpy.mockRestore()
      authRefreshSpy.mockRestore()
    })

    it('em caso de falha de refresh com token expirado, não entra em loop e limpa authStore', async () => {
      const tokenVencido = criarJwtMock(Math.floor(Date.now() / 1000) - 3600)
      pb.authStore.save(tokenVencido, {
        id: 'usr_2',
        email: 'expirado@infolegis.com.br',
        collectionId: '_pb_users_auth_',
        collectionName: 'users',
      } as any)

      const authRefreshSpy = vi
        .spyOn(pb.collection('users'), 'authRefresh')
        .mockRejectedValueOnce(new Error('Failed to refresh'))

      const res = await ensureFreshSession()
      expect(res).toBe(false)
      expect(pb.authStore.isValid).toBe(false)
      expect(pb.authStore.token).toBe('')

      authRefreshSpy.mockRestore()
    })
  })
})
