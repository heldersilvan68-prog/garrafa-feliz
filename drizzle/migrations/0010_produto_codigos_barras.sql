ALTER TABLE public.products ADD COLUMN IF NOT EXISTS codigos_barras text[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS products_codigos_barras_idx ON public.products USING gin (codigos_barras);
COMMENT ON COLUMN public.products.codigos_barras IS 'Códigos de barras do produto (unidade, fardo etc.) para leitura por leitor.';