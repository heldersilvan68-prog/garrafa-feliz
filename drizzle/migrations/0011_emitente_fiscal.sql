CREATE TABLE public.fiscal_emitente (
  user_id uuid PRIMARY KEY,
  razao_social text NOT NULL DEFAULT '',
  nome_fantasia text NOT NULL DEFAULT '',
  cnpj text NOT NULL DEFAULT '',
  inscricao_estadual text NOT NULL DEFAULT '',
  regime_tributario text NOT NULL DEFAULT 'simples',
  logradouro text NOT NULL DEFAULT '',
  numero text NOT NULL DEFAULT '',
  bairro text NOT NULL DEFAULT '',
  municipio text NOT NULL DEFAULT '',
  codigo_municipio text NOT NULL DEFAULT '',
  uf text NOT NULL DEFAULT '',
  cep text NOT NULL DEFAULT '',
  telefone text NOT NULL DEFAULT '',
  ambiente text NOT NULL DEFAULT 'homologacao',
  serie_nfce integer NOT NULL DEFAULT 1,
  proximo_nfce integer NOT NULL DEFAULT 1,
  serie_nfe integer NOT NULL DEFAULT 1,
  proximo_nfe integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.fiscal_emitente IS 'Dados fiscais da empresa emitente para NFC-e (65) e NF-e (55)';
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fiscal_emitente TO authenticated;
GRANT ALL ON public.fiscal_emitente TO service_role;
ALTER TABLE public.fiscal_emitente ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Dono le emitente" ON public.fiscal_emitente FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Dono cria emitente" ON public.fiscal_emitente FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Dono edita emitente" ON public.fiscal_emitente FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Dono remove emitente" ON public.fiscal_emitente FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);