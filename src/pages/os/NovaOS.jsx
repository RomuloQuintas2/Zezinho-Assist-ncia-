import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Search, UserPlus, Smartphone, Plus, ShieldCheck, Check, AlertTriangle } from 'lucide-react'
import { supabase, q, rpc } from '../../lib/supabase'
import { useFuncionario, useToast } from '../../lib/contexto'
import { cpf as fmtCpf, soDigitos, hojeISO, dataSimples, data } from '../../lib/formato'
import { Botao, Cartao, Cabecalho, Campo, Entrada, AreaTexto, TituloSecao, Carregando, cx } from '../../components/ui'
import { ModalCliente, ModalAparelho } from '../../components/Formularios'

const SEL_APARELHO = 'id_aparelho, id_modelo, numero_serie, cor, observacoes, modelo(nome, id_categoria, marca(nome), categoria(nome))'
const nomeAparelho = (a) => `${a.modelo.marca.nome} ${a.modelo.nome}`

function Passo({ n, titulo, feito, children }) {
  return (
    <Cartao className="p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className={cx('grid size-7 place-items-center rounded-full text-sm font-bold', feito ? 'bg-green-600 text-white' : 'bg-marca text-white')}>
          {feito ? <Check className="size-4" /> : n}
        </span>
        <h2 className="font-bold">{titulo}</h2>
      </div>
      {children}
    </Cartao>
  )
}

