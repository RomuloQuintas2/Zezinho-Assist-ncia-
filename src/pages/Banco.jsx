import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Network, BookOpen, TerminalSquare, Play, Table2, Code2 } from 'lucide-react'
import { supabase, q, rpc } from '../lib/supabase'
import { useDados, useToast } from '../lib/contexto'
import { Botao, Cartao, Cabecalho, Abas, Selecao, Carregando, ErroCarga, Etiqueta, TituloSecao, cx } from '../components/ui'
import esquema from '../../database/01_esquema.sql?raw'

const ABAS = [
  { id: 'modelo', rotulo: 'Modelo', icone: Network },
  { id: 'dicionario', rotulo: 'Dicionário de dados', icone: BookOpen },
  { id: 'consultas', rotulo: 'Consultas SQL', icone: TerminalSquare },
]

export default function Banco() {
  const [params, setParams] = useSearchParams()
  const aba = params.get('aba') || 'modelo'
  return (
    <>
      <Cabecalho titulo="Banco de dados" subtitulo="Parte acadêmica: o modelo relacional, o dicionário lido do próprio banco e as consultas usadas pelo app" />
      <Abas abas={ABAS} atual={aba} onChange={(id) => setParams({ aba: id }, { replace: true })} />
      {aba === 'modelo' && <Modelo />}
      {aba === 'dicionario' && <Dicionario />}
      {aba === 'consultas' && <Consultas />}
    </>
  )
}

