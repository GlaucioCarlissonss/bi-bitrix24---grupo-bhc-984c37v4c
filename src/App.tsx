/* Rotas do painel. O conteúdo traz título de tarefa que pode conter nome de paciente:
   nada abre sem sessão, por isso toda rota de tela fica dentro do Protegido. */
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import Layout from '@/components/Layout'
import Entrar from '@/pages/Entrar'
import Painel from '@/pages/Painel'
import Projetos from '@/pages/Projetos'
import Equipe from '@/pages/Equipe'
import Coletas from '@/pages/Coletas'
import EnviarDados from '@/pages/EnviarDados'
import Acessos from '@/pages/Acessos'
import TvConfig from '@/pages/TvConfig'
import Paineis from '@/pages/Paineis'
import Tv from '@/pages/Tv'
import NotFound from '@/pages/NotFound'
import { useSessao } from '@/lib/auth'

function Protegido({ children }: { children: React.ReactNode }) {
  const usuario = useSessao()
  const local = useLocation()
  if (!usuario) return <Navigate to="/entrar" replace state={{ de: local.pathname }} />
  return <>{children}</>
}

const App = () => (
  <BrowserRouter>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Routes>
        <Route path="/entrar" element={<Entrar />} />
        {/* O modo TV fica FORA do Protegido e FORA do Layout: a televisão da
            parede não digita senha e não tem menu. A autorização dela é a chave
            do PAINEL no endereço (?k=...), validada pela rota /backend/v1/bhc-tv,
            que devolve apenas agregado. Um link abre um painel; outro link
            abre outro painel. */}
        <Route path="/tv" element={<Tv />} />
        <Route
          element={
            <Protegido>
              <Layout />
            </Protegido>
          }
        >
          <Route path="/" element={<Painel />} />
          <Route path="/projetos" element={<Projetos />} />
          <Route path="/projetos/:group" element={<Projetos />} />
          <Route path="/equipe" element={<Equipe />} />
          <Route path="/atualizacoes" element={<Coletas />} />
          <Route path="/enviar" element={<EnviarDados />} />
          <Route path="/acessos" element={<Acessos />} />
          <Route path="/paineis" element={<Paineis />} />
          <Route path="/tv/config" element={<TvConfig />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </TooltipProvider>
  </BrowserRouter>
)

export default App
