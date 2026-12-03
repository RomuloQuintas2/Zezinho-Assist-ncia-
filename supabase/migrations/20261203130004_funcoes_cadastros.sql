-- =====================================================================
-- Migration 4: FUNÇÕES de cadastro (DML + controle de transação)
-- Usadas onde o cadastro precisa de DELETE (que o app não pode fazer direto)
-- ou de várias tabelas na mesma transação.
-- =====================================================================

-- ---------------------------------------------------------------------
-- RF05, RF06, RN01 (DML + DTL): cria ou edita o cliente e substitui os
-- telefones (atributo multivalorado) na mesma transação.
-- CPF repetido: validado aqui e barrado pelo UNIQUE da tabela.
-- ---------------------------------------------------------------------
CREATE FUNCTION salvar_cliente(
  p_id_cliente INT,
  p_nome       TEXT,
  p_cpf        TEXT,
  p_email      TEXT,
  p_logradouro TEXT,
  p_numero     TEXT,
  p_bairro     TEXT,
  p_cidade     TEXT,
  p_uf         TEXT,
  p_telefones  TEXT[]
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id  INT := p_id_cliente;
  v_cpf TEXT := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  v_tel TEXT;
BEGIN
  IF coalesce(trim(p_nome), '') = '' THEN
    RAISE EXCEPTION 'Informe o nome do cliente.';
  END IF;
  IF v_cpf !~ '^\d{11}$' THEN
    RAISE EXCEPTION 'O CPF precisa ter 11 números.';
  END IF;
  IF EXISTS (SELECT 1 FROM cliente WHERE cpf = v_cpf AND id_cliente IS DISTINCT FROM v_id) THEN
    RAISE EXCEPTION 'Já existe um cliente com o CPF %.', v_cpf;
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO cliente (nome, cpf, email, logradouro, numero, bairro, cidade, uf)
    VALUES (trim(p_nome), v_cpf, nullif(trim(p_email), ''), nullif(trim(p_logradouro), ''),
            nullif(trim(p_numero), ''), nullif(trim(p_bairro), ''), nullif(trim(p_cidade), ''),
            nullif(upper(trim(p_uf)), ''))
    RETURNING id_cliente INTO v_id;
  ELSE
    UPDATE cliente
       SET nome = trim(p_nome), cpf = v_cpf, email = nullif(trim(p_email), ''),
           logradouro = nullif(trim(p_logradouro), ''), numero = nullif(trim(p_numero), ''),
           bairro = nullif(trim(p_bairro), ''), cidade = nullif(trim(p_cidade), ''),
           uf = nullif(upper(trim(p_uf)), '')
     WHERE id_cliente = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Cliente não encontrado.';
    END IF;
  END IF;

  -- Telefones: apaga os antigos e insere a lista nova (só dígitos, sem repetir)
  DELETE FROM cliente_telefone WHERE id_cliente = v_id;
  FOREACH v_tel IN ARRAY coalesce(p_telefones, ARRAY[]::TEXT[]) LOOP
    v_tel := regexp_replace(v_tel, '\D', '', 'g');
    CONTINUE WHEN v_tel = '';
    IF length(v_tel) NOT BETWEEN 10 AND 11 THEN
      RAISE EXCEPTION 'Telefone % inválido: use DDD + número (10 ou 11 dígitos).', v_tel;
    END IF;
    INSERT INTO cliente_telefone (id_cliente, telefone) VALUES (v_id, v_tel)
    ON CONFLICT DO NOTHING;
  END LOOP;

  RETURN v_id;
END $$;

-- ---------------------------------------------------------------------
-- RF03, RF04 (DML + DTL): cria ou edita funcionário e as categorias que ele
-- atende (tecnico_categoria). Quem não é técnico fica sem categorias.
-- senha_hash recebe um marcador fixo: o protótipo não tem login (RF01/RF02).
-- ---------------------------------------------------------------------
CREATE FUNCTION salvar_funcionario(
  p_id_funcionario INT,
  p_nome           TEXT,
  p_cpf            TEXT,
  p_email          TEXT,
  p_telefone       TEXT,
  p_cargo          cargo_funcionario,
  p_ativo          BOOLEAN,
  p_categorias     INT[]
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id  INT := p_id_funcionario;
  v_cpf TEXT := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
BEGIN
  IF coalesce(trim(p_nome), '') = '' OR coalesce(trim(p_email), '') = '' THEN
    RAISE EXCEPTION 'Informe nome e e-mail do funcionário.';
  END IF;
  IF v_cpf !~ '^\d{11}$' THEN
    RAISE EXCEPTION 'O CPF precisa ter 11 números.';
  END IF;
  IF EXISTS (SELECT 1 FROM funcionario WHERE cpf = v_cpf AND id_funcionario IS DISTINCT FROM v_id) THEN
    RAISE EXCEPTION 'Já existe um funcionário com o CPF %.', v_cpf;
  END IF;
  IF EXISTS (SELECT 1 FROM funcionario WHERE lower(email) = lower(trim(p_email))
              AND id_funcionario IS DISTINCT FROM v_id) THEN
    RAISE EXCEPTION 'Já existe um funcionário com o e-mail %.', trim(p_email);
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO funcionario (nome, cpf, email, senha_hash, telefone, cargo, ativo)
    VALUES (trim(p_nome), v_cpf, lower(trim(p_email)), 'NAO_UTILIZADO',
            nullif(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), ''),
            p_cargo, coalesce(p_ativo, TRUE))
    RETURNING id_funcionario INTO v_id;
  ELSE
    UPDATE funcionario
       SET nome = trim(p_nome), cpf = v_cpf, email = lower(trim(p_email)),
           telefone = nullif(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), ''),
           cargo = p_cargo, ativo = coalesce(p_ativo, ativo)
     WHERE id_funcionario = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Funcionário não encontrado.';
    END IF;
  END IF;

  DELETE FROM tecnico_categoria WHERE id_funcionario = v_id;
  IF p_cargo = 'TECNICO' THEN
    INSERT INTO tecnico_categoria (id_funcionario, id_categoria)
    SELECT DISTINCT v_id, unnest(coalesce(p_categorias, ARRAY[]::INT[]));
  END IF;

  RETURN v_id;
