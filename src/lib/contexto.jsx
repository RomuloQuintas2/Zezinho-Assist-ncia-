import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, AlertCircle, X } from 'lucide-react'
import { q, supabase } from './supabase'

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */
const ToastCtx = createContext(null)

export function ToastProvider({ children }) {
  const [itens, setItens] = useState([])
  const seq = useRef(0)

  const remover = useCallback((id) => setItens((l) => l.filter((t) => t.id !== id)), [])
  const mostrar = useCallback((tipo, texto) => {
    const id = ++seq.current
    setItens((l) => [...l, { id, tipo, texto }])
    setTimeout(() => remover(id), tipo === 'erro' ? 7000 : 3500)
  }, [remover])

  const api = useMemo(() => ({
    sucesso: (t) => mostrar('ok', t),
    erro: (t) => mostrar('erro', t?.message || t),
  }), [mostrar])

  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="nao-imprimir fixed z-[60] bottom-20 md:bottom-6 right-4 left-4 md:left-auto flex flex-col gap-2 md:w-96" aria-live="polite">
        {itens.map((t) => (
          <div key={t.id} role="status"
               className={`animar-entrada flex items-start gap-3 rounded-2xl border bg-white px-4 py-3 shadow-lg ${t.tipo === 'erro' ? 'border-red-200' : 'border-green-200'}`}>
            {t.tipo === 'erro'
              ? <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-600" />
              : <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-green-600" />}
            <p className="flex-1 text-sm">{t.texto}</p>
            <button onClick={() => remover(t.id)} className="text-texto-2 hover:text-texto" aria-label="Fechar aviso">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)

/* ------------------------------------------------------------------ */
/* Funcionário em atendimento (sem login: escolhido num seletor)       */
/* ------------------------------------------------------------------ */
const FuncCtx = createContext(null)
const CHAVE = 'zezinho.funcionario'

export function FuncionarioProvider({ children }) {
  const [funcionarios, setFuncionarios] = useState([])
  const [id, setId] = useState(() => Number(localStorage.getItem(CHAVE)) || null)

  const carregar = useCallback(async () => {
    const lista = await q(supabase.from('funcionario')
      .select('id_funcionario, nome, cargo, ativo').eq('ativo', true).order('nome'))
    setFuncionarios(lista)
    return lista
  }, [])

  useEffect(() => { carregar().catch(() => {}) }, [carregar])

  const escolher = useCallback((novo) => {
    setId(novo || null)
    if (novo) localStorage.setItem(CHAVE, String(novo))
    else localStorage.removeItem(CHAVE)
  }, [])

  const atual = funcionarios.find((f) => f.id_funcionario === id) || null

  return (
    <FuncCtx.Provider value={{ funcionarios, atual, id: atual ? id : null, escolher, recarregar: carregar }}>
      {children}
    </FuncCtx.Provider>
  )
}

export const useFuncionario = () => useContext(FuncCtx)

/* ------------------------------------------------------------------ */
/* Hook simples de carregamento                                        */
/* ------------------------------------------------------------------ */
export function useDados(buscar, deps = []) {
  const [estado, setEstado] = useState({ dados: null, carregando: true, erro: null })
  const [versao, setVersao] = useState(0)

  useEffect(() => {
    let vivo = true
    setEstado((e) => ({ ...e, carregando: true, erro: null }))
    buscar()
      .then((dados) => vivo && setEstado({ dados, carregando: false, erro: null }))
      .catch((erro) => vivo && setEstado({ dados: null, carregando: false, erro }))
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, versao])

  return { ...estado, recarregar: () => setVersao((v) => v + 1) }
}
