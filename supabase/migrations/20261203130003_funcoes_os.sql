-- =====================================================================
-- Migration 3: FUNÇÕES da Ordem de Serviço (DML + controle de transação)
--
-- No PostgreSQL, cada chamada de função roda inteira dentro de UMA transação.
-- Se qualquer comando falhar ou se a função fizer RAISE EXCEPTION, tudo o que
-- ela já fez é desfeito (ROLLBACK). Se terminar sem erro, vale tudo (COMMIT).
-- É o mesmo efeito de escrever BEGIN; ... COMMIT; / ROLLBACK; à mão.
--
-- As funções são SECURITY DEFINER: rodam com as permissões do dono, porque
-- o app (papel anon) não pode escrever direto em ordem_servico, os_peca,
-- historico_status, pagamento nem em peca.qtd_estoque (ver migration 7).
-- search_path fixo evita sequestro de nomes (recomendação do Supabase).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Auxiliares internas (não ficam expostas ao app)
-- ---------------------------------------------------------------------

-- Formata valor em reais no padrão brasileiro (1.234,56) para mensagens de erro.
CREATE FUNCTION _brl(p_valor NUMERIC)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT 'R$ ' || translate(to_char(coalesce(p_valor, 0), 'FM999,999,990.00'), ',.', '.,');
$$;

-- RN07: carrega a OS travando a linha (FOR UPDATE) e bloqueia OS finalizada.
CREATE FUNCTION _os_editavel(p_id_os INT)
RETURNS ordem_servico
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_os ordem_servico;
BEGIN
  SELECT * INTO v_os FROM ordem_servico WHERE id_os = p_id_os FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS nº % não encontrada.', p_id_os;
  END IF;
  IF v_os.status IN ('ENTREGUE','CANCELADA') THEN
    RAISE EXCEPTION 'A OS nº % está %. Ela não pode mais ser alterada, só consultada.',
      p_id_os, lower(v_os.status::text);
  END IF;
  RETURN v_os;
END $$;

-- Funcionário em atendimento precisa existir e estar ativo.
CREATE FUNCTION _exigir_funcionario(p_id INT)
RETURNS funcionario
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_f funcionario;
BEGIN
  SELECT * INTO v_f FROM funcionario WHERE id_funcionario = p_id;
  IF NOT FOUND OR NOT v_f.ativo THEN
    RAISE EXCEPTION 'Escolha um funcionário ativo em "Funcionário em atendimento".';
  END IF;
  RETURN v_f;
END $$;

-- RN03: só funcionário com cargo TECNICO (e ativo) pode ser técnico responsável.
CREATE FUNCTION _exigir_tecnico(p_id INT)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF p_id IS NULL THEN
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM funcionario
                  WHERE id_funcionario = p_id AND cargo = 'TECNICO' AND ativo) THEN
    RAISE EXCEPTION 'Só funcionários ativos com cargo Técnico podem ser responsáveis por uma OS.';
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- RF16 (DQL): transições de status permitidas a partir do status atual.
-- O app usa esta função para mostrar só os botões válidos.
-- ---------------------------------------------------------------------
CREATE FUNCTION transicoes_validas(p_status status_os)
RETURNS status_os[]
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_status
    WHEN 'ABERTA'               THEN ARRAY['EM_DIAGNOSTICO','CANCELADA']
    WHEN 'EM_DIAGNOSTICO'       THEN ARRAY['AGUARDANDO_APROVACAO','CANCELADA']
    WHEN 'AGUARDANDO_APROVACAO' THEN ARRAY['APROVADA','EM_DIAGNOSTICO','CANCELADA']
    WHEN 'APROVADA'             THEN ARRAY['EM_REPARO','CANCELADA']
    WHEN 'EM_REPARO'            THEN ARRAY['AGUARDANDO_PECA','PRONTA','CANCELADA']
    WHEN 'AGUARDANDO_PECA'      THEN ARRAY['EM_REPARO','CANCELADA']
    WHEN 'PRONTA'               THEN ARRAY['ENTREGUE']
    ELSE ARRAY[]::text[]
  END::status_os[];
$$;

