import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, ShieldCheck, Lock, Store, Check } from 'lucide-react'
import { rpc } from '../lib/supabase'
import { mascaraCpf, soDigitos, moeda, dataHora, dataSimples, data, rotuloStatus } from '../lib/formato'
import { Botao, Cartao, Campo, Entrada, StatusBadge, cx } from '../components/ui'
import Logo from '../components/Logo'

const ETAPAS = [
  { rotulo: 'Recebido', status: ['ABERTA'] },
  { rotulo: 'Diagnóstico', status: ['EM_DIAGNOSTICO', 'AGUARDANDO_APROVACAO'] },
  { rotulo: 'Reparo', status: ['APROVADA', 'EM_REPARO', 'AGUARDANDO_PECA'] },
  { rotulo: 'Pronto', status: ['PRONTA'] },
  { rotulo: 'Entregue', status: ['ENTREGUE'] },
]

/**
 * RF31/RNF04: página pública. O cliente informa nº da OS + CPF.
 * A função consultar_os() é SECURITY DEFINER: só devolve dados quando os dois batem,
 * e devolve só o necessário (primeiro nome, sem CPF, sem telefone).
 */
export default function Acompanhar() {
  const [numero, setNumero] = useState('')
  const [cpf, setCpf] = useState('')
  const [buscando, setBuscando] = useState(false)
  const [res, setRes] = useState(undefined) // undefined: nada; null: não achou
  const [erro, setErro] = useState('')

  async function consultar(e) {
    e.preventDefault()
    setErro('')
    if (soDigitos(cpf).length !== 11) return setErro('Digite os 11 números do CPF.')
    setBuscando(true)
    try {
      setRes(await rpc('consultar_os', { p_id_os: Number(numero), p_cpf: cpf }))
    } catch (err) { setErro(err.message) } finally { setBuscando(false) }
  }

  const etapa = res ? ETAPAS.findIndex((x) => x.status.includes(res.status)) : -1

  return (
    <div className="min-h-screen bg-fundo">
      <header className="border-b border-borda bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Logo />
          <Link to="/painel" className="inline-flex items-center gap-1.5 text-sm font-semibold text-texto-2 hover:text-marca"><Store className="size-4" /> Área da loja</Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-3xl font-extrabold tracking-tight text-marca">Acompanhe seu conserto</h1>
        <p className="mt-2 text-texto-2">Digite o número da ordem de serviço (está no seu comprovante) e o seu CPF.</p>

        <Cartao className="mt-6 p-5">
          <form onSubmit={consultar} className="grid gap-4 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
            <Campo rotulo="Nº da OS">{(id) => <Entrada id={id} required inputMode="numeric" value={numero} onChange={(e) => setNumero(soDigitos(e.target.value))} placeholder="Ex.: 21" />}</Campo>
            <Campo rotulo="CPF">{(id) => <Entrada id={id} required inputMode="numeric" value={cpf} onChange={(e) => setCpf(mascaraCpf(e.target.value))} placeholder="000.000.000-00" />}</Campo>
            <Botao type="submit" icone={Search} carregando={buscando}>Consultar</Botao>
          </form>
          {erro && <p className="mt-3 text-sm text-red-600">{erro}</p>}
          <p className="mt-3 flex items-center gap-1.5 text-xs text-texto-2"><Lock className="size-3.5" /> Só mostramos os dados quando o número e o CPF combinam.</p>
        </Cartao>

        {res === null && (
          <Cartao className="mt-4 border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            Não encontramos uma OS com esse número e CPF. Confira os dados do comprovante.
          </Cartao>
        )}

        {res && (
          <div className="animar-entrada mt-6 space-y-4">
            <Cartao className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-texto-2">Olá, {res.cliente}!</p>
                  <p className="text-xl font-bold">OS #{res.id_os} · {res.aparelho}</p>
                  <p className="text-sm text-texto-2">Recebido em {data(res.data_entrada)}{res.previsao_entrega && res.status !== 'ENTREGUE' && ` · previsão ${dataSimples(res.previsao_entrega)}`}</p>
                </div>
                <StatusBadge status={res.status} className="text-sm" />
              </div>

              {res.status === 'CANCELADA' ? (
                <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-800">Esta ordem de serviço foi cancelada. Fale com a loja se tiver dúvida.</p>
              ) : (
                <ol className="mt-6 grid grid-cols-5 gap-1">
                  {ETAPAS.map((x, i) => (
                    <li key={x.rotulo} className="flex flex-col items-center text-center">
                      <span className={cx('grid size-8 place-items-center rounded-full text-sm font-bold',
                        i < etapa || res.status === 'ENTREGUE' ? 'bg-marca text-white' : i === etapa ? 'bg-marca-claro text-white ring-4 ring-blue-100' : 'bg-slate-100 text-texto-2')}>
                        {i < etapa || res.status === 'ENTREGUE' ? <Check className="size-4" /> : i + 1}
                      </span>
                      <span className={cx('mt-1.5 text-xs font-semibold', i <= etapa ? 'text-texto' : 'text-texto-2')}>{x.rotulo}</span>
                    </li>
                  ))}
                </ol>
              )}
              {res.status === 'AGUARDANDO_APROVACAO' && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">O orçamento está pronto e aguarda sua aprovação. Fale com a loja para autorizar o reparo.</p>}
              {res.status === 'PRONTA' && <p className="mt-4 rounded-xl bg-green-50 p-3 text-sm text-green-900">Seu aparelho está pronto para retirada!</p>}
              {res.status === 'ENTREGUE' && res.data_entrega && (
                <p className="mt-4 flex items-center gap-2 rounded-xl bg-green-50 p-3 text-sm text-green-900">
                  <ShieldCheck className="size-4 shrink-0" /> Entregue em {data(res.data_entrega)}. Garantia de {res.garantia_dias} dias a partir dessa data.
                </p>
              )}
            </Cartao>

            {res.itens?.length > 0 && (
              <Cartao className="p-5">
                <h2 className="mb-2 font-bold">Orçamento</h2>
                <ul className="divide-y divide-borda text-sm">
                  {res.itens.map((i, k) => (
                    <li key={k} className="flex justify-between gap-3 py-2">
                      <span>{i.quantidade > 1 && `${i.quantidade}× `}{i.descricao} <span className="text-texto-2">({i.tipo})</span></span>
                      <span className="tabular">{moeda(i.valor * i.quantidade)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="mt-2 space-y-1 border-t border-borda pt-2 text-sm">
                  <div className="flex justify-between font-bold"><dt>Total</dt><dd className="tabular">{moeda(res.valor_total)}</dd></div>
                  <div className="flex justify-between text-texto-2"><dt>Pago</dt><dd className="tabular">{moeda(res.valor_pago)}</dd></div>
                  {Number(res.saldo) > 0 && res.status !== 'CANCELADA' && <div className="flex justify-between text-red-600"><dt>A pagar</dt><dd className="tabular">{moeda(res.saldo)}</dd></div>}
                </dl>
              </Cartao>
            )}

            <Cartao className="p-5">
              <h2 className="mb-3 font-bold">Andamento</h2>
              <ol className="space-y-3">
                {res.historico?.map((h, k) => (
                  <li key={k} className="flex gap-3 text-sm">
                    <span className="tabular w-32 shrink-0 text-texto-2">{dataHora(h.data_hora)}</span>
                    <span><b>{rotuloStatus(h.status)}</b>{h.observacao && <span className="text-texto-2">: {h.observacao}</span>}</span>
                  </li>
                ))}
              </ol>
            </Cartao>
          </div>
        )}

        <p className="mt-10 text-center text-xs text-texto-2">Zezinho Assistência · projeto acadêmico com dados fictícios</p>
      </main>
    </div>
  )
}
