import { useState } from 'react'
import { rpc } from '../lib/supabase'
import { useDados } from '../lib/contexto'
import { moeda, hojeISO } from '../lib/formato'
import { Cartao, Cabecalho, Pilulas, Campo, Entrada, Tabela, TituloSecao, Carregando, ErroCarga } from '../components/ui'

const PERIODOS = [
  { valor: '30', rotulo: '30 dias' },
  { valor: '90', rotulo: '90 dias' },
  { valor: 'ano', rotulo: 'Este ano' },
  { valor: 'pers', rotulo: 'Personalizado' },
]

const nomeMes = (d) => {
  const [a, m] = d.split('-')
  return new Date(Number(a), Number(m) - 1, 1).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '')
}
const num = (v) => Number(v || 0)

/** RF33/RF34: relatórios (mais serviços e peças mais usados). Cada bloco é uma função SQL com filtro de período (p_de, p_ate). */
export default function Relatorios() {
  const [periodo, setPeriodo] = useState('90')
  const [de, setDe] = useState(hojeISO(-90))
  const [ate, setAte] = useState(hojeISO())

  const intervalo = periodo === 'pers' ? [de, ate]
    : periodo === 'ano' ? [`${hojeISO().slice(0, 4)}-01-01`, hojeISO()]
      : [hojeISO(-Number(periodo)), hojeISO()]

  const p = { p_de: intervalo[0], p_ate: intervalo[1] }
  const r = useDados(async () => {
    const [fat, prod, serv, pecas] = await Promise.all([
      rpc('relatorio_faturamento', p), rpc('relatorio_produtividade', p), rpc('relatorio_servicos', p), rpc('relatorio_pecas', p),
    ])
    return { fat, prod, serv, pecas }
  }, [p.p_de, p.p_ate])

  const totalS = (r.dados?.fat || []).reduce((s, x) => s + num(x.servicos), 0)
  const totalP = (r.dados?.fat || []).reduce((s, x) => s + num(x.pecas), 0)
  const maior = Math.max(1, ...(r.dados?.fat || []).map((x) => num(x.total)))
  const mesAtual = hojeISO().slice(0, 7)

  return (
    <>
      <Cabecalho titulo="Relatórios" subtitulo="Faturamento e produtividade contam pela data de entrega. Serviços e peças, pela data de entrada (sem as canceladas)." />
      <Cartao className="mb-4 flex flex-wrap items-end gap-3 p-4">
        <Pilulas opcoes={PERIODOS} valor={periodo} onChange={setPeriodo} />
        {periodo === 'pers' && (
          <div className="flex gap-2">
            <Campo rotulo="De">{(id) => <Entrada id={id} type="date" value={de} max={ate} onChange={(e) => setDe(e.target.value)} />}</Campo>
            <Campo rotulo="Até">{(id) => <Entrada id={id} type="date" value={ate} min={de} onChange={(e) => setAte(e.target.value)} />}</Campo>
          </div>
        )}
      </Cartao>

      {r.carregando && !r.dados ? <Carregando /> : r.erro ? <ErroCarga erro={r.erro} tentar={r.recarregar} /> : (
        <div className="space-y-4">
          <Cartao className="p-5">
            <TituloSecao>Faturamento: serviços × peças</TituloSecao>
            <div className="mb-5 grid grid-cols-3 gap-3">
              <div><p className="text-xs font-semibold text-texto-2">Total</p><p className="tabular text-2xl font-extrabold text-marca">{moeda(totalS + totalP)}</p></div>
              <div><p className="text-xs font-semibold text-texto-2">Serviços</p><p className="tabular text-lg font-bold">{moeda(totalS)}</p></div>
              <div><p className="text-xs font-semibold text-texto-2">Peças</p><p className="tabular text-lg font-bold">{moeda(totalP)}</p></div>
            </div>
            {!r.dados.fat.length ? <p className="text-sm text-texto-2">Nenhuma OS entregue no período.</p> : (
              <>
                {/* Único gráfico: barras por mês, mês atual em azul forte */}
                <div className="flex h-48 items-end gap-3 border-b border-borda" role="img" aria-label="Faturamento por mês">
                  {r.dados.fat.map((x) => {
                    const atual = x.mes.slice(0, 7) === mesAtual
                    return (
                      <div key={x.mes} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                        <span className="tabular text-xs font-semibold">{moeda(x.total).replace(',00', '')}</span>
                        <div className="flex w-full max-w-16 flex-col overflow-hidden rounded-t-lg" style={{ height: `${(num(x.total) / maior) * 80}%` }}>
                          <div className={atual ? 'bg-blue-300' : 'bg-blue-200'} style={{ height: `${(num(x.pecas) / Math.max(1, num(x.total))) * 100}%` }} title={`Peças ${moeda(x.pecas)}`} />
                          <div className={atual ? 'flex-1 bg-marca' : 'flex-1 bg-marca-claro'} title={`Serviços ${moeda(x.servicos)}`} />
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div className="mt-1 flex gap-3">{r.dados.fat.map((x) => <span key={x.mes} className="flex-1 text-center text-xs text-texto-2">{nomeMes(x.mes)}</span>)}</div>
                <p className="mt-3 flex gap-4 text-xs text-texto-2">
                  <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-marca" /> Serviços</span>
                  <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-blue-300" /> Peças</span>
                </p>
                <div className="mt-4">
                  <Tabela linhas={r.dados.fat} chave={(x) => x.mes} colunas={[
                    { titulo: 'Mês', render: (x) => nomeMes(x.mes) },
                    { titulo: 'OS', direita: true, campo: 'qtd_os' },
                    { titulo: 'Serviços', direita: true, render: (x) => moeda(x.servicos) },
                    { titulo: 'Peças', direita: true, render: (x) => moeda(x.pecas) },
                    { titulo: 'Total', direita: true, render: (x) => <b>{moeda(x.total)}</b> },
                  ]} />
                </div>
              </>
            )}
          </Cartao>

          <Cartao className="overflow-hidden">
            <div className="px-5 pt-5"><TituloSecao>Produtividade dos técnicos</TituloSecao></div>
            <Tabela linhas={r.dados.prod} chave={(x) => x.id_funcionario}
              vazio={<p className="px-5 pb-5 text-sm text-texto-2">Sem dados no período.</p>}
              colunas={[
                { titulo: 'Técnico', render: (x) => <span className="font-semibold">{x.tecnico}</span> },
                { titulo: 'OS concluídas', direita: true, campo: 'os_concluidas' },
                { titulo: 'Tempo médio', direita: true, render: (x) => (x.tempo_medio_dias != null ? `${num(x.tempo_medio_dias).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dias` : '-') },
                { titulo: 'Faturado', direita: true, render: (x) => moeda(x.faturado) },
              ]} />
          </Cartao>

          <div className="grid gap-4 lg:grid-cols-2">
            <Cartao className="overflow-hidden">
              <div className="px-5 pt-5"><TituloSecao>Serviços mais realizados</TituloSecao></div>
              <Tabela linhas={r.dados.serv} chave={(x) => x.id_servico}
                vazio={<p className="px-5 pb-5 text-sm text-texto-2">Sem dados no período.</p>}
                colunas={[
                  { titulo: 'Serviço', campo: 'descricao' },
                  { titulo: 'Vezes', direita: true, campo: 'vezes' },
                  { titulo: 'Faturado', direita: true, render: (x) => moeda(x.faturado) },
                ]} />
            </Cartao>
            <Cartao className="overflow-hidden">
              <div className="px-5 pt-5"><TituloSecao>Peças mais usadas</TituloSecao></div>
              <Tabela linhas={r.dados.pecas} chave={(x) => x.id_peca}
                vazio={<p className="px-5 pb-5 text-sm text-texto-2">Sem dados no período.</p>}
                colunas={[
                  { titulo: 'Peça', campo: 'nome' },
                  { titulo: 'Qtd', direita: true, campo: 'quantidade' },
                  { titulo: 'Faturado', direita: true, render: (x) => moeda(x.faturado) },
                  { titulo: 'Lucro est.', direita: true, classe: 'hidden sm:table-cell', render: (x) => moeda(x.lucro_estimado) },
                ]} />
            </Cartao>
          </div>
        </div>
      )}
    </>
  )
}
