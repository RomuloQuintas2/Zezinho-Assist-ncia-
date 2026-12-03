-- =====================================================================
-- Migration 5: consulta pública da OS e funções da seção "Banco de Dados"
-- =====================================================================

-- ---------------------------------------------------------------------
-- RF31, RNF04 (DQL): acompanhamento pelo cliente (página /acompanhar).
-- Só devolve dados se nº da OS E CPF coincidirem, e só o necessário:
-- nada de endereço, e-mail, telefone ou CPF do cliente.
-- ---------------------------------------------------------------------
CREATE FUNCTION consultar_os(p_id_os INT, p_cpf TEXT)
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT json_build_object(
    'id_os',            os.id_os,
    'cliente',          split_part(c.nome, ' ', 1),
    'aparelho',         ma.nome || ' ' || mo.nome,
    'categoria',        cat.nome,
    'status',           os.status,
    'data_entrada',     os.data_entrada,
    'previsao_entrega', os.previsao_entrega,
    'data_entrega',     os.data_entrega,
    'garantia_dias',    os.garantia_dias,
    'valor_total',      t.valor_total,
    'valor_pago',       t.valor_pago,
    'saldo',            t.saldo,
    'itens', coalesce((
        SELECT json_agg(i ORDER BY i.tipo, i.descricao) FROM (
          SELECT 'Serviço' AS tipo, s.descricao, oss.quantidade, oss.valor_cobrado AS valor
            FROM os_servico oss JOIN servico s ON s.id_servico = oss.id_servico
           WHERE oss.id_os = os.id_os
          UNION ALL
          SELECT 'Peça', p.nome, osp.quantidade, osp.valor_unitario
            FROM os_peca osp JOIN peca p ON p.id_peca = osp.id_peca
           WHERE osp.id_os = os.id_os
        ) i), '[]'::json),
    'historico', coalesce((
        SELECT json_agg(json_build_object('data_hora', h.data_hora, 'status', h.status,
                                          'observacao', h.observacao)
                        ORDER BY h.data_hora, h.id_historico)
          FROM historico_status h WHERE h.id_os = os.id_os), '[]'::json)
  )
  FROM ordem_servico os
  JOIN aparelho a    ON a.id_aparelho = os.id_aparelho
  JOIN cliente c     ON c.id_cliente  = a.id_cliente
  JOIN modelo mo     ON mo.id_modelo  = a.id_modelo
  JOIN marca ma      ON ma.id_marca   = mo.id_marca
  JOIN categoria cat ON cat.id_categoria = mo.id_categoria
  JOIN vw_os_totais t ON t.id_os = os.id_os
  WHERE os.id_os = p_id_os
    AND c.cpf = regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
$$;

