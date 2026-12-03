import { useEffect, useId } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, X, Inbox } from 'lucide-react'
import { STATUS } from '../lib/formato'

export function cx(...c) { return c.filter(Boolean).join(' ') }

/* Botões --------------------------------------------------------------- */
const VARIANTES = {
  primario: 'bg-marca text-white hover:bg-blue-800 shadow-sm',
  secundario: 'bg-white text-texto border border-borda hover:border-marca-claro hover:text-marca',
  perigo: 'bg-white text-red-700 border border-red-200 hover:bg-red-50',
  sucesso: 'bg-green-600 text-white hover:bg-green-700 shadow-sm',
  fantasma: 'text-texto-2 hover:text-marca hover:bg-marca-fundo',
}

export function Botao({ variante = 'primario', tamanho = 'md', carregando, icone: Icone, className, children, para, href, ...props }) {
  const tam = tamanho === 'sm' ? 'h-8 px-3 text-sm gap-1.5' : 'h-10 px-4 text-sm gap-2'
  const classe = cx('inline-flex items-center justify-center rounded-xl font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-claro',
    tam, VARIANTES[variante], className)
  const conteudo = <>{carregando ? <Loader2 className="size-4 animate-spin" /> : Icone && <Icone className="size-4" />}{children}</>
  // Navegação vira link de verdade (nada de <button> dentro de <a>)
  if (para) return <Link to={para} className={classe} {...props}>{conteudo}</Link>
  if (href) return <a href={href} target="_blank" rel="noreferrer" className={classe} {...props}>{conteudo}</a>
  return <button {...props} disabled={props.disabled || carregando} className={classe}>{conteudo}</button>
}

/* Cartões e títulos ---------------------------------------------------- */
export function Cartao({ className, children, ...p }) {
  return <div {...p} className={cx('rounded-2xl border border-borda bg-white', className)}>{children}</div>
}

export function Cabecalho({ titulo, subtitulo, acoes, voltar }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {voltar}
        <h1 className="text-2xl font-bold tracking-tight text-marca">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-sm text-texto-2">{subtitulo}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  )
}

export function TituloSecao({ children, acao }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-base font-bold">{children}</h2>
      {acao}
    </div>
  )
}

/* Formulário ----------------------------------------------------------- */
export function Campo({ rotulo, dica, erro, children, className }) {
  const id = useId()
  const filho = typeof children === 'function' ? children(id) : children
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {rotulo && <label htmlFor={id} className="text-sm font-semibold">{rotulo}</label>}
      {filho}
      {dica && !erro && <p className="text-xs text-texto-2">{dica}</p>}
      {erro && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  )
}

const BASE_INPUT = 'h-10 w-full rounded-xl border border-borda bg-white px-3 text-sm outline-none transition focus:border-marca-claro focus:ring-3 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-texto-2'

export function Entrada({ className, ...p }) {
  return <input {...p} className={cx(BASE_INPUT, className)} />
}

export function Selecao({ className, children, ...p }) {
  return <select {...p} className={cx(BASE_INPUT, 'pr-8', className)}>{children}</select>
}

export function AreaTexto({ className, ...p }) {
  return <textarea rows={3} {...p} className={cx(BASE_INPUT, 'h-auto py-2', className)} />
}

/* Indicadores ---------------------------------------------------------- */
export function StatusBadge({ status, className }) {
  const s = STATUS[status] || { rotulo: status, cor: 'bg-slate-100 text-slate-700' }
  return <span className={cx('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', s.cor, className)}>{s.rotulo}</span>
}

export function Etiqueta({ cor = 'bg-slate-100 text-slate-700', children }) {
  return <span className={cx('inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold', cor)}>{children}</span>
}

export function Carregando({ texto = 'Carregando...' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-texto-2">
      <Loader2 className="size-5 animate-spin text-marca" /> {texto}
    </div>
  )
}

export function Vazio({ icone: Icone = Inbox, titulo, texto, acao }) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-marca-fundo text-marca">
        <Icone className="size-6" />
      </div>
      <p className="font-semibold">{titulo}</p>
      {texto && <p className="mt-1 max-w-sm text-sm text-texto-2">{texto}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  )
}

export function ErroCarga({ erro, tentar }) {
  return (
    <Cartao className="border-red-200 p-6 text-center">
      <p className="font-semibold text-red-700">Não foi possível carregar.</p>
      <p className="mt-1 text-sm text-texto-2">{erro?.message}</p>
      {tentar && <Botao variante="secundario" className="mt-4" onClick={tentar}>Tentar de novo</Botao>}
    </Cartao>
  )
}

