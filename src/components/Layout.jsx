import { useState } from 'react'
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom'
import {
  LayoutDashboard, Wrench, Users, Package, UserCog, BarChart3, Database, Search, MoreHorizontal, X, UserCircle2,
} from 'lucide-react'
import Logo from './Logo'
import { cx } from './ui'
import { useFuncionario } from '../lib/contexto'
import { CARGOS } from '../lib/formato'

const MENU = [
  { grupo: 'Operação', itens: [
    { para: '/painel', rotulo: 'Início', icone: LayoutDashboard },
    { para: '/ordens', rotulo: 'Ordens de serviço', curto: 'Ordens', icone: Wrench },
    { para: '/clientes', rotulo: 'Clientes', icone: Users },
    { para: '/estoque', rotulo: 'Estoque e catálogo', curto: 'Estoque', icone: Package },
  ] },
  { grupo: 'Gestão', itens: [
    { para: '/funcionarios', rotulo: 'Funcionários', icone: UserCog },
    { para: '/relatorios', rotulo: 'Relatórios', icone: BarChart3 },
  ] },
  { grupo: 'Acadêmico', itens: [
    { para: '/banco', rotulo: 'Banco de dados', icone: Database },
  ] },
]
const TODOS = MENU.flatMap((g) => g.itens)
const PRINCIPAIS = TODOS.slice(0, 4)

function SeletorFuncionario({ compacto }) {
  const { funcionarios, id, escolher } = useFuncionario()
  return (
    <label className={cx('flex items-center gap-2 rounded-xl border bg-white px-2.5', id ? 'border-borda' : 'border-amber-300 bg-amber-50')}>
      <UserCircle2 className={cx('size-5 shrink-0', id ? 'text-marca' : 'text-amber-600')} />
      <span className="sr-only">Funcionário em atendimento</span>
      <div className="flex min-w-0 flex-col py-1">
        {!compacto && <span className="text-[11px] font-semibold leading-tight text-texto-2">Funcionário em atendimento</span>}
        <select value={id || ''} onChange={(e) => escolher(Number(e.target.value) || null)}
          className="max-w-[200px] truncate bg-transparent text-sm font-semibold outline-none">
          <option value="">Escolha quem está atendendo</option>
          {funcionarios.map((f) => (
            <option key={f.id_funcionario} value={f.id_funcionario}>{f.nome} ({CARGOS[f.cargo]})</option>
          ))}
        </select>
      </div>
    </label>
  )
}

function ItemMenu({ item, onClick }) {
  return (
    <NavLink to={item.para} onClick={onClick}
      className={({ isActive }) => cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
        isActive ? 'bg-marca text-white' : 'text-texto-2 hover:bg-marca-fundo hover:text-marca')}>
      <item.icone className="size-[18px]" /> {item.rotulo}
    </NavLink>
  )
}

export default function Layout() {
  const [gaveta, setGaveta] = useState(false)
  const local = useLocation()
  const maisAtivo = !PRINCIPAIS.some((i) => local.pathname.startsWith(i.para))

  return (
    <div className="min-h-screen md:pl-64">
      {/* Barra lateral (computador) */}
      <aside className="nao-imprimir fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-borda bg-white md:flex">
        <div className="px-5 pb-4 pt-5"><Link to="/painel"><Logo /></Link></div>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          {MENU.map((g) => (
            <div key={g.grupo}>
              <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-texto-2/80">{g.grupo}</p>
              <div className="space-y-0.5">{g.itens.map((i) => <ItemMenu key={i.para} item={i} />)}</div>
            </div>
          ))}
        </nav>
        <div className="border-t border-borda p-3">
          <Link to="/acompanhar" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-texto-2 hover:bg-marca-fundo hover:text-marca">
            <Search className="size-[18px]" /> Página do cliente
          </Link>
        </div>
      </aside>

      {/* Topo */}
      <header className="nao-imprimir sticky top-0 z-30 border-b border-borda bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 md:px-8">
          <Link to="/painel" className="md:hidden"><Logo compacto /></Link>
          <div className="hidden text-sm text-texto-2 md:block">Assistência técnica de eletrônicos</div>
          <SeletorFuncionario />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 md:px-8 md:pb-12">
        <Outlet />
      </main>

      {/* Barra inferior (celular) */}
      <nav className="nao-imprimir fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-borda bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {PRINCIPAIS.map((i) => (
          <NavLink key={i.para} to={i.para}
            className={({ isActive }) => cx('flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold', isActive ? 'text-marca' : 'text-texto-2')}>
            <i.icone className="size-5" /> {i.curto || i.rotulo}
          </NavLink>
        ))}
        <button onClick={() => setGaveta(true)} className={cx('flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold', maisAtivo ? 'text-marca' : 'text-texto-2')}>
          <MoreHorizontal className="size-5" /> Mais
        </button>
      </nav>

      {gaveta && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 md:hidden" onClick={() => setGaveta(false)}>
          <div className="animar-entrada absolute inset-x-0 bottom-0 rounded-t-3xl bg-white p-4 pb-8" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-bold">Mais opções</p>
              <button onClick={() => setGaveta(false)} aria-label="Fechar"><X className="size-5" /></button>
            </div>
            <div className="space-y-1">
              {TODOS.slice(4).map((i) => <ItemMenu key={i.para} item={i} onClick={() => setGaveta(false)} />)}
              <ItemMenu item={{ para: '/acompanhar', rotulo: 'Página do cliente', icone: Search }} onClick={() => setGaveta(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