-- ---------------------------------------------------------------------
-- Seção acadêmica (DQL): dicionário de dados gerado pelo próprio banco.
-- Lê information_schema (tipo, nulo, padrão), pg_constraint (PK/FK/UNIQUE)
-- e pg_description (COMMENT ON). Só leitura.
-- ---------------------------------------------------------------------
CREATE FUNCTION dicionario_dados()
RETURNS TABLE (
  tabela          TEXT,
  descricao_tabela TEXT,
  ordem           INT,
  coluna          TEXT,
  tipo            TEXT,
  nulo            TEXT,
  chave           TEXT,
  referencia      TEXT,
  padrao          TEXT,
  restricoes      TEXT,
  comentario      TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH cols AS (
    SELECT c.table_name::text  AS tabela,
           c.column_name::text AS coluna,
           c.ordinal_position::int AS ordem,
           CASE
             WHEN c.data_type = 'USER-DEFINED' THEN 'ENUM ' || c.udt_name
             WHEN c.data_type = 'character varying' THEN 'VARCHAR(' || c.character_maximum_length || ')'
             WHEN c.data_type = 'character' THEN 'CHAR(' || c.character_maximum_length || ')'
             WHEN c.data_type = 'numeric' THEN 'DECIMAL(' || c.numeric_precision || ',' || c.numeric_scale || ')'
             WHEN c.data_type = 'timestamp with time zone' THEN 'TIMESTAMPTZ'
             ELSE upper(c.data_type)
           END AS tipo,
           CASE WHEN c.is_nullable = 'YES' THEN 'SIM' ELSE 'NÃO' END AS nulo,
           CASE WHEN c.is_identity = 'YES' THEN 'IDENTITY (auto incremento)'
                ELSE c.column_default END AS padrao,
           (quote_ident(c.table_schema) || '.' || quote_ident(c.table_name))::regclass AS rel
      FROM information_schema.columns c
      JOIN information_schema.tables t
        ON t.table_schema = c.table_schema AND t.table_name = c.table_name
     WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
  ),
  cons AS (
    SELECT con.conrelid AS rel, a.attname::text AS coluna, con.contype,
           CASE WHEN con.contype = 'f'
                THEN con.confrelid::regclass::text || '(' ||
                     (SELECT string_agg(fa.attname, ', ')
                        FROM unnest(con.confkey) k2(n)
                        JOIN pg_attribute fa ON fa.attrelid = con.confrelid AND fa.attnum = k2.n) || ')'
           END AS referencia,
           CASE WHEN con.contype = 'c' THEN pg_get_constraintdef(con.oid) END AS checkdef,
           (con.contype = 'f' AND con.confdeltype = 'c') AS cascade
      FROM pg_constraint con
      JOIN pg_namespace n ON n.oid = con.connamespace AND n.nspname = 'public'
      JOIN unnest(con.conkey) k(n) ON true
      JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.n
  )
  SELECT cols.tabela,
         obj_description(cols.rel, 'pg_class'),
         cols.ordem,
         cols.coluna,
         cols.tipo,
         cols.nulo,
         nullif(concat_ws(', ',
           CASE WHEN bool_or(cons.contype = 'p') THEN 'PK' END,
           CASE WHEN bool_or(cons.contype = 'f') THEN 'FK' END,
           CASE WHEN bool_or(cons.contype = 'u') THEN 'UNIQUE' END), ''),
         string_agg(DISTINCT cons.referencia || CASE WHEN cons.cascade THEN ' ON DELETE CASCADE' ELSE '' END, '; '),
         cols.padrao,
         string_agg(DISTINCT cons.checkdef, '; '),
         col_description(cols.rel, cols.ordem)
    FROM cols
    LEFT JOIN cons ON cons.rel = cols.rel AND cons.coluna = cols.coluna
   GROUP BY cols.tabela, cols.rel, cols.ordem, cols.coluna, cols.tipo, cols.nulo, cols.padrao
   ORDER BY cols.tabela, cols.ordem;
$$;

-- Seção acadêmica (DQL): as 16 tabelas com a quantidade de registros (COUNT).
CREATE FUNCTION contagem_tabelas()
RETURNS TABLE (tabela TEXT, descricao TEXT, registros BIGINT)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT c.relname::text AS nome, obj_description(c.oid, 'pg_class') AS descr
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'
     ORDER BY c.relname
  LOOP
    tabela := r.nome;
    descricao := r.descr;
    EXECUTE format('SELECT COUNT(*) FROM %I', r.nome) INTO registros;
    RETURN NEXT;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- Seção acadêmica: devolve o código SQL REAL de uma view ou função,
-- lido do catálogo do PostgreSQL (pg_get_viewdef / pg_get_functiondef).
-- Assim o texto mostrado no app é exatamente o que está no banco.
-- ---------------------------------------------------------------------
CREATE FUNCTION codigo_sql(p_objeto TEXT)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sql TEXT;
BEGIN
  SELECT 'CREATE VIEW ' || c.relname || ' AS' || chr(10) || pg_get_viewdef(c.oid, true)
    INTO v_sql
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'v' AND c.relname = p_objeto;

  IF v_sql IS NULL THEN
    SELECT string_agg(pg_get_functiondef(p.oid), chr(10) || chr(10))
      INTO v_sql
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = p_objeto AND left(p.proname, 1) <> '_';
  END IF;

  IF v_sql IS NULL THEN
    RAISE EXCEPTION 'Objeto % não encontrado.', p_objeto;
  END IF;
  RETURN v_sql;
END $$;

-- ---------------------------------------------------------------------
-- DTL (demonstração): mostra um ROLLBACK acontecendo, sem alterar nada.
-- Dentro de um bloco BEGIN ... EXCEPTION (um SAVEPOINT), dá baixa de 1
-- unidade numa peça e em seguida provoca um erro. O erro desfaz a baixa.
-- A função devolve o estoque antes, durante e depois.
-- ---------------------------------------------------------------------
CREATE FUNCTION demonstrar_rollback()
RETURNS TABLE (passo INT, descricao TEXT, qtd_estoque INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_peca  peca;
  v_durante INT;
  v_msg   TEXT;
BEGIN
  SELECT * INTO v_peca FROM peca WHERE peca.qtd_estoque > 0 ORDER BY id_peca LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nenhuma peça com estoque para a demonstração.';
  END IF;

  passo := 1; descricao := 'Antes: estoque de "' || v_peca.nome || '"'; qtd_estoque := v_peca.qtd_estoque;
  RETURN NEXT;

  BEGIN  -- bloco protegido: o PostgreSQL cria um SAVEPOINT aqui
    UPDATE peca SET qtd_estoque = peca.qtd_estoque - 1
     WHERE id_peca = v_peca.id_peca
    RETURNING peca.qtd_estoque INTO v_durante;

    passo := 2; descricao := 'Durante: UPDATE deu baixa de 1 unidade (ainda não confirmado)'; qtd_estoque := v_durante;
    RETURN NEXT;

    RAISE EXCEPTION 'Erro simulado depois da baixa';
  EXCEPTION WHEN OTHERS THEN
    v_msg := SQLERRM;  -- ROLLBACK TO SAVEPOINT: a baixa foi desfeita
  END;

  passo := 3; descricao := 'Erro: "' || v_msg || '". ROLLBACK desfez o UPDATE';
  SELECT peca.qtd_estoque INTO qtd_estoque FROM peca WHERE id_peca = v_peca.id_peca;
  RETURN NEXT;
END $$;