END $$;

-- RF03 (DML): ativa ou desativa um funcionário. Nunca apaga, para manter o histórico.
CREATE FUNCTION definir_ativo_funcionario(p_id_funcionario INT, p_ativo BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE funcionario SET ativo = p_ativo WHERE id_funcionario = p_id_funcionario;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Funcionário não encontrado.';
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- RF25 (DML): entrada de peças no estoque (compra), opcionalmente
-- atualizando o preço de custo.
-- ---------------------------------------------------------------------
CREATE FUNCTION entrada_estoque(p_id_peca INT, p_quantidade INT, p_preco_custo NUMERIC DEFAULT NULL)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_novo INT;
BEGIN
  IF coalesce(p_quantidade, 0) <= 0 THEN
    RAISE EXCEPTION 'A quantidade de entrada precisa ser maior que zero.';
  END IF;

  UPDATE peca
     SET qtd_estoque = qtd_estoque + p_quantidade,
         preco_custo = coalesce(p_preco_custo, preco_custo)
   WHERE id_peca = p_id_peca
  RETURNING qtd_estoque INTO v_novo;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Peça não encontrada.';
  END IF;
  RETURN v_novo;
END $$;

-- ---------------------------------------------------------------------
-- RF09, RF22, RF23, RF27 (DML): exclui um registro de cadastro.
-- Só as tabelas da lista. Se houver registros ligados (FK), o PostgreSQL
-- recusa o DELETE e a função devolve uma mensagem amigável.
-- ---------------------------------------------------------------------
CREATE FUNCTION excluir_registro(p_tabela TEXT, p_id INT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_linhas INT;
BEGIN
  IF p_tabela NOT IN ('categoria','marca','modelo','servico','fornecedor','peca','cliente','aparelho') THEN
    RAISE EXCEPTION 'Exclusão não permitida para %.', p_tabela;
  END IF;

  EXECUTE format('DELETE FROM %I WHERE %I = $1', p_tabela, 'id_' || p_tabela) USING p_id;
  GET DIAGNOSTICS v_linhas = ROW_COUNT;
  IF v_linhas = 0 THEN
    RAISE EXCEPTION 'Registro não encontrado.';
  END IF;
EXCEPTION
  WHEN foreign_key_violation THEN
    RAISE EXCEPTION 'Não dá para excluir: existem outros registros ligados a este (%). Exclua ou altere esses registros antes.',
      CASE p_tabela
        WHEN 'cliente'  THEN 'aparelhos do cliente'
        WHEN 'aparelho' THEN 'ordens de serviço'
        WHEN 'peca'     THEN 'ordens de serviço que usaram a peça'
        WHEN 'servico'  THEN 'ordens de serviço que usaram o serviço'
        WHEN 'modelo'   THEN 'aparelhos deste modelo'
        WHEN 'marca'    THEN 'modelos desta marca'
        WHEN 'categoria' THEN 'modelos, peças ou técnicos desta categoria'
        WHEN 'fornecedor' THEN 'peças deste fornecedor'
        ELSE 'registros relacionados'
      END;
END $$;
