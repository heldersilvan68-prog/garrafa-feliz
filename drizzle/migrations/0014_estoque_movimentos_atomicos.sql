CREATE OR REPLACE FUNCTION public.aplicar_movimentos_estoque(_movimentos jsonb, _pedido_id uuid DEFAULT NULL, _sincronizar boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  p public.products%ROWTYPE;
  o public.orders%ROWTYPE;
  r record;
  dc integer; dv integer; dp integer;
  ac integer; av integer; ap integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão expirada'; END IF;
  IF jsonb_typeof(_movimentos) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Movimentos inválidos'; END IF;
  IF _pedido_id IS NOT NULL THEN
    SELECT * INTO o FROM public.orders WHERE id = _pedido_id AND user_id = uid FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Venda não encontrada'; END IF;
  ELSIF _sincronizar THEN
    RAISE EXCEPTION 'A sincronização exige uma venda';
  END IF;
  FOR r IN
    WITH desejados AS (
      SELECT (m->>'produtoId')::uuid id, sum((m->>'cheio')::integer)::integer cheio,
        sum((m->>'vazio')::integer)::integer vazio, sum((m->>'patrimonio')::integer)::integer patrimonio
      FROM jsonb_array_elements(_movimentos) m GROUP BY 1
    ), anteriores AS (
      SELECT product_id id FROM public.returnable_movements
      WHERE _sincronizar AND order_id = _pedido_id AND user_id = uid GROUP BY 1
    )
    SELECT coalesce(d.id,a.id) id, coalesce(d.cheio,0) cheio, coalesce(d.vazio,0) vazio,
      coalesce(d.patrimonio,0) patrimonio FROM desejados d FULL JOIN anteriores a USING(id) ORDER BY 1
  LOOP
    SELECT * INTO p FROM public.products WHERE id = r.id AND user_id = uid FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado'; END IF;
    dc := r.cheio; dv := r.vazio; dp := r.patrimonio;
    IF _sincronizar AND p.retornavel THEN
      SELECT coalesce(sum(delta_cheio),0), coalesce(sum(delta_vazio),0), coalesce(sum(delta_patrimonio),0)
        INTO ac,av,ap FROM public.returnable_movements
        WHERE order_id = _pedido_id AND product_id = p.id AND user_id = uid;
      dc := dc - ac; dv := dv - av; dp := dp - ap;
    END IF;
    IF dc = 0 AND dv = 0 AND dp = 0 THEN CONTINUE; END IF;
    UPDATE public.products SET estoque_cheio = greatest(0, estoque_cheio + dc),
      estoque_vazio = greatest(0, estoque_vazio + dv), patrimonio_cascos = greatest(0, patrimonio_cascos + dp)
      WHERE id = p.id AND user_id = uid;
    IF p.retornavel AND _pedido_id IS NOT NULL THEN
      INSERT INTO public.returnable_movements(user_id,product_id,order_id,client_id,tipo,qtd,motivo,delta_cheio,delta_vazio,delta_patrimonio)
      VALUES(uid,p.id,_pedido_id,o.client_id,
        CASE WHEN o.status = 'cancelado' OR dc > 0 THEN 'estorno'::public.returnable_movement_type
          WHEN dp < 0 AND dc < 0 THEN 'venda_completa'::public.returnable_movement_type
          WHEN dp < 0 THEN 'venda_casco'::public.returnable_movement_type
          ELSE 'recolhido'::public.returnable_movement_type END,
        greatest(abs(dc),abs(dv),abs(dp)), 'Conferência de estoque · Venda #' || o.numero || ' · ' || p.nome,dc,dv,dp);
    END IF;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.aplicar_movimentos_estoque(jsonb,uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aplicar_movimentos_estoque(jsonb,uuid,boolean) TO authenticated;