/** RF10/RF12/RF21: abertura de OS, sugestão de técnico e consulta de garantia. Grava pela função abrir_os(), que insere a OS e o histórico ABERTA juntos. */
export default function NovaOS() {
  const nav = useNavigate()
  const toast = useToast()
  const { id: idFuncionario, atual } = useFuncionario()

  const [busca, setBusca] = useState('')
  const [resultados, setResultados] = useState([])
  const [cliente, setCliente] = useState(null)
  const [aparelhos, setAparelhos] = useState(null)
  const [aparelho, setAparelho] = useState(null)
  const [garantia, setGarantia] = useState([])
  const [tecnicos, setTecnicos] = useState([])
  const [modal, setModal] = useState(null)
  const [f, setF] = useState({ defeito: '', acessorios: '', id_tecnico: '', previsao: hojeISO(3), garantia_dias: 90 })
  const [salvando, setSalvando] = useState(false)

  // Busca de cliente por nome ou CPF
  useEffect(() => {
    const termo = busca.trim()
    if (termo.length < 2) { setResultados([]); return }
    const t = setTimeout(() => {
      const dig = soDigitos(termo)
      let c = supabase.from('cliente').select('id_cliente, nome, cpf, cidade').order('nome').limit(8)
      c = dig.length >= 3 && dig.length === termo.replace(/[.\-\s]/g, '').length ? c.like('cpf', `${dig}%`) : c.ilike('nome', `%${termo}%`)
      q(c).then(setResultados).catch(toast.erro)
    }, 250)
    return () => clearTimeout(t)
  }, [busca, toast])

  async function escolherCliente(idCliente) {
    try {
      const c = await q(supabase.from('cliente').select('id_cliente, nome, cpf, cidade').eq('id_cliente', idCliente).single())
      setCliente(c); setBusca(''); setResultados([]); setAparelho(null); setGarantia([]); setTecnicos([])
      const lista = await q(supabase.from('aparelho').select(SEL_APARELHO).eq('id_cliente', idCliente).order('id_aparelho'))
      setAparelhos(lista)
      if (lista.length === 1) escolherAparelho(lista[0])
    } catch (e) { toast.erro(e) }
  }

  async function escolherAparelho(a) {
    setAparelho(a)
    try {
      const [g, t] = await Promise.all([
        rpc('verificar_garantia', { p_id_aparelho: a.id_aparelho }),
        rpc('tecnicos_da_categoria', { p_id_categoria: a.modelo.id_categoria }),
      ])
      setGarantia(g || []); setTecnicos(t || [])
      const sugerido = (t || []).find((x) => x.atende_categoria)
      setF((v) => ({ ...v, id_tecnico: sugerido ? String(sugerido.id_funcionario) : '' }))
    } catch (e) { toast.erro(e) }
  }

  async function aparelhoSalvo(salvo) {
    const a = await q(supabase.from('aparelho').select(SEL_APARELHO).eq('id_aparelho', salvo.id_aparelho).single())
    setAparelhos((l) => [...(l || []), a])
    escolherAparelho(a)
  }

  async function abrir(e) {
    e.preventDefault()
    if (!idFuncionario) return toast.erro('Escolha no topo da tela o funcionário em atendimento.')
    setSalvando(true)
    try {
      const idOs = await rpc('abrir_os', {
        p_id_aparelho: aparelho.id_aparelho,
        p_id_atendente: idFuncionario,
        p_defeito_relatado: f.defeito.trim(),
        p_acessorios: f.acessorios.trim() || null,
        p_id_tecnico: f.id_tecnico ? Number(f.id_tecnico) : null,
        p_previsao_entrega: f.previsao || null,
        p_garantia_dias: Number(f.garantia_dias),
      })
      toast.sucesso(`OS #${idOs} aberta.`)
      nav(`/ordens/${idOs}`, { replace: true })
    } catch (err) { toast.erro(err) } finally { setSalvando(false) }
  }

  return (
    <>
      <Cabecalho titulo="Nova ordem de serviço" subtitulo="Cliente, aparelho e defeito. O orçamento é feito depois, no detalhe da OS."
        voltar={<Link to="/ordens" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-texto-2 hover:text-marca"><ArrowLeft className="size-4" /> Ordens</Link>} />

      {!idFuncionario && (
        <div className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Escolha no topo da tela quem está atendendo. Esse funcionário fica registrado como atendente da OS.
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Passo n={1} titulo="Cliente" feito={!!cliente}>
          {cliente ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-marca-fundo p-3">
              <div>
                <p className="font-semibold">{cliente.nome}</p>
                <p className="text-sm text-texto-2">CPF {fmtCpf(cliente.cpf)} · {cliente.cidade || 'sem cidade'}</p>
              </div>
              <Botao variante="fantasma" tamanho="sm" onClick={() => { setCliente(null); setAparelhos(null); setAparelho(null) }}>Trocar</Botao>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-3 size-4 text-texto-2" />
                <Entrada aria-label="Buscar cliente" autoFocus value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-9" placeholder="Nome ou CPF do cliente" />
              </div>
              {resultados.length > 0 && (
                <ul className="mt-2 divide-y divide-borda rounded-xl border border-borda">
                  {resultados.map((c) => (
                    <li key={c.id_cliente}>
                      <button onClick={() => escolherCliente(c.id_cliente)} className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-marca-fundo">
                        <span className="font-semibold">{c.nome}</span>
                        <span className="text-sm text-texto-2">{fmtCpf(c.cpf)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {busca.trim().length >= 2 && !resultados.length && <p className="mt-2 text-sm text-texto-2">Nenhum cliente encontrado.</p>}
              <Botao variante="secundario" icone={UserPlus} className="mt-3" onClick={() => setModal('cliente')}>Cadastrar cliente novo</Botao>
            </>
          )}
        </Passo>

        <Passo n={2} titulo="Aparelho" feito={!!aparelho}>
          {!cliente ? <p className="text-sm text-texto-2">Escolha o cliente primeiro.</p> : !aparelhos ? <Carregando /> : (
            <>
              {aparelhos.length === 0 && <p className="mb-2 text-sm text-texto-2">Este cliente ainda não tem aparelho cadastrado.</p>}
              <div className="space-y-2">
                {aparelhos.map((a) => (
                  <button key={a.id_aparelho} onClick={() => escolherAparelho(a)}
                    className={cx('flex w-full items-center gap-3 rounded-xl border p-3 text-left transition',
                      aparelho?.id_aparelho === a.id_aparelho ? 'border-marca bg-marca-fundo' : 'border-borda hover:border-marca-claro')}>
                    <Smartphone className="size-5 shrink-0 text-marca" />
                    <div className="min-w-0">
                      <p className="font-semibold">{nomeAparelho(a)}</p>
                      <p className="truncate text-xs text-texto-2">{a.modelo.categoria.nome}{a.cor && ` · ${a.cor}`}{a.numero_serie && ` · série ${a.numero_serie}`}</p>
                    </div>
                  </button>
                ))}
              </div>
              <Botao variante="secundario" icone={Plus} className="mt-3" onClick={() => setModal('aparelho')}>Cadastrar aparelho</Botao>
            </>
          )}
          {garantia.length > 0 && (
            <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-900">
              <p className="flex items-center gap-1.5 font-bold"><ShieldCheck className="size-4" /> Aparelho na garantia</p>
              {garantia.map((g) => (
                <p key={g.id_os} className="mt-1">
                  OS <Link className="font-semibold underline" to={`/ordens/${g.id_os}`}>#{g.id_os}</Link>, entregue em {data(g.data_entrega)}: garantia até {dataSimples(g.garantia_ate)} ({g.dias_restantes} dias). Serviços: {g.servicos || '-'}.
                </p>
              ))}
            </div>
          )}
        </Passo>
      </div>

      <form onSubmit={abrir} className="mt-4">
        <Passo n={3} titulo="Defeito e responsável" feito={false}>
          <fieldset disabled={!aparelho} className="grid gap-4 disabled:opacity-60 sm:grid-cols-2">
            <Campo rotulo="Defeito relatado pelo cliente *" className="sm:col-span-2">{(id) => (
              <AreaTexto id={id} required maxLength={500} value={f.defeito} onChange={(e) => setF({ ...f, defeito: e.target.value })} placeholder="Ex.: tela quebrada após queda, touch não responde" />)}
            </Campo>
            <Campo rotulo="Acessórios deixados" className="sm:col-span-2">{(id) => (
              <Entrada id={id} maxLength={255} value={f.acessorios} onChange={(e) => setF({ ...f, acessorios: e.target.value })} placeholder="Ex.: capinha e carregador" />)}
            </Campo>
            <div className="sm:col-span-2">
              <TituloSecao>Técnico responsável</TituloSecao>
              <p className="-mt-2 mb-2 text-xs text-texto-2">Sugestão pela tabela tecnico_categoria: primeiro quem atende a categoria do aparelho, depois quem tem menos OS em andamento.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className={cx('flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm', !f.id_tecnico ? 'border-marca bg-marca-fundo' : 'border-borda')}>
                  <input type="radio" name="tecnico" className="accent-marca" checked={!f.id_tecnico} onChange={() => setF({ ...f, id_tecnico: '' })} />
                  Definir depois
                </label>
                {tecnicos.map((t) => (
                  <label key={t.id_funcionario} className={cx('flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm',
                    f.id_tecnico === String(t.id_funcionario) ? 'border-marca bg-marca-fundo' : 'border-borda')}>
                    <input type="radio" name="tecnico" className="accent-marca" checked={f.id_tecnico === String(t.id_funcionario)}
                      onChange={() => setF({ ...f, id_tecnico: String(t.id_funcionario) })} />
                    <span className="flex-1">
                      <span className="font-semibold">{t.nome}</span>
                      <span className="block text-xs text-texto-2">{t.atende_categoria ? 'Atende esta categoria' : 'Outra especialidade'} · {t.os_em_andamento} OS em andamento</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <Campo rotulo="Previsão de entrega">{(id) => (
              <Entrada id={id} type="date" min={hojeISO()} value={f.previsao} onChange={(e) => setF({ ...f, previsao: e.target.value })} />)}
            </Campo>
            <Campo rotulo="Garantia (dias)" dica="Conta a partir da data de entrega">{(id) => (
              <Entrada id={id} type="number" min={0} max={365} value={f.garantia_dias} onChange={(e) => setF({ ...f, garantia_dias: e.target.value })} />)}
            </Campo>
          </fieldset>
          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            {atual && <span className="text-sm text-texto-2">Atendente: <b className="text-texto">{atual.nome}</b></span>}
            <Botao type="submit" carregando={salvando} disabled={!aparelho || !idFuncionario}>Abrir OS</Botao>
          </div>
        </Passo>
      </form>

      <ModalCliente aberto={modal === 'cliente'} onFechar={() => setModal(null)} onSalvo={escolherCliente} />
      <ModalAparelho aberto={modal === 'aparelho'} idCliente={cliente?.id_cliente} onFechar={() => setModal(null)} onSalvo={aparelhoSalvo} />
    </>
  )
}