/* ------------------------------------------------------------------ */
function Modelo() {
  const r = useDados(() => rpc('contagem_tabelas'))
  return (
    <div className="space-y-4">
      <Cartao className="overflow-hidden p-4">
        <TituloSecao>Modelo relacional (MR)</TituloSecao>
        <a href="/mr.png" target="_blank" rel="noreferrer" title="Abrir em tamanho real">
          <img src="/mr.png" alt="Diagrama do modelo relacional com as 16 tabelas e suas chaves" className="w-full rounded-xl border border-borda bg-white" />
        </a>
        <p className="mt-2 text-xs text-texto-2">Gerado a partir do esquema (database/01_esquema.sql). Clique para ampliar.</p>
      </Cartao>
      <Cartao className="p-4">
        <TituloSecao>As 16 tabelas e quantos registros cada uma tem agora</TituloSecao>
        {r.carregando && !r.dados ? <Carregando /> : r.erro ? <ErroCarga erro={r.erro} tentar={r.recarregar} /> : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {r.dados.map((t) => (
              <li key={t.tabela} className="flex items-start gap-3 rounded-xl border border-borda p-3">
                <Table2 className="mt-0.5 size-4 shrink-0 text-marca" />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-sm font-semibold">{t.tabela}</p>
                  <p className="text-xs text-texto-2">{t.descricao}</p>
                </div>
                <span className="tabular text-lg font-bold text-marca">{t.registros}</span>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </div>
  )
}

/* ------------------------------------------------------------------ */
function Dicionario() {
  const r = useDados(() => rpc('dicionario_dados'))
  const [tabela, setTabela] = useState('')
  if (r.carregando && !r.dados) return <Carregando />
  if (r.erro) return <ErroCarga erro={r.erro} tentar={r.recarregar} />

  const grupos = r.dados.reduce((acc, l) => { (acc[l.tabela] ||= { desc: l.descricao_tabela, cols: [] }).cols.push(l); return acc }, {})
  const nomes = Object.keys(grupos)
  const visiveis = tabela ? [tabela] : nomes

  return (
    <>
      <Cartao className="mb-4 flex flex-wrap items-center gap-3 p-4">
        <p className="text-sm text-texto-2">Lido em tempo real do catálogo do PostgreSQL pela função <code className="font-mono">dicionario_dados()</code> ({r.dados.length} colunas).</p>
        <Selecao aria-label="Filtrar tabela" className="ml-auto w-56" value={tabela} onChange={(e) => setTabela(e.target.value)}>
          <option value="">Todas as tabelas</option>
          {nomes.map((n) => <option key={n} value={n}>{n}</option>)}
        </Selecao>
      </Cartao>
      <div className="space-y-4">
        {visiveis.map((n) => (
          <Cartao key={n} className="overflow-hidden">
            <div className="border-b border-borda bg-marca-fundo/50 px-4 py-3">
              <p className="font-mono font-bold text-marca">{n}</p>
              <p className="text-xs text-texto-2">{grupos[n].desc}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b border-borda text-xs uppercase tracking-wide text-texto-2">
                  <th className="px-3 py-2">Coluna</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Nulo</th>
                  <th className="px-3 py-2">Chave</th><th className="px-3 py-2">Padrão / restrições</th><th className="px-3 py-2">Descrição</th>
                </tr></thead>
                <tbody>
                  {grupos[n].cols.map((c) => (
                    <tr key={c.coluna} className="border-b border-borda/60 align-top last:border-0">
                      <td className="px-3 py-2 font-mono font-semibold">{c.coluna}</td>
                      <td className="px-3 py-2 font-mono text-xs">{c.tipo}</td>
                      <td className="px-3 py-2">{c.nulo}</td>
                      <td className="px-3 py-2">
                        {c.chave && <Etiqueta cor={c.chave.includes('PK') ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-marca'}>{c.chave}</Etiqueta>}
                        {c.referencia && <p className="mt-0.5 font-mono text-xs text-texto-2">→ {c.referencia}</p>}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-texto-2">{[c.padrao && `DEFAULT ${c.padrao}`, c.restricoes].filter(Boolean).join(' · ') || '-'}</td>
                      <td className="px-3 py-2 text-texto-2">{c.comentario}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Cartao>
        ))}
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */
const ddlOrdem = (esquema.match(/CREATE TABLE ordem_servico \([\s\S]*?\n\);/) || [''])[0]
const view = (nome, limite = 20) => () => q(supabase.from(nome).select('*').limit(limite))

const CONSULTAS = [
  { id: 'vw_os_painel', titulo: 'Painel de OS com cliente, aparelho, técnico e totais', rf: 'RF20', classe: 'DQL',
    tecnica: 'JOIN de 7 tabelas, LEFT JOIN, CASE para atrasada', objeto: 'vw_os_painel', executar: view('vw_os_painel', 10) },
  { id: 'vw_os_totais', titulo: 'Total, pago e saldo de cada OS (nunca gravado)', rf: 'RF14, RF29', classe: 'DQL',
    tecnica: 'SUM com GROUP BY em subconsultas, COALESCE', objeto: 'vw_os_totais', executar: view('vw_os_totais') },
  { id: 'vw_pecas_estoque_baixo', titulo: 'Peças com estoque no mínimo ou abaixo', rf: 'RF26', classe: 'DQL',
    tecnica: 'WHERE comparando duas colunas, JOIN', objeto: 'vw_pecas_estoque_baixo', executar: view('vw_pecas_estoque_baixo') },
  { id: 'vw_faturamento_mensal', titulo: 'Faturamento por mês: serviços × peças', rf: 'RF33', classe: 'DQL',
    tecnica: 'date_trunc, SUM, GROUP BY', objeto: 'vw_faturamento_mensal', executar: view('vw_faturamento_mensal') },
  { id: 'vw_produtividade_tecnico', titulo: 'Produtividade por técnico', rf: 'RF34', classe: 'DQL',
    tecnica: 'COUNT com FILTER, AVG de intervalo de datas', objeto: 'vw_produtividade_tecnico', executar: view('vw_produtividade_tecnico') },
  { id: 'vw_servicos_mais_realizados', titulo: 'Serviços mais realizados', rf: 'RF33', classe: 'DQL',
    tecnica: 'SUM, GROUP BY, ORDER BY', objeto: 'vw_servicos_mais_realizados', executar: view('vw_servicos_mais_realizados') },
  { id: 'vw_pecas_mais_usadas', titulo: 'Peças mais usadas e lucro estimado', rf: 'RF24, RF33', classe: 'DQL',
    tecnica: 'SUM de expressão, GROUP BY', objeto: 'vw_pecas_mais_usadas', executar: view('vw_pecas_mais_usadas') },
  { id: 'vw_painel_indicadores', titulo: 'Indicadores do painel inicial', rf: 'RF35', classe: 'DQL',
    tecnica: 'Subconsultas escalares', objeto: 'vw_painel_indicadores', executar: view('vw_painel_indicadores') },
  { id: 'tecnicos', titulo: 'Técnicos sugeridos para a categoria Celular', rf: 'RF04, RF12', classe: 'DQL',
    tecnica: 'Função SQL com parâmetro, EXISTS, ORDER BY', objeto: 'tecnicos_da_categoria', chamada: "SELECT * FROM tecnicos_da_categoria(1);",
    executar: () => rpc('tecnicos_da_categoria', { p_id_categoria: 1 }) },
  { id: 'garantia', titulo: 'Garantia do aparelho 5 (Xbox da OS 5)', rf: 'RF21, RN06', classe: 'DQL',
    tecnica: 'Data de entrega + garantia_dias, string_agg', objeto: 'verificar_garantia', chamada: 'SELECT * FROM verificar_garantia(5);',
    executar: () => rpc('verificar_garantia', { p_id_aparelho: 5 }) },
  { id: 'consultar', titulo: 'Consulta pública da OS 3 com o CPF da cliente', rf: 'RF31, RNF04', classe: 'DQL',
    tecnica: 'SECURITY DEFINER, json_build_object, json_agg', objeto: 'consultar_os', chamada: "SELECT consultar_os(3, '333.444.555-66');",
    executar: async () => [{ resultado: await rpc('consultar_os', { p_id_os: 3, p_cpf: '333.444.555-66' }) }] },
  { id: 'adicionar_peca', titulo: 'Adicionar peça na OS (baixa o estoque)', rf: 'RF14, RF24, RN04, RN05', classe: 'DML + DTL',
    tecnica: 'UPDATE ... WHERE qtd_estoque >= qtd RETURNING, RAISE EXCEPTION = ROLLBACK', objeto: 'adicionar_peca_os',
    chamada: 'SELECT adicionar_peca_os(21, 3, 1);', aviso: 'Altera dados: execute pela aba Orçamento de uma OS.' },
  { id: 'mudar_status', titulo: 'Mudar status com histórico na mesma transação', rf: 'RF15, RF16, RF17, RN02', classe: 'DML + DTL',
    tecnica: 'Validação de transição, UPDATE + INSERT atômicos', objeto: 'mudar_status_os',
    chamada: "SELECT mudar_status_os(21, 'EM_REPARO', 3, 'Peça chegou');", aviso: 'Altera dados: execute pela aba Status de uma OS.' },
  { id: 'rollback', titulo: 'Demonstração de ROLLBACK (SAVEPOINT)', rf: 'RN05', classe: 'DTL',
    tecnica: 'Bloco BEGIN ... EXCEPTION desfaz só o que foi feito dentro dele', objeto: 'demonstrar_rollback',
    chamada: 'SELECT * FROM demonstrar_rollback();', executar: () => rpc('demonstrar_rollback') },
  { id: 'ddl', titulo: 'Criação da tabela ordem_servico', rf: 'RF10', classe: 'DDL',
    tecnica: 'PK IDENTITY, FKs, CHECK, DEFAULT, ENUM', sql: ddlOrdem, aviso: 'DDL roda só nas migrations, nunca pelo app.' },
]

const CORES = { DQL: 'bg-blue-50 text-marca', DDL: 'bg-amber-100 text-amber-800', DTL: 'bg-purple-100 text-purple-800', 'DML + DTL': 'bg-green-100 text-green-800' }

function Consultas() {
  const [sel, setSel] = useState(CONSULTAS[0].id)
  const c = CONSULTAS.find((x) => x.id === sel)
  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Cartao className="h-fit p-2">
        <ul className="space-y-0.5">
          {CONSULTAS.map((x) => (
            <li key={x.id}>
              <button onClick={() => setSel(x.id)} className={cx('w-full rounded-xl px-3 py-2 text-left text-sm transition',
                sel === x.id ? 'bg-marca text-white' : 'hover:bg-marca-fundo')}>
                <span className="block font-semibold leading-snug">{x.titulo}</span>
                <span className={cx('text-xs', sel === x.id ? 'text-blue-100' : 'text-texto-2')}>{x.classe} · {x.rf}</span>
              </button>
            </li>
          ))}
        </ul>
      </Cartao>
      <DetalheConsulta key={c.id} c={c} />
    </div>
  )
}

function DetalheConsulta({ c }) {
  const toast = useToast()
  const codigo = useDados(() => (c.sql ? Promise.resolve(c.sql) : rpc('codigo_sql', { p_objeto: c.objeto })), [c.id])
  const [res, setRes] = useState(null)
  const [rodando, setRodando] = useState(false)

  async function executar() {
    setRodando(true)
    const t0 = performance.now()
    try {
      const dados = await c.executar()
      setRes({ linhas: Array.isArray(dados) ? dados : [dados], ms: Math.round(performance.now() - t0) })
    } catch (err) { toast.erro(err) } finally { setRodando(false) }
  }

  const colunas = res?.linhas[0] ? Object.keys(res.linhas[0]) : []
  const valor = (v) => (v == null ? '-' : typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v))

  return (
    <div className="min-w-0 space-y-4">
      <Cartao className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">{c.titulo}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-texto-2">
              <Etiqueta cor={CORES[c.classe]}>{c.classe}</Etiqueta> <span>Requisitos: <b className="text-texto">{c.rf}</b></span>
            </p>
            <p className="mt-1 text-sm text-texto-2">Técnica: {c.tecnica}</p>
          </div>
          {c.executar
            ? <Botao icone={Play} carregando={rodando} onClick={executar}>Executar</Botao>
            : <Botao icone={Play} disabled title={c.aviso}>Executar</Botao>}
        </div>
        {c.aviso && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-texto-2">{c.aviso}</p>}
        {c.chamada && <p className="mt-3 font-mono text-sm"><span className="text-texto-2">Chamada: </span>{c.chamada}</p>}
        <p className="mt-4 mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-texto-2"><Code2 className="size-3.5" /> Código SQL real, lido do banco</p>
        {codigo.carregando ? <Carregando /> : codigo.erro ? <ErroCarga erro={codigo.erro} /> : <pre className="sql">{codigo.dados}</pre>}
      </Cartao>

      {res && (
        <Cartao className="overflow-hidden">
          <p className="px-4 pt-4 text-sm text-texto-2">{res.linhas.length} linha(s) em {res.ms} ms</p>
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-white"><tr className="border-b border-borda">
                {colunas.map((k) => <th key={k} className="whitespace-nowrap px-3 py-2 font-mono font-semibold">{k}</th>)}
              </tr></thead>
              <tbody>
                {res.linhas.map((l, i) => (
                  <tr key={i} className="border-b border-borda/60 align-top">
                    {colunas.map((k) => <td key={k} className="whitespace-pre px-3 py-1.5 font-mono">{valor(l[k])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Cartao>
      )}
    </div>
  )
}