-- ---------------------------------------------------------------------
-- RF10, RF12, RF17 (DML + DTL): abre a OS e grava o 1º histórico (ABERTA).
-- As duas inserções ficam na mesma transação.
-- ---------------------------------------------------------------------
CREATE FUNCTION abrir_os(
  p_id_aparelho      INT,
  p_id_atendente     INT,
  p_defeito_relatado TEXT,
  p_acessorios       TEXT DEFAULT NULL,
  p_id_tecnico       INT  DEFAULT NULL,
  p_previsao_entrega DATE DEFAULT NULL,
  p_garantia_dias    INT  DEFAULT 90
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id_os INT;
BEGIN
  PERFORM _exigir_funcionario(p_id_atendente);
  PERFORM _exigir_tecnico(p_id_tecnico);

  IF coalesce(trim(p_defeito_relatado), '') = '' THEN
    RAISE EXCEPTION 'Informe o defeito relatado pelo cliente.';
  END IF;
  IF p_previsao_entrega IS NOT NULL AND p_previsao_entrega < CURRENT_DATE THEN
    RAISE EXCEPTION 'A previsão de entrega não pode ser uma data passada.';
  END IF;

  INSERT INTO ordem_servico (id_aparelho, id_atendente, id_tecnico, defeito_relatado,
                             acessorios, previsao_entrega, garantia_dias)
  VALUES (p_id_aparelho, p_id_atendente, p_id_tecnico, trim(p_defeito_relatado),
          nullif(trim(p_acessorios), ''), p_previsao_entrega, coalesce(p_garantia_dias, 90))
  RETURNING id_os INTO v_id_os;

  INSERT INTO historico_status (id_os, id_funcionario, status, observacao)
  VALUES (v_id_os, p_id_atendente, 'ABERTA', 'Aparelho recebido na loja');

  RETURN v_id_os;
END $$;

-- ---------------------------------------------------------------------
-- RF12, RF13, RF18 (DML): edita diagnóstico, técnico, previsão e dados da OS.
-- ---------------------------------------------------------------------
CREATE FUNCTION atualizar_os(
  p_id_os            INT,
  p_defeito_relatado TEXT,
  p_acessorios       TEXT,
  p_diagnostico      TEXT,
  p_id_tecnico       INT,
  p_previsao_entrega DATE,
  p_garantia_dias    INT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM _os_editavel(p_id_os);
  PERFORM _exigir_tecnico(p_id_tecnico);

  IF coalesce(trim(p_defeito_relatado), '') = '' THEN
    RAISE EXCEPTION 'Informe o defeito relatado pelo cliente.';
  END IF;

  UPDATE ordem_servico
     SET defeito_relatado = trim(p_defeito_relatado),
         acessorios       = nullif(trim(p_acessorios), ''),
         diagnostico      = nullif(trim(p_diagnostico), ''),
         id_tecnico       = p_id_tecnico,
         previsao_entrega = p_previsao_entrega,
         garantia_dias    = coalesce(p_garantia_dias, garantia_dias)
   WHERE id_os = p_id_os;
END $$;

-- ---------------------------------------------------------------------
-- RF14, RN04 (DML): adiciona serviço ao orçamento.
-- O valor é COPIADO do catálogo (servico.valor_base) para os_servico.valor_cobrado.
-- Mudar o catálogo depois não altera esta OS.
-- Se o serviço já está na OS (PK composta id_os + id_servico), soma a quantidade.
-- ---------------------------------------------------------------------
CREATE FUNCTION adicionar_servico_os(
  p_id_os      INT,
  p_id_servico INT,
  p_quantidade INT     DEFAULT 1,
  p_valor      NUMERIC DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_valor NUMERIC(10,2);
BEGIN
  PERFORM _os_editavel(p_id_os);

  IF coalesce(p_quantidade, 0) <= 0 THEN
    RAISE EXCEPTION 'A quantidade precisa ser maior que zero.';
  END IF;

  SELECT valor_base INTO v_valor FROM servico WHERE id_servico = p_id_servico;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Serviço não encontrado.';
  END IF;

  INSERT INTO os_servico (id_os, id_servico, quantidade, valor_cobrado)
  VALUES (p_id_os, p_id_servico, p_quantidade, coalesce(p_valor, v_valor))
  ON CONFLICT (id_os, id_servico)
  DO UPDATE SET quantidade = os_servico.quantidade + EXCLUDED.quantidade;
END $$;

-- RF14 (DML): remove um serviço do orçamento.
CREATE FUNCTION remover_servico_os(p_id_os INT, p_id_servico INT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM _os_editavel(p_id_os);
  DELETE FROM os_servico WHERE id_os = p_id_os AND id_servico = p_id_servico;
END $$;

-- ---------------------------------------------------------------------
-- RF14, RF24, RN04, RN05 (DML + DTL): adiciona peça à OS e dá baixa no estoque.
--
-- Passo 1: UPDATE peca ... WHERE qtd_estoque >= quantidade
--          (a linha da peça fica travada até o fim da transação, então duas
--           OS não conseguem pegar a mesma última unidade ao mesmo tempo).
-- Passo 2: se nenhuma linha foi atualizada, não há estoque: RAISE EXCEPTION
--          desfaz tudo (ROLLBACK) e o app mostra a mensagem.
-- Passo 3: INSERT em os_peca copiando preco_venda para valor_unitario.
-- Última barreira: o CHECK (qtd_estoque >= 0) da tabela peca.
-- ---------------------------------------------------------------------
CREATE FUNCTION adicionar_peca_os(
  p_id_os      INT,
  p_id_peca    INT,
  p_quantidade INT DEFAULT 1
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_preco   NUMERIC(10,2);
  v_nome    TEXT;
  v_estoque INT;
BEGIN
  PERFORM _os_editavel(p_id_os);

  IF coalesce(p_quantidade, 0) <= 0 THEN
    RAISE EXCEPTION 'A quantidade precisa ser maior que zero.';
  END IF;

  -- Passo 1: baixa no estoque (só se houver quantidade suficiente)
  UPDATE peca
     SET qtd_estoque = qtd_estoque - p_quantidade
   WHERE id_peca = p_id_peca
     AND qtd_estoque >= p_quantidade
  RETURNING preco_venda INTO v_preco;

  -- Passo 2: sem estoque -> erro -> ROLLBACK automático
  IF NOT FOUND THEN
    SELECT nome, qtd_estoque INTO v_nome, v_estoque FROM peca WHERE id_peca = p_id_peca;
    IF v_nome IS NULL THEN
      RAISE EXCEPTION 'Peça não encontrada.';
    END IF;
    RAISE EXCEPTION 'Estoque insuficiente: "%" tem % unidade(s) e você pediu %.',
      v_nome, v_estoque, p_quantidade;
  END IF;

  -- Passo 3: item da OS com o preço praticado hoje
  INSERT INTO os_peca (id_os, id_peca, quantidade, valor_unitario)
  VALUES (p_id_os, p_id_peca, p_quantidade, v_preco)
  ON CONFLICT (id_os, id_peca)
  DO UPDATE SET quantidade = os_peca.quantidade + EXCLUDED.quantidade;
END $$;

-- ---------------------------------------------------------------------
-- RF14, RF24 (DML + DTL): remove a peça da OS e devolve ao estoque.
-- ---------------------------------------------------------------------
CREATE FUNCTION remover_peca_os(p_id_os INT, p_id_peca INT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qtd INT;
BEGIN
  PERFORM _os_editavel(p_id_os);

  DELETE FROM os_peca
   WHERE id_os = p_id_os AND id_peca = p_id_peca
  RETURNING quantidade INTO v_qtd;

  IF v_qtd IS NULL THEN
    RAISE EXCEPTION 'Esta peça não está na OS.';
  END IF;

  UPDATE peca SET qtd_estoque = qtd_estoque + v_qtd WHERE id_peca = p_id_peca;
END $$;

-- ---------------------------------------------------------------------
-- RF15, RF16, RF17, RF24 (DML + DTL): cancela a OS (ou registra a recusa do
-- orçamento), devolve TODAS as peças ao estoque e grava o histórico.
-- Os itens continuam na OS como registro do orçamento recusado.
-- ---------------------------------------------------------------------
CREATE FUNCTION cancelar_os(p_id_os INT, p_id_funcionario INT, p_observacao TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM _exigir_funcionario(p_id_funcionario);
  PERFORM _os_editavel(p_id_os);

  UPDATE peca p
     SET qtd_estoque = p.qtd_estoque + osp.quantidade
    FROM os_peca osp
   WHERE osp.id_os = p_id_os
     AND p.id_peca = osp.id_peca;

  UPDATE ordem_servico SET status = 'CANCELADA' WHERE id_os = p_id_os;

  INSERT INTO historico_status (id_os, id_funcionario, status, observacao)
  VALUES (p_id_os, p_id_funcionario, 'CANCELADA',
          coalesce(nullif(trim(p_observacao), ''), 'OS cancelada'));
END $$;

-- ---------------------------------------------------------------------
-- RF19, RF30, RN06 (DML + DTL): registra a entrega.
-- Só OS PRONTA. Com saldo devedor, exige confirmação (p_confirmar_saldo).
-- A garantia passa a contar a partir de data_entrega.
-- ---------------------------------------------------------------------
CREATE FUNCTION registrar_entrega(
  p_id_os           INT,
  p_id_funcionario  INT,
  p_garantia_dias   INT     DEFAULT NULL,
  p_observacao      TEXT    DEFAULT NULL,
  p_confirmar_saldo BOOLEAN DEFAULT FALSE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_os    ordem_servico;
  v_saldo NUMERIC(10,2);
BEGIN
  PERFORM _exigir_funcionario(p_id_funcionario);
  v_os := _os_editavel(p_id_os);

  IF v_os.status <> 'PRONTA' THEN
    RAISE EXCEPTION 'Só é possível entregar uma OS com status Pronta.';
  END IF;

  SELECT saldo INTO v_saldo FROM vw_os_totais WHERE id_os = p_id_os;
  IF v_saldo > 0 AND NOT coalesce(p_confirmar_saldo, FALSE) THEN
    RAISE EXCEPTION 'SALDO_DEVEDOR: esta OS ainda tem saldo devedor de %. Confirme para entregar mesmo assim.',
      _brl(v_saldo);
  END IF;

  UPDATE ordem_servico
     SET status        = 'ENTREGUE',
         data_entrega  = now(),
         garantia_dias = coalesce(p_garantia_dias, garantia_dias)
   WHERE id_os = p_id_os;

  INSERT INTO historico_status (id_os, id_funcionario, status, observacao)
  VALUES (p_id_os, p_id_funcionario, 'ENTREGUE',
          coalesce(nullif(trim(p_observacao), ''), 'Aparelho entregue ao cliente'));
END $$;

-- ---------------------------------------------------------------------
-- RF15, RF16, RF17, RN02 (DML + DTL): muda o status e grava o histórico
-- na mesma transação. Valida a transição com transicoes_validas().
-- CANCELADA e ENTREGUE são repassadas para as funções próprias.
-- ---------------------------------------------------------------------
CREATE FUNCTION mudar_status_os(
  p_id_os          INT,
  p_novo_status    status_os,
  p_id_funcionario INT,
  p_observacao     TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_os    ordem_servico;
  v_itens INT;
BEGIN
  PERFORM _exigir_funcionario(p_id_funcionario);
  v_os := _os_editavel(p_id_os);

  IF NOT (p_novo_status = ANY (transicoes_validas(v_os.status))) THEN
    RAISE EXCEPTION 'Não é possível passar de % para %.',
      replace(v_os.status::text, '_', ' '), replace(p_novo_status::text, '_', ' ');
  END IF;

  IF p_novo_status = 'CANCELADA' THEN
    PERFORM cancelar_os(p_id_os, p_id_funcionario, p_observacao);
    RETURN;
  ELSIF p_novo_status = 'ENTREGUE' THEN
    RAISE EXCEPTION 'Use a aba Entrega para registrar a entrega.';
  END IF;

  IF p_novo_status = 'EM_DIAGNOSTICO' AND v_os.id_tecnico IS NULL THEN
    RAISE EXCEPTION 'Atribua um técnico antes de iniciar o diagnóstico.';
  END IF;

  IF p_novo_status = 'AGUARDANDO_APROVACAO' THEN
    SELECT (SELECT COUNT(*) FROM os_servico WHERE id_os = p_id_os)
         + (SELECT COUNT(*) FROM os_peca    WHERE id_os = p_id_os)
      INTO v_itens;
    IF v_itens = 0 THEN
      RAISE EXCEPTION 'Monte o orçamento (serviços ou peças) antes de enviar para aprovação.';
    END IF;
  END IF;

  -- RN02: EM_REPARO só depois da aprovação (a transição já garante, e conferimos a data)
  IF p_novo_status = 'EM_REPARO' AND v_os.data_aprovacao IS NULL THEN
    RAISE EXCEPTION 'A OS só pode entrar em reparo depois que o orçamento for aprovado.';
  END IF;

  UPDATE ordem_servico
     SET status         = p_novo_status,
         data_aprovacao = CASE WHEN p_novo_status = 'APROVADA' THEN now() ELSE data_aprovacao END
   WHERE id_os = p_id_os;

  INSERT INTO historico_status (id_os, id_funcionario, status, observacao)
  VALUES (p_id_os, p_id_funcionario, p_novo_status, nullif(trim(p_observacao), ''));
END $$;

-- ---------------------------------------------------------------------
-- RF28, RN07 (DML): registra um pagamento (permite sinal + restante).
-- Não deixa pagar mais que o saldo nem pagar OS finalizada.
-- ---------------------------------------------------------------------
CREATE FUNCTION registrar_pagamento(
  p_id_os    INT,
  p_valor    NUMERIC,
  p_forma    forma_pagamento,
  p_parcelas INT DEFAULT 1
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_saldo NUMERIC(10,2);
  v_id    INT;
BEGIN
  PERFORM _os_editavel(p_id_os);

  IF coalesce(p_valor, 0) <= 0 THEN
    RAISE EXCEPTION 'O valor do pagamento precisa ser maior que zero.';
  END IF;
  IF p_forma <> 'CREDITO' AND coalesce(p_parcelas, 1) <> 1 THEN
    RAISE EXCEPTION 'Parcelamento só existe no cartão de crédito.';
  END IF;

  SELECT saldo INTO v_saldo FROM vw_os_totais WHERE id_os = p_id_os;
  IF p_valor > v_saldo THEN
    RAISE EXCEPTION 'O valor (%) é maior que o saldo da OS (%).',
      _brl(p_valor), _brl(v_saldo);
  END IF;

  INSERT INTO pagamento (id_os, valor, forma, parcelas)
  VALUES (p_id_os, p_valor, p_forma, coalesce(p_parcelas, 1))
  RETURNING id_pagamento INTO v_id;

  RETURN v_id;
END $$;

-- ---------------------------------------------------------------------
-- RF21, RN06 (DQL): OS entregues deste aparelho que ainda estão na garantia.
-- Garantia vale até data_entrega + garantia_dias.
-- ---------------------------------------------------------------------
CREATE FUNCTION verificar_garantia(p_id_aparelho INT, p_ignorar_os INT DEFAULT NULL)
RETURNS TABLE (id_os INT, data_entrega TIMESTAMPTZ, garantia_ate DATE, dias_restantes INT, servicos TEXT)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT os.id_os,
         os.data_entrega,
         (os.data_entrega + make_interval(days => os.garantia_dias))::date,
         ((os.data_entrega + make_interval(days => os.garantia_dias))::date - CURRENT_DATE),
         (SELECT string_agg(s.descricao, ', ')
            FROM os_servico oss JOIN servico s ON s.id_servico = oss.id_servico
           WHERE oss.id_os = os.id_os)
    FROM ordem_servico os
   WHERE os.id_aparelho = p_id_aparelho
     AND os.status = 'ENTREGUE'
     AND os.id_os IS DISTINCT FROM p_ignorar_os
     AND os.data_entrega + make_interval(days => os.garantia_dias) >= now()
   ORDER BY os.data_entrega DESC;
$$;

-- ---------------------------------------------------------------------
-- RF04, RF12 (DQL): técnicos ativos, primeiro os que atendem a categoria
-- (via tecnico_categoria), com quantas OS cada um tem em andamento.
-- ---------------------------------------------------------------------
CREATE FUNCTION tecnicos_da_categoria(p_id_categoria INT)
RETURNS TABLE (id_funcionario INT, nome VARCHAR, atende_categoria BOOLEAN, os_em_andamento BIGINT)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT f.id_funcionario,
         f.nome,
         EXISTS (SELECT 1 FROM tecnico_categoria tc
                  WHERE tc.id_funcionario = f.id_funcionario
                    AND tc.id_categoria = p_id_categoria) AS atende_categoria,
         (SELECT COUNT(*) FROM ordem_servico os
           WHERE os.id_tecnico = f.id_funcionario
             AND os.status NOT IN ('ENTREGUE','CANCELADA')) AS os_em_andamento
    FROM funcionario f
   WHERE f.cargo = 'TECNICO' AND f.ativo
   ORDER BY atende_categoria DESC, os_em_andamento, f.nome;
$$;
