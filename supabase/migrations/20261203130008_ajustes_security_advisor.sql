-- =====================================================================
-- Migration 8: ajustes pedidos pelo Security Advisor do Supabase
--
-- 1) Funções só de leitura que não precisam de privilégio extra passam a
--    SECURITY INVOKER (rodam com as permissões de quem chama).
-- 2) EXECUTE das funções sai de PUBLIC e de "authenticated" (o protótipo não
--    tem login, então ninguém usa esse papel) e fica só com "anon".
--
-- Avisos que continuam, de propósito: as funções SECURITY DEFINER da OS
-- (abrir_os, adicionar_peca_os, mudar_status_os...) e consultar_os precisam
-- ser chamadas pelo anon. É assim que o app sem login altera OS, estoque e
-- pagamentos SEM ter permissão direta nessas tabelas. Ver README, seção de
-- segurança e limitações.
-- =====================================================================

ALTER FUNCTION dicionario_dados()  SECURITY INVOKER;
ALTER FUNCTION contagem_tabelas()  SECURITY INVOKER;
ALTER FUNCTION codigo_sql(TEXT)    SECURITY INVOKER;

DO $$
DECLARE
  f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS assinatura, p.proname
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, authenticated', f.assinatura);
    IF left(f.proname, 1) <> '_' THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon', f.assinatura);
    END IF;
  END LOOP;
END $$;
