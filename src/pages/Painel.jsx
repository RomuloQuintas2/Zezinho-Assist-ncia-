import { Link, useNavigate } from 'react-router-dom'
import { Wrench, AlertTriangle, PackageCheck, PackageX, Plus, ArrowRight } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useDados, useFuncionario } from '../lib/contexto'
import { moeda, data, ORDEM_STATUS, rotuloStatus } from '../lib/formato'
import { Botao, Cartao, Cabecalho, Metrica, TituloSecao, StatusBadge, Carregando, ErroCarga, Etiqueta, cx } from '../components/ui'

/** RF35: painel com indicadores. Tudo vem de views (vw_painel_indicadores, vw_os_por_status...). */
export default function Painel() {
  const nav = useNavigate()
  const { atual } = useFuncionario()
  const r = useDados(async () => {
    const [ind, porStatus, ultimas, baixo] = await Promise.all([
      q(supabase.from('vw_painel_indicadores').select('*').single()),
      q(supabase.from('vw_os_por_status').select('*')),
      q(supabase.from('vw_os_painel').select('id_os, data_entrada, status, cliente, aparelho, valor_total, atrasada').order('id_os', { ascending: false }).limit(8)),
      q(supabase.from('vw_pecas_estoque_baixo').select('*').limit(8)),
    ])
    return { ind, porStatus, ultimas, baixo }
  })

  if (r.carregando && !r.dados) return <Carregando />
  if (r.erro) return <ErroCarga erro={r.erro} tentar={r.recarregar} />
  const { ind, porStatus, ultimas, baixo } = r.dados
  const qtd = Object.fromEntries(porStatus.map((s) => [s.status, Number(s.quantidade)]))
  const maior = Math.max(1, ...Object.values(qtd))
  const mes = new Date().toLocaleDateString('pt-BR', { month: 'long', timeZone: 'America/Recife' })

  return (
    <>
      <Cabecalho titulo={atual ? `Olá, ${atual.nome.split(' ')[0]}!` : 'Início'} subtitulo="Resumo da assistência agora"
        acoes={<Botao para="/ordens/nova" icone={Plus}>Nova OS</Botao>} />

      <Cartao className="mb-4 p-5">
        <p className="text-sm font-semibold text-texto-2">Faturamento de {mes} (OS entregues)</p>
        <p className="tabular text-4xl font-extrabold tracking-tight text-marca">{moeda(ind.faturamento_mes)}</p>
        <p className="mt-1 text-sm text-texto-2">Recebido no mês: <b className="text-texto">{moeda(ind.recebido_mes)}</b></p>
      </Cartao>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metrica icone={Wrench} rotulo="OS em andamento" valor={ind.os_abertas} contexto="Abertas até prontas" onClick={() => nav('/ordens?status=ANDAMENTO')} />
        <Metrica icone={AlertTriangle} cor="vermelho" rotulo="Atrasadas" valor={ind.os_atrasadas} contexto="Passaram da previsão" onClick={() => nav('/ordens?atrasadas=1')} />
        <Metrica icone={PackageCheck} cor="verde" rotulo="Prontas para retirar" valor={ind.os_prontas} contexto="Avise o cliente" onClick={() => nav('/ordens?status=PRONTA')} />
        <Metrica icone={PackageX} cor="ambar" rotulo="Peças em falta" valor={ind.pecas_estoque_baixo} contexto="No mínimo ou abaixo" onClick={() => nav('/estoque?aba=pecas')} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Cartao className="overflow-hidden lg:col-span-3">
          <div className="px-5 pt-5"><TituloSecao acao={<Link to="/ordens" className="inline-flex items-center gap-1 text-sm font-semibold text-marca">Ver todas <ArrowRight className="size-4" /></Link>}>Últimas OS</TituloSecao></div>
          <ul className="divide-y divide-borda">
            {ultimas.map((o) => (
              <li key={o.id_os}>
                <Link to={`/ordens/${o.id_os}`} className="flex items-center gap-3 px-5 py-3 hover:bg-marca-fundo/60">
                  <span className="w-12 font-bold text-marca">#{o.id_os}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{o.cliente}</p>
                    <p className="truncate text-xs text-texto-2">{o.aparelho} · {data(o.data_entrada)}</p>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={o.status} />
                    {o.atrasada && <p className="mt-0.5 text-xs font-semibold text-red-600">atrasada</p>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Cartao>

        <div className="space-y-4 lg:col-span-2">
          <Cartao className="p-5">
            <TituloSecao>OS por status</TituloSecao>
            <ul className="space-y-2">
              {ORDEM_STATUS.map((s) => (
                <li key={s}>
                  <Link to={`/ordens?status=${s}`} className="group flex items-center gap-2 text-sm">
                    <span className="w-36 shrink-0 truncate text-texto-2 group-hover:text-marca">{rotuloStatus(s)}</span>
                    <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <span className={cx('block h-full rounded-full', s === 'CANCELADA' ? 'bg-red-300' : 'bg-marca-claro')} style={{ width: `${((qtd[s] || 0) / maior) * 100}%` }} />
                    </span>
                    <span className="tabular w-6 text-right font-semibold">{qtd[s] || 0}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Cartao>

          <Cartao className="p-5">
            <TituloSecao acao={<Link to="/estoque?aba=pecas" className="text-sm font-semibold text-marca">Estoque</Link>}>Comprar logo</TituloSecao>
            {!baixo.length ? <p className="text-sm text-texto-2">Estoque em dia.</p> : (
              <ul className="space-y-2 text-sm">
                {baixo.map((p) => (
                  <li key={p.id_peca} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{p.nome}</span>
                    <Etiqueta cor={p.qtd_estoque === 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}>{p.qtd_estoque} / mín. {p.estoque_minimo}</Etiqueta>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>
      </div>
    </>
  )
}
