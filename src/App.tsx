import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import Index from './pages/Index'
import Portfolio from './pages/Portfolio'
import Projeto from './pages/Projeto'
import Equipe from './pages/Equipe'
import NotFound from './pages/NotFound'
import Layout from './components/Layout'
import Protegido from './components/Protegido'

// IMPORTANTE: as telas contêm título de tarefa com nome de paciente.
// Tudo passa por <Protegido>, que exige sessão antes de renderizar.
const App = () => (
  <BrowserRouter>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Protegido>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Index />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/projetos/:group" element={<Projeto />} />
            <Route path="/equipe" element={<Equipe />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Protegido>
    </TooltipProvider>
  </BrowserRouter>
)

export default App
