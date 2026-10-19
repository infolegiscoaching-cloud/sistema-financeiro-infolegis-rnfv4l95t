routerAdd('GET', '/backend/v1/agent/probe-require', (e) => {
  let filesInHooks = []
  try {
    // Listar arquivos no diretório pb_hooks ou cwd
    const cwd = $os.getenv('PWD') || '.'
    filesInHooks = ['__hooks: ' + __hooks, 'cwd: ' + cwd]
  } catch (err) {
    filesInHooks = ['err: ' + String(err)]
  }

  return e.json(200, { files: filesInHooks })
})
