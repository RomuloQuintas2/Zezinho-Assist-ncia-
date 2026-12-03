import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { Carregando } from './components/ui'
import Acompanhar from './pages/Acompanhar'

// Páginas carregadas sob demanda (a página pública fica leve)
const Painel = lazy(() => import('./pages/Painel'))
const Ordens = lazy(() => import('./pages/os/Ordens'))
const NovaOS = lazy(() => import('./pages/os/NovaOS'))
const DetalheOS = lazy(() => import('./pages/os/DetalheOS'))
const Comprovante = lazy(() => import('./pages/os/Comprovante'))
const Clientes = lazy(() => import('./pages/Clientes'))
const DetalheCliente = lazy(() => import('./pages/DetalheCliente'))
const Estoque = lazy(() => import('./pages/estoque/Estoque'))
const Funcionarios = lazy(() => import('./pages/Funcionarios'))
const Relatorios = lazy(() => import('./pages/Relatorios'))
const Banco = lazy(() => import('./pages/Banco'))

function Inicio() {
  // Quem já escolheu um funcionário neste aparelho vai direto ao painel
  return <Navigate to={localStorage.getItem('zezinho.funcionario') ? '/painel' : '/acompanhar'} replace />
}

export default function App() {
  return (
    <Suspense fallback={<Carregando />}>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/acompanhar" element={<Acompanhar />} />
        <Route path="/ordens/:id/comprovante" element={<Comprovante />} />
        <Route element={<Layout />}>
          <Route path="/painel" element={<Painel />} />
          <Route path="/ordens" element={<Ordens />} />
          <Route path="/ordens/nova" element={<NovaOS />} />
          <Route path="/ordens/:id" element={<DetalheOS />} />
          <Route path="/clientes" element={<Clientes />} />
          <Route path="/clientes/:id" element={<DetalheCliente />} />
          <Route path="/estoque" element={<Estoque />} />
          <Route path="/funcionarios" element={<Funcionarios />} />
          <Route path="/relatorios" element={<Relatorios />} />
          <Route path="/banco" element={<Banco />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
