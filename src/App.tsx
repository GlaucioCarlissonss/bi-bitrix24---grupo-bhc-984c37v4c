import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import Painel from './pages/Painel'
import Projetos from './pages/Projetos'
import Equipe from './pages/Equipe'
import Coletas from './pages/Coletas'
import EnviarDados from './pages/EnviarDados'
import Entrar from './pages/Entrar'
import NotFound from './pages/NotFound'
import Layout from './components/Layout'
import { useSessao } from './lib/auth'

/* IMPORTANTE: as telas mostram título de tarefa, que pode conter nome de paciente.
   Sem sessão válida, nenhuma rota interna renderiza — cai na tela de entrada. */
function App() {
  const usuario = useSessao()

  if (!usuario) {
    return (
      <BrowserRouter>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <Routes>
            <Route path="/entrar" element={<Entrar />} />
            <Route path="*" element={<Navigate to="/entrar" replace />} />
          </Routes>
        </TooltipProvider>
      </BrowserRouter>
    )
  }

  return (
    <BrowserRouter>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Painel />} />
            <Route path="/projetos" element={<Projetos />} />
            <Route path="/projetos/:group" element={<Projetos />} />
            <Route path="/equipe" element={<Equipe />} />
            <Route path="/coletas" element={<Coletas />} />
            <Route path="/enviar" element={<EnviarDados />} />
            <Route path="/entrar" element={<Navigate to="/" replace />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </TooltipProvider>
    </BrowserRouter>
  )
}

export default App
