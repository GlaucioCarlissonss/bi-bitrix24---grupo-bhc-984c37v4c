/* Layout do painel: marca do Grupo BHC, navegação e saída da sessão. */
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { BarChart3, Database, LayoutDashboard, LogOut, Upload, Users } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { sair } from '@/lib/auth'
import { Button } from '@/components/ui/button'

const abas = [
  { para: '/', rotulo: 'Painel', icone: LayoutDashboard, exato: true },
  { para: '/projetos', rotulo: 'Projetos', icone: BarChart3, exato: false },
  { para: '/equipe', rotulo: 'Equipe', icone: Users, exato: false },
  { para: '/coletas', rotulo: 'Coletas', icone: Database, exato: false },
  { para: '/enviar', rotulo: 'Enviar dados', icone: Upload, exato: false },
]

export default function Layout() {
  const navegar = useNavigate()

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b bg-[#0F172A] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div>
              <p className="text-sm font-semibold leading-tight tracking-tight">
                Grupo BHC · Gestão de TI
              </p>
              <p className="text-[10px] leading-tight text-slate-400">
                Tarefas, projetos e equipes — Bitrix24
              </p>
            </div>
            <nav className="flex flex-wrap items-center gap-0.5">
              {abas.map(({ para, rotulo, icone: Icone, exato }) => (
                <NavLink
                  key={para}
                  to={para}
                  end={exato}
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
                      isActive
                        ? 'bg-white/15 font-medium text-white'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <Icone className="h-3.5 w-3.5" />
                  {rotulo}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-1">
            <span className="hidden max-w-[180px] truncate text-[11px] text-slate-400 sm:block">
              {pb.authStore.record?.email}
            </span>
            <Button
              size="sm"
              variant="ghost"
              title="Sair"
              className="text-slate-300 hover:bg-white/10 hover:text-white"
              onClick={() => {
                sair()
                navegar('/entrar')
              }}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-3 py-3 sm:px-6 sm:py-5">
        <Outlet />
      </main>
      <footer className="mx-auto max-w-7xl px-3 pb-6 text-center text-[11px] leading-relaxed text-muted-foreground sm:px-6">
        Fonte: Bitrix24 do Grupo BHC · coleta diária às 03:00 (America/Sao_Paulo) · o painel só lê
        <br className="hidden sm:block" />
        Nenhuma tarefa é criada, alterada ou fechada por este painel.
      </footer>
    </div>
  )
}
