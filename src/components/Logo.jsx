/** Logotipo: círculo azul com chave de boca branca + nome em dois tons de azul. */
export function LogoIcone({ className = 'size-9' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill="#1D4ED8" />
      <path d="M41.5 16.5a9 9 0 0 0-11.7 11.1L17.6 39.8a3.6 3.6 0 1 0 5.1 5.1l12.2-12.2a9 9 0 0 0 11.1-11.7l-5.3 5.3-4.4-.7-.7-4.4z" fill="#fff" />
    </svg>
  )
}

export default function Logo({ compacto = false }) {
  return (
    <span className="inline-flex items-center gap-2.5" aria-label="Zezinho Assistência">
      <LogoIcone />
      {!compacto && (
        <span className="leading-none">
          <span className="block text-lg font-extrabold tracking-tight text-marca">Zezinho</span>
          <span className="block text-xs font-bold uppercase tracking-[0.18em] text-marca-claro">Assistência</span>
        </span>
      )}
    </span>
  )
}
