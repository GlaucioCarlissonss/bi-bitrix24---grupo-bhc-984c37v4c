/* Layout do painel: cabeçalho fixo com a marca do Grupo BHC, navegação e
   indicação honesta de quando o dado foi coletado. */
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LayoutDashboard, LogOut, PieChart, Users } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'

const abas = [
  { para: '/', rotulo: 'Painel', icone: LayoutDashboard },
  { para: '/portfolio', rotulo: 'Portfólio', icone: PieChart },
  { para: '/equipe', rotulo: 'Equipe', icone: Users },
]

export default function Layout() {
  const navegar = useNavigate()

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b bg-[#0F172A] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <div>
              <p className="text-sm font-semibold tracking-tight">Grupo BHC · Gestão de TI</p>
              <p className="text-[11px] text-slate-400">
                Painel de tarefas, projetos e equipes — Bitrix24
              </p>
            </div>
            <nav className="flex items-center gap-1">
              {abas.map(({ para, rotulo, icone: Icone }) => (
                <NavLink
                  key={para}
                  to={para}
                  end={para === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors ${
                      isActive
                        ? 'bg-white/15 font-medium text-white'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <Icone className="h-4 w-4" />
                  {rotulo}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-slate-400 sm:block">
              {pb.authStore.record?.email}
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="text-slate-300 hover:bg-white/10 hover:text-white"
              onClick={() => {
                pb.authStore.clear()
                navegar('/')
                window.location.reload()
              }}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>
      <Outlet />
      <footer className="mx-auto max-w-7xl px-4 py-8 text-center text-xs text-muted-foreground sm:px-6">
        Fonte: Bitrix24 do Grupo BHC · sincronização diária às 03:00 (America/Sao_Paulo) · leitura
        apenas no Bitrix
      </footer>
    </div>
  )
}
