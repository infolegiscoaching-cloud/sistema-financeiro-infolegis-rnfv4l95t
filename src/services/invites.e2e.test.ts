import { describe, it, expect } from 'vitest'
import pb from '@/lib/pocketbase/client'
import { invitesService } from '@/services/invites'

describe('End-to-end Invites Test against live backend', () => {
  it('authenticates admin and creates invite via endpoint with fallback and deletes test record', async () => {
    // 1. Fazer login com o admin seeded
    const authData = await pb
      .collection('users')
      .authWithPassword('infolegis.coaching@gmail.com', 'Skip@Pass')
    expect(authData.token).toBeTruthy()
    expect(authData.record.role).toBe('Administrador')

    // 2. Chamar o serviço de criação de convite
    const novoConvite = await invitesService.criar({
      role: 'Operador',
      diasValidade: 7,
      permissoes: {
        dashboard: { consultar: true, cadastrar: false, editar: false, excluir: false },
        'contas-receber': { consultar: true, cadastrar: true, editar: false, excluir: false },
      },
    })

    expect(novoConvite).toBeDefined()
    expect(novoConvite.id).toBeTruthy()
    expect(novoConvite.token).toBeTruthy()
    expect(novoConvite.role).toBe('Operador')
    expect(novoConvite.status).toBe('pendente')
    expect(novoConvite.expires_at).toBeTruthy()

    // 3. Consultar via endpoint público
    const infoPublica = await invitesService.obterInfoPublica(novoConvite.token)
    expect(infoPublica.id).toBe(novoConvite.id)
    expect(infoPublica.status).toBe('pendente')
    expect(infoPublica.is_valid).toBe(true)

    // 4. Testar criação direta via SDK (confirmando fallback com email vazio e permissoes JSON)
    const testDirectToken = 'test_direct_' + Math.random().toString(36).substring(2)
    const diretoRec = await pb.collection('user_invites').create({
      token: testDirectToken,
      role: 'Operador',
      status: 'pendente',
      expires_at: new Date(Date.now() + 86400000).toISOString(),
      criado_por: authData.record.id,
      criado_por_nome: authData.record.name,
      criado_por_email: authData.record.email,
      permissoes: {
        financeiro: { consultar: true, cadastrar: false, editar: false, excluir: false },
      },
    })
    expect(diretoRec.id).toBeTruthy()
    expect(diretoRec.token).toBe(testDirectToken)

    // 5. Limpar os registros criados no teste
    await pb.collection('user_invites').delete(novoConvite.id)
    await pb.collection('user_invites').delete(diretoRec.id)

    // 6. Logout
    pb.authStore.clear()
  })
})
