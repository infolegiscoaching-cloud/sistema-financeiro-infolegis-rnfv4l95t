/* 404 Page - Displays when a user attempts to access a non-existent route - translate to the language of the user */
import { useLocation } from 'react-router-dom'
import { useEffect } from 'react'

const NotFound = () => {
  const location = useLocation()

  useEffect(() => {
    console.error('404 Error: User attempted to access non-existent route:', location.pathname)
  }, [location.pathname])

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB] p-4">
      <div className="text-center max-w-md bg-white p-8 rounded-xl border border-[#E5E9F0] shadow-sm">
        <h1 className="text-5xl font-extrabold text-[#0F4C81] mb-3">404</h1>
        <h2 className="text-lg font-bold text-slate-800 mb-2">Página não encontrada</h2>
        <p className="text-sm text-slate-500 mb-6">
          O endereço solicitado não existe ou foi transferido.
        </p>
        <a
          href="/"
          className="inline-flex items-center px-4 py-2 rounded-lg bg-[#0F4C81] text-white text-xs font-semibold hover:bg-[#0C3D68] transition-colors"
        >
          Retornar ao Painel Principal
        </a>
      </div>
    </div>
  )
}

export default NotFound
