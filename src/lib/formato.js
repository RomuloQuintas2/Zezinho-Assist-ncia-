const fmtMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const FUSO = 'America/Recife'

export const moeda = (v) => fmtMoeda.format(Number(v || 0))

/** Data e hora (timestamptz) em dd/mm/aaaa. */
export function data(v) {
  if (!v) return '-'
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return dataSimples(v)
  return new Date(v).toLocaleDateString('pt-BR', { timeZone: FUSO })
}

/** Data e hora em dd/mm/aaaa hh:mm. */
export function dataHora(v) {
  if (!v) return '-'
  return new Date(v).toLocaleString('pt-BR', {
    timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

/** Coluna DATE ('2026-12-03') sem conversão de fuso. */
export function dataSimples(v) {
  if (!v) return '-'
  const [a, m, d] = v.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

/** Hoje no fuso da loja, no formato aaaa-mm-dd (para inputs type=date). */
export function hojeISO(somarDias = 0) {
  const d = new Date(Date.now() + somarDias * 86400000)
  return d.toLocaleDateString('en-CA', { timeZone: FUSO })
}

export const soDigitos = (v) => (v || '').replace(/\D/g, '')

export function cpf(v) {
  const d = soDigitos(v)
  if (d.length !== 11) return v || ''
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

export function mascaraCpf(v) {
  const d = soDigitos(v).slice(0, 11)
  return d
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2')
}

export function telefone(v) {
  const d = soDigitos(v)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return v || ''
}

export function cnpj(v) {
  const d = soDigitos(v)
  if (d.length !== 14) return v || '-'
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}

/** Rótulos e cores dos status da OS. */
export const STATUS = {
  ABERTA:               { rotulo: 'Aberta',               cor: 'bg-slate-100 text-slate-700' },
  EM_DIAGNOSTICO:       { rotulo: 'Em diagnóstico',       cor: 'bg-sky-100 text-sky-800' },
  AGUARDANDO_APROVACAO: { rotulo: 'Aguardando aprovação', cor: 'bg-amber-100 text-amber-800' },
  APROVADA:             { rotulo: 'Aprovada',             cor: 'bg-indigo-100 text-indigo-800' },
  EM_REPARO:            { rotulo: 'Em reparo',            cor: 'bg-blue-100 text-blue-800' },
  AGUARDANDO_PECA:      { rotulo: 'Aguardando peça',      cor: 'bg-orange-100 text-orange-800' },
  PRONTA:               { rotulo: 'Pronta',               cor: 'bg-green-100 text-green-800' },
  ENTREGUE:             { rotulo: 'Entregue',             cor: 'bg-emerald-50 text-emerald-700' },
  CANCELADA:            { rotulo: 'Cancelada',            cor: 'bg-red-50 text-red-700' },
}
export const ORDEM_STATUS = Object.keys(STATUS)
export const rotuloStatus = (s) => STATUS[s]?.rotulo || s

export const CARGOS = { GERENTE: 'Gerente', ATENDENTE: 'Atendente', TECNICO: 'Técnico' }
export const FORMAS = { DINHEIRO: 'Dinheiro', PIX: 'PIX', DEBITO: 'Débito', CREDITO: 'Crédito' }

export const finalizada = (status) => status === 'ENTREGUE' || status === 'CANCELADA'

/** Link do WhatsApp com mensagem pronta (sem API, só abre o app). */
export function linkWhatsapp(tel, texto) {
  const d = soDigitos(tel)
  return `https://wa.me/55${d}?text=${encodeURIComponent(texto)}`
}