/* Abas ---------------------------------------------------------------- */
export function Abas({ abas, atual, onChange }) {
  return (
    <div className="-mx-1 mb-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-borda px-1" role="tablist">
      {abas.map((a) => (
        <button key={a.id} role="tab" aria-selected={atual === a.id} onClick={() => onChange(a.id)}
          className={cx('-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors',
            atual === a.id ? 'border-marca text-marca' : 'border-transparent text-texto-2 hover:text-texto')}>
          {a.icone && <a.icone className="size-4" />}
          {a.rotulo}
          {a.contagem != null && <span className="rounded-full bg-slate-100 px-1.5 text-xs text-texto-2">{a.contagem}</span>}
        </button>
      ))}
    </div>
  )
}

/* Pílulas de filtro ---------------------------------------------------- */
export function Pilulas({ opcoes, valor, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opcoes.map((o) => (
        <button key={o.valor} onClick={() => onChange(o.valor)}
          className={cx('h-8 rounded-full px-3 text-sm font-semibold transition-colors',
            valor === o.valor ? 'bg-marca text-white' : 'border border-borda bg-white text-texto-2 hover:text-marca')}>
          {o.rotulo}
        </button>
      ))}
    </div>
  )
}

/* Modal ---------------------------------------------------------------- */
export function Modal({ aberto, titulo, onFechar, children, rodape, largo }) {
  useEffect(() => {
    if (!aberto) return
    const esc = (e) => e.key === 'Escape' && onFechar()
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [aberto, onFechar])

  if (!aberto) return null
  return (
    <div className="nao-imprimir fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div role="dialog" aria-modal="true" aria-label={titulo}
        className={cx('animar-entrada flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-3xl', largo ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between border-b border-borda px-5 py-4">
          <h2 className="text-lg font-bold">{titulo}</h2>
          <button onClick={onFechar} className="rounded-lg p-1 text-texto-2 hover:bg-slate-100" aria-label="Fechar"><X className="size-5" /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {rodape && <div className="flex flex-wrap justify-end gap-2 border-t border-borda px-5 py-3">{rodape}</div>}
      </div>
    </div>
  )
}

/* Tabela --------------------------------------------------------------- */
export function Tabela({ colunas, linhas, chave, onLinha, vazio }) {
  if (!linhas?.length) return vazio || <Vazio titulo="Nada por aqui" />
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-borda text-xs uppercase tracking-wide text-texto-2">
            {colunas.map((c) => <th key={c.titulo} className={cx('px-3 py-2.5 font-semibold', c.direita && 'text-right', c.classe)}>{c.titulo}</th>)}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, i) => (
            <tr key={chave ? chave(l) : i} onClick={onLinha ? () => onLinha(l) : undefined}
              className={cx('border-b border-borda/70 last:border-0', onLinha && 'cursor-pointer hover:bg-marca-fundo/60')}>
              {colunas.map((c) => (
                <td key={c.titulo} className={cx('px-3 py-2.5 align-middle', c.direita && 'text-right tabular', c.classe)}>
                  {c.render ? c.render(l) : l[c.campo] ?? '-'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* Métrica -------------------------------------------------------------- */
export function Metrica({ icone: Icone, rotulo, valor, contexto, cor = 'azul', onClick }) {
  const cores = {
    azul: 'bg-blue-50 text-marca', verde: 'bg-green-50 text-green-700',
    vermelho: 'bg-red-50 text-red-600', cinza: 'bg-slate-100 text-slate-600', ambar: 'bg-amber-50 text-amber-700',
  }
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className={cx('flex w-full items-start gap-3 rounded-2xl border border-borda bg-white p-4 text-left', onClick && 'transition hover:border-marca-claro')}>
      <div className={cx('grid size-10 shrink-0 place-items-center rounded-xl', cores[cor])}><Icone className="size-5" /></div>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-texto-2">{rotulo}</p>
        <p className="tabular text-2xl font-bold">{valor}</p>
        {contexto && <p className="text-xs text-texto-2">{contexto}</p>}
      </div>
    </Tag>
  )
}

/* Linha rótulo/valor --------------------------------------------------- */
export function Info({ rotulo, children }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-texto-2">{rotulo}</dt>
      <dd className="mt-0.5 text-sm">{children || '-'}</dd>
    </div>
  )
}
