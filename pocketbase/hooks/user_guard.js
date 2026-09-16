// Protege contra desativação ou exclusão do último Administrador ativo,
// e valida exclusão de usuários garantindo integridade

onRecordDelete((e) => {
  const collectionName = e.record?.collection()?.name || e.collection?.name || ''
  if (collectionName === 'users') {
    const role = e.record.getString('role')
    const ativo = e.record.getBool('ativo')

    if (role === 'Administrador' && ativo) {
      // Contar quantos administradores ativos existem no momento
      const activeAdmins = $app.findRecordsByFilter(
        'users',
        "role = 'Administrador' && ativo = true && id != '" + e.record.id + "'",
        '',
        1,
        0,
      )
      if (!activeAdmins || activeAdmins.length === 0) {
        throw new BadRequestError('Não é permitido excluir o único administrador ativo do sistema.')
      }
    }

    // Registrar auditoria da exclusão
    try {
      const auditCol = $app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      auditRec.set('usuario_email', e.record.getString('email'))
      auditRec.set('usuario_nome', e.record.getString('name'))
      auditRec.set('acao', 'Exclusão de Usuário')
      auditRec.set('area', 'Gestão de Usuários')
      auditRec.set(
        'detalhe',
        'Usuário ' +
          e.record.getString('email') +
          ' (' +
          e.record.getString('name') +
          ') foi excluído.',
      )
      $app.save(auditRec)
    } catch (_) {}
  }

  e.next()
}, 'users')

onRecordUpdate((e) => {
  const collectionName = e.record?.collection()?.name || e.collection?.name || ''
  if (collectionName === 'users') {
    const originalRecord = e.record.original ? e.record.original() : null
    const oldRole = originalRecord ? originalRecord.getString('role') : ''
    const oldAtivo = originalRecord ? originalRecord.getBool('ativo') : false
    const newRole = e.record.getString('role')
    const newAtivo = e.record.getBool('ativo')

    // Se o usuário era um administrador ativo e está sendo desativado ou rebaixado de perfil
    if (oldRole === 'Administrador' && oldAtivo && (newRole !== 'Administrador' || !newAtivo)) {
      const activeAdmins = $app.findRecordsByFilter(
        'users',
        "role = 'Administrador' && ativo = true && id != '" + e.record.id + "'",
        '',
        1,
        0,
      )
      if (!activeAdmins || activeAdmins.length === 0) {
        throw new BadRequestError(
          'O sistema deve manter ao menos um administrador ativo. Não é permitido desativar ou rebaixar o único administrador.',
        )
      }
    }
  }

  e.next()
}, 'users')
