CREATE TABLE public.fiscal_notas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  modelo TEXT NOT NULL,
  numero INTEGER NOT NULL,
  serie INTEGER NOT NULL,
  destinatario_nome TEXT,
  destinatario_documento TEXT,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'teste',
  xml TEXT NOT NULL,
  pedido_id UUID,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fiscal_notas_status_check CHECK (status IN ('teste', 'emitida', 'cancelada')),
  CONSTRAINT fiscal_notas_modelo_check CHECK (modelo IN ('65', '55')),
  CONSTRAINT fiscal_notas_numero_unico UNIQUE (user_id, modelo, numero)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fiscal_notas TO authenticated;
GRANT ALL ON public.fiscal_notas TO service_role;

ALTER TABLE public.fiscal_notas ENABLE ROW LEVEL SECURITY;

CREATE INDEX fiscal_notas_user_id_idx ON public.fiscal_notas (user_id, criado_em DESC);

CREATE POLICY "Dono le notas" ON public.fiscal_notas FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Dono cria notas" ON public.fiscal_notas FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Dono edita notas" ON public.fiscal_notas FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Dono remove notas" ON public.fiscal_notas FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);