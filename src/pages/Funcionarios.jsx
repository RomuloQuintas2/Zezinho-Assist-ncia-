import { useState } from 'react'
import { Plus, Pencil, Power, UserCog } from 'lucide-react'
import { supabase, q, rpc } from '../lib/supabase'
import { useDados, useFuncionario, useToast } from '../lib/contexto'
import { cpf, mascaraCpf, soDigitos, telefone, CARGOS } from '../lib/formato'
import {
  Botao, Cartao, Cabecalho, Campo, Entrada, Selecao, Modal, Tabela, Etiqueta, Carregando, ErroCarga, Vazio, cx,
} from '../components/ui'

const VAZIO = { nome: '', cpf: '', email: '', telefone: '', cargo: 'TECNICO', ativo: true, categorias: [] }

/** RF03/RF04: funcionários e categorias que cada técnico atende (tabela tecnico_categoria). */
export default function Funcionarios() {
  const toast = useToast()
  const { recarregar: recarregarSeletor } = useFuncionario()
  const [edicao, setEdicao] = useState(null)
  const [f, setF] = useState(VAZIO)
  const [salvando, setSalvando] = useState(false)
  const [ocupado, setOcupado] = useState(null)

  const r = useDados(async () => {
    const [funcionarios, categorias] = await Promise.all([
      q(supabase.from('funcionario').select('id_funcionario, nome, cpf, email, telefone, cargo, ativo, tecnico_categoria(id_categoria, categoria(nome))').order('nome')),
      q(supabase.from('categoria').select('id_categoria, nome').order('nome')),
    ])
    return { funcionarios, categorias }
  })

  function abrir(fn) {
    setF(fn ? {
      nome: fn.nome, cpf: mascaraCpf(fn.cpf), email: fn.email, telefone: telefone(fn.telefone), cargo: fn.cargo, ativo: fn.ativo,
      categorias: fn.tecnico_categoria.map((t) => t.id_categoria),
    } : VAZIO)
    setEdicao(fn || {})
  }

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    try {
      await rpc('salvar_funcionario', {
        p_id_funcionario: edicao.id_funcionario ?? null, p_nome: f.nome, p_cpf: soDigitos(f.cpf), p_email: f.email,
        p_telefone: soDigitos(f.telefone) || null, p_cargo: f.cargo, p_ativo: f.ativo,
        p_categorias: f.cargo === 'TECNICO' ? f.categorias : [],
      })
      toast.sucesso('Funcionário salvo.')
      setEdicao(null); r.recarregar(); recarregarSeletor()
    } catch (err) { toast.erro(err) } finally { setSalvando(false) }
  }

  async function alternar(fn) {
    setOcupado(fn.id_funcionario)
    try {
      await rpc('definir_ativo_funcionario', { p_id_funcionario: fn.id_funcionario, p_ativo: !fn.ativo })
      toast.sucesso(fn.ativo ? `${fn.nome} desativado. O histórico continua guardado.` : `${fn.nome} reativado.`)
      r.recarregar(); recarregarSeletor()
    } catch (err) { toast.erro(err) } finally { setOcupado(null) }
  }

  const marcar = (idCat) => setF({ ...f, categorias: f.categorias.includes(idCat) ? f.categorias.filter((x) => x !== idCat) : [...f.categorias, idCat] })

  return (
    <>
      <Cabecalho titulo="Funcionários" subtitulo="Ninguém é apagado: quem sai é desativado, para não perder o histórico das OS"
        acoes={<Botao icone={Plus} onClick={() => abrir(null)}>Novo funcionário</Botao>} />

      {r.carregando && !r.dados ? <Carregando /> : r.erro ? <ErroCarga erro={r.erro} tentar={r.recarregar} /> : (
        <Cartao className="overflow-hidden">
          <Tabela linhas={r.dados.funcionarios} chave={(x) => x.id_funcionario} vazio={<Vazio icone={UserCog} titulo="Nenhum funcionário" />}
            colunas={[
              { titulo: 'Nome', render: (x) => (
                <div className={cx(!x.ativo && 'opacity-60')}>
                  <p className="font-semibold">{x.nome}</p>
                  <p className="text-xs text-texto-2">{x.email}</p>
                </div>
              ) },
              { titulo: 'Cargo', render: (x) => CARGOS[x.cargo] },
              { titulo: 'Atende', classe: 'hidden md:table-cell', render: (x) => (x.cargo === 'TECNICO'
                ? <span className="flex flex-wrap gap-1">{x.tecnico_categoria.map((t) => <Etiqueta key={t.id_categoria} cor="bg-blue-50 text-marca">{t.categoria.nome}</Etiqueta>)}</span>
                : <span className="text-texto-2">-</span>) },
              { titulo: 'CPF', classe: 'hidden lg:table-cell', render: (x) => <span className="tabular">{cpf(x.cpf)}</span> },
              { titulo: 'Situação', render: (x) => (x.ativo ? <Etiqueta cor="bg-green-100 text-green-800">Ativo</Etiqueta> : <Etiqueta>Inativo</Etiqueta>) },
              { titulo: ' ', direita: true, classe: 'w-px whitespace-nowrap', render: (x) => (
                <span className="inline-flex gap-1">
                  <Botao variante="fantasma" tamanho="sm" icone={Pencil} aria-label="Editar" onClick={() => abrir(x)} />
                  <Botao variante="fantasma" tamanho="sm" icone={Power} aria-label={x.ativo ? 'Desativar' : 'Reativar'} title={x.ativo ? 'Desativar' : 'Reativar'}
                    carregando={ocupado === x.id_funcionario} onClick={() => alternar(x)} />
                </span>
              ) },
            ]} />
        </Cartao>
      )}

      <p className="mt-3 text-sm text-texto-2">
        Sem login: a coluna senha_hash existe no modelo, mas não é usada (RF01 e RF02 ficaram fora do escopo, ver README).
      </p>

      <Modal aberto={!!edicao} onFechar={() => setEdicao(null)} titulo={edicao?.id_funcionario ? 'Editar funcionário' : 'Novo funcionário'}
        rodape={<><Botao variante="secundario" onClick={() => setEdicao(null)}>Cancelar</Botao><Botao type="submit" form="form-func" carregando={salvando}>Salvar</Botao></>}>
        <form id="form-func" onSubmit={salvar} className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Nome *" className="sm:col-span-2">{(id) => <Entrada id={id} required maxLength={100} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />}</Campo>
          <Campo rotulo="CPF *">{(id) => <Entrada id={id} required inputMode="numeric" value={f.cpf} onChange={(e) => setF({ ...f, cpf: mascaraCpf(e.target.value) })} />}</Campo>
          <Campo rotulo="Telefone">{(id) => <Entrada id={id} inputMode="tel" value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} />}</Campo>
          <Campo rotulo="E-mail *" className="sm:col-span-2">{(id) => <Entrada id={id} type="email" required maxLength={120} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Campo>
          <Campo rotulo="Cargo *">{(id) => (
            <Selecao id={id} value={f.cargo} onChange={(e) => setF({ ...f, cargo: e.target.value })}>
              {Object.entries(CARGOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Selecao>)}
          </Campo>
          <label className="mt-7 inline-flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-marca" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} /> Ativo
          </label>
          {f.cargo === 'TECNICO' && (
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold">Categorias que atende</legend>
              <div className="flex flex-wrap gap-2">
                {r.dados?.categorias.map((c) => (
                  <label key={c.id_categoria} className={cx('inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm',
                    f.categorias.includes(c.id_categoria) ? 'border-marca bg-marca-fundo text-marca' : 'border-borda')}>
                    <input type="checkbox" className="accent-marca" checked={f.categorias.includes(c.id_categoria)} onChange={() => marcar(c.id_categoria)} />
                    {c.nome}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </form>
      </Modal>
    </>
  )
}
