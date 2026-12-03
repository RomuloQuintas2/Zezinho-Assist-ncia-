import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Search, AlertTriangle, FilterX, Wrench } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { useDados } from '../../lib/contexto'
import { moeda, data, dataSimples, ORDEM_STATUS, rotuloStatus } from '../../lib/formato'
import {
  Botao, Cartao, Cabecalho, Campo, Entrada, Selecao, StatusBadge, Carregando, Vazio, ErroCarga, Etiqueta,
} from '../../components/ui'

const VAZIO = { status: '', tecnico: '', categoria: '', cliente: '', de: '', ate: '', numero: '', atrasadas: '' }

/** RF20: lista de OS com filtros. Lê a view vw_os_painel. */
export default function Ordens() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const filtros = { ...VAZIO, ...Object.fromEntries(params) }
  const [cliente, setCliente] = useState(filtros.cliente)
  const [numero, setNumero] = useState(filtros.numero)

  const set = (campo, valor) => {
    const novo = { ...filtros, [campo]: valor }
    setParams(Object.fromEntries(Object.entries(novo).filter(([, v]) => v)), { replace: true })
  }

  // Digitação com atraso para não consultar a cada tecla
  useEffect(() => {
    const t = setTimeout(() => { if (cliente !== filtros.cliente) set('cliente', cliente) }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cliente])
  useEffect(() => {
    const t = setTimeout(() => { if (numero !== filtros.numero) set('numero', numero) }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numero])

  const apoio = useDados(async () => {
    const [tecnicos, categorias] = await Promise.all([
      q(supabase.from('funcionario').select('id_funcionario, nome').eq('cargo', 'TECNICO').order('nome')),
      q(supabase.from('categoria').select('id_categoria, nome').order('nome')),
    ])
    return { tecnicos, categorias }
  })

  const chave = params.toString()
  const lista = useDados(async () => {
    let c = supabase.from('vw_os_painel')
      .select('id_os, data_entrada, status, previsao_entrega, cliente, aparelho, categoria, tecnico, atrasada, valor_total, saldo')
      .order('id_os', { ascending: false })
    if (filtros.numero) c = c.eq('id_os', Number(filtros.numero) || 0)
    if (filtros.status === 'ANDAMENTO') c = c.not('status', 'in', '(ENTREGUE,CANCELADA)')
    else if (filtros.status) c = c.eq('status', filtros.status)
    if (filtros.tecnico) c = c.eq('id_tecnico', filtros.tecnico)
    if (filtros.categoria) c = c.eq('id_categoria', filtros.categoria)
    if (filtros.cliente) c = c.ilike('cliente', `%${filtros.cliente}%`)
    if (filtros.de) c = c.gte('data_entrada', `${filtros.de}T00:00:00-03:00`)
    if (filtros.ate) c = c.lte('data_entrada', `${filtros.ate}T23:59:59-03:00`)
    if (filtros.atrasadas) c = c.eq('atrasada', true)
    return q(c.limit(300))
  }, [chave])

  const temFiltro = Object.values(filtros).some(Boolean)

  return (
    <>
      <Cabecalho titulo="Ordens de serviço" subtitulo="Consulta na view vw_os_painel (JOIN de 7 tabelas + totais com SUM)"
        acoes={<Botao para="/ordens/nova" icone={Plus}>Nova OS</Botao>} />

      <Cartao className="mb-4 p-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
          <Campo rotulo="Nº da OS">{(id) => (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 size-4 text-texto-2" />
              <Entrada id={id} inputMode="numeric" value={numero} onChange={(e) => setNumero(e.target.value.replace(/\D/g, ''))} className="pl-9" placeholder="Ex.: 21" />
            </div>)}
          </Campo>
          <Campo rotulo="Status">{(id) => (
            <Selecao id={id} value={filtros.status} onChange={(e) => set('status', e.target.value)}>
              <option value="">Todos</option>
              <option value="ANDAMENTO">Em andamento</option>
              {ORDEM_STATUS.map((s) => <option key={s} value={s}>{rotuloStatus(s)}</option>)}
            </Selecao>)}
          </Campo>
          <Campo rotulo="Técnico">{(id) => (
            <Selecao id={id} value={filtros.tecnico} onChange={(e) => set('tecnico', e.target.value)}>
              <option value="">Todos</option>
              {apoio.dados?.tecnicos.map((t) => <option key={t.id_funcionario} value={t.id_funcionario}>{t.nome}</option>)}
            </Selecao>)}
          </Campo>
          <Campo rotulo="Categoria">{(id) => (
            <Selecao id={id} value={filtros.categoria} onChange={(e) => set('categoria', e.target.value)}>
              <option value="">Todas</option>
              {apoio.dados?.categorias.map((c) => <option key={c.id_categoria} value={c.id_categoria}>{c.nome}</option>)}
            </Selecao>)}
          </Campo>
          <Campo rotulo="Cliente">{(id) => (
            <Entrada id={id} value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Nome" />)}
          </Campo>
          <Campo rotulo="Entrada de">{(id) => <Entrada id={id} type="date" value={filtros.de} onChange={(e) => set('de', e.target.value)} />}</Campo>
          <Campo rotulo="até">{(id) => <Entrada id={id} type="date" value={filtros.ate} onChange={(e) => set('ate', e.target.value)} />}</Campo>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-marca" checked={!!filtros.atrasadas} onChange={(e) => set('atrasadas', e.target.checked ? '1' : '')} />
            Só atrasadas
          </label>
          {temFiltro && (
            <Botao variante="fantasma" tamanho="sm" icone={FilterX} onClick={() => { setCliente(''); setNumero(''); setParams({}) }}>Limpar filtros</Botao>
          )}
          {lista.dados && <span className="ml-auto text-sm text-texto-2">{lista.dados.length} OS encontrada(s)</span>}
        </div>
      </Cartao>

      {lista.carregando && !lista.dados ? <Carregando /> : lista.erro ? <ErroCarga erro={lista.erro} tentar={lista.recarregar} /> : (
        <Cartao className="overflow-hidden">
          {!lista.dados.length ? (
            <Vazio icone={Wrench} titulo="Nenhuma OS encontrada" texto={temFiltro ? 'Tente mudar ou limpar os filtros.' : 'Abra a primeira ordem de serviço.'} />
          ) : (
            <>
              {/* Computador: tabela */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-borda text-xs uppercase tracking-wide text-texto-2">
                      <th className="px-4 py-3">Nº</th><th className="px-3 py-3">Entrada</th><th className="px-3 py-3">Cliente / aparelho</th>
                      <th className="px-3 py-3">Técnico</th><th className="px-3 py-3">Previsão</th><th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lista.dados.map((o) => (
                      <tr key={o.id_os} onClick={() => nav(`/ordens/${o.id_os}`)} className="cursor-pointer border-b border-borda/70 last:border-0 hover:bg-marca-fundo/60">
                        <td className="px-4 py-3 font-bold text-marca">#{o.id_os}</td>
                        <td className="px-3 py-3 tabular">{data(o.data_entrada)}</td>
                        <td className="px-3 py-3"><p className="font-semibold">{o.cliente}</p><p className="text-xs text-texto-2">{o.aparelho} · {o.categoria}</p></td>
                        <td className="px-3 py-3">{o.tecnico || <span className="text-texto-2">Sem técnico</span>}</td>
                        <td className="px-3 py-3 tabular">
                          {dataSimples(o.previsao_entrega)}
                          {o.atrasada && <span className="ml-1.5"><Etiqueta cor="bg-red-100 text-red-700">Atrasada</Etiqueta></span>}
                        </td>
                        <td className="px-3 py-3"><StatusBadge status={o.status} /></td>
                        <td className="px-4 py-3 text-right tabular">
                          <p className="font-semibold">{moeda(o.valor_total)}</p>
                          {Number(o.saldo) > 0 && o.status !== 'CANCELADA' && <p className="text-xs text-red-600">saldo {moeda(o.saldo)}</p>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Celular: cartões */}
              <ul className="divide-y divide-borda md:hidden">
                {lista.dados.map((o) => (
                  <li key={o.id_os}>
                    <Link to={`/ordens/${o.id_os}`} className="block px-4 py-3 active:bg-marca-fundo">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-marca">OS #{o.id_os}</span>
                        <StatusBadge status={o.status} />
                      </div>
                      <p className="mt-1 font-semibold">{o.cliente}</p>
                      <p className="text-sm text-texto-2">{o.aparelho}</p>
                      <div className="mt-1 flex items-center justify-between text-xs text-texto-2">
                        <span>Entrada {data(o.data_entrada)}{o.atrasada && <span className="ml-1 font-semibold text-red-600"><AlertTriangle className="inline size-3" /> atrasada</span>}</span>
                        <span className="tabular font-semibold text-texto">{moeda(o.valor_total)}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Cartao>
      )}
    </>
  )
}
