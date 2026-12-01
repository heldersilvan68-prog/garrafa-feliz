import type React from "react";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { mapearClientes, type ClienteRow, type CompraRow } from "@/lib/mapeadores";
import { ordenarPorCodigo, type Cliente } from "@/lib/clientes";
import { isoLocal } from "@/lib/periodo";
import { buscarTodos } from "@/lib/supabase-paginado";

type Ctx = {
  clientes: Cliente[];
  carregando: boolean;
  salvar: (c: Cliente) => void;
  remover: (id: string) => void;
  registrarCompra: (id: string, descricao: string, valor: number, data: string, pedidoId?: string) => void;
  /** Remove do histórico a compra vinculada a um pedido (usado no cancelamento). */
  removerCompraPorPedido: (pedidoId: string) => Promise<void>;
  ajustarDivida: (id: string, delta: number) => void;
  /** Define o saldo devedor exato do cliente (sincronização com os fiados em aberto). */
  definirDivida: (id: string, valor: number) => Promise<void>;
  /** Ajusta os cascos que o cliente tem na rua (positivo = levou, negativo = devolveu). */
  ajustarVasilhames: (id: string, delta: number) => Promise<void>;
  /** Ajusta o saldo de vales do cliente (positivo = comprou pacote, negativo = resgatou). */
  ajustarVales: (id: string, delta: number) => Promise<void>;
  /** Ajusta o crédito em R$ do cliente (positivo = crédito, negativo = utilizado). */
  ajustarCredito: (id: string, delta: number) => Promise<void>;
  /** Importa clientes em lote (planilha CSV), preservando código e data de cadastro. */
  importar: (lista: ClienteImportado[]) => Promise<number>;
};

/** Registro mínimo aceito na importação de clientes por CSV. */
export type ClienteImportado = {
  codigo?: string;
  nome: string;
  telefone?: string;
  endereco?: string;
  bairro?: string;
  cadastradoEm?: string;
};

const ClientesContext = (((globalThis as Record<string, unknown>).__ctx_ClientesContext ??= createContext<Ctx | null>(null)) as React.Context<Ctx | null>);

export function ClientesProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();

  const { data: clientes = [], isLoading } = useQuery({
    queryKey: ["clientes", userId],
    enabled: !!userId,
    queryFn: async () => {
      const [linhas, compras] = await Promise.all([
        buscarTodos<ClienteRow>((de, ate) =>
          supabase
            .from("clients")
            .select("*")
            .order("nome", { ascending: true })
            .range(de, ate),
        ),
        buscarTodos<CompraRow>((de, ate) =>
          supabase.from("client_purchases").select("*").range(de, ate),
        ),
      ]);
      // Ordem global: código numérico crescente (1, 2, 3... 10, 11).
      return ordenarPorCodigo(mapearClientes(linhas, compras));
    },
  });

  const invalidar = () => queryClient.invalidateQueries({ queryKey: ["clientes"] });

  const useMutacao = <T,>(fn: (v: T) => Promise<void>, erro: string) =>
    useMutation({
      mutationFn: fn,
      onSuccess: invalidar,
      onError: (e: Error) => toast.error(`${erro}: ${e.message}`),
    });

  const salvarMut = useMutacao<Cliente>(async (c) => {
    if (!userId) throw new Error("Sessão expirada");
    const linha = {
      user_id: userId,
      code: c.codigo?.trim() || null,
      nome: c.nome,
      telefone: c.telefone,
      endereco: c.endereco,
      bairro: c.bairro ?? null,
      documento: c.documento ?? null,
      fiscal: (c.fiscal ?? {}) as never,
      divida: c.divida ?? 0,
      vasilhames_rua: c.vasilhamesRua ?? 0,
      vales_saldo: Math.max(0, Math.round(c.valesSaldo ?? 0)),
      consumo_medio_dias: c.consumoMedioDias,
      ultima_compra: c.ultimaCompra,
      parceiro: !!c.parceiro,
    };
    const existe = clientes.some((x) => x.id === c.id);
    const { error } = existe
      ? await supabase.from("clients").update(linha).eq("id", c.id)
      : await supabase
          .from("clients")
          // Data do cadastro sempre no fuso operacional (America/Bahia).
          .insert({ ...linha, cadastrado_em: c.cadastradoEm?.trim() || isoLocal(new Date()) });
    if (error) throw error;
  }, "Não foi possível salvar o cliente");

  const removerMut = useMutacao<string>(async (id) => {
    const { error } = await supabase.from("clients").delete().eq("id", id);
    if (error) throw error;
  }, "Não foi possível remover o cliente");

  const compraMut = useMutacao<{
    id: string;
    descricao: string;
    valor: number;
    data: string;
    pedidoId?: string;
  }>(async ({ id, descricao, valor, data, pedidoId }) => {
    if (!userId) throw new Error("Sessão expirada");
    const { error } = await supabase
      .from("client_purchases")
      .insert({ user_id: userId, client_id: id, descricao, valor, data, order_id: pedidoId ?? null });
    if (error) throw error;
    const { error: erroCliente } = await supabase
      .from("clients")
      .update({ ultima_compra: data })
      .eq("id", id);
    if (erroCliente) throw erroCliente;
  }, "Não foi possível registrar a compra");

  const removerCompraPorPedidoMut = useMutacao<string>(async (pedidoId) => {
    const { error } = await supabase
      .from("client_purchases")
      .delete()
      .eq("order_id", pedidoId);
    if (error) throw error;
    // Recalcula a última compra do cliente sem o pedido removido.
    const { data: pedido } = await supabase.from("orders").select("client_id").eq("id", pedidoId).maybeSingle();
    if (pedido?.client_id) {
      const { data: ultima } = await supabase
        .from("client_purchases")
        .select("data")
        .eq("client_id", pedido.client_id)
        .order("data", { ascending: false })
        .limit(1)
        .maybeSingle();
      await supabase.from("clients").update({ ultima_compra: ultima?.data ?? null }).eq("id", pedido.client_id);
    }
  }, "Não foi possível remover a compra do histórico");

  const dividaMut = useMutacao<{ id: string; delta: number }>(async ({ id, delta }) => {
    const atual = clientes.find((c) => c.id === id)?.divida ?? 0;
    const { error } = await supabase
      .from("clients")
      .update({ divida: Math.max(0, atual + delta) })
      .eq("id", id);
    if (error) throw error;
  }, "Não foi possível atualizar a caderneta");

  const definirDividaMut = useMutacao<{ id: string; valor: number }>(async ({ id, valor }) => {
    const { error } = await supabase
      .from("clients")
      .update({ divida: Math.max(0, Math.round(valor * 100) / 100) })
      .eq("id", id);
    if (error) throw error;
  }, "Não foi possível atualizar a caderneta");

  const vasilhamesMut = useMutacao<{ id: string; delta: number }>(async ({ id, delta }) => {
    const atual = clientes.find((c) => c.id === id)?.vasilhamesRua ?? 0;
    const { error } = await supabase
      .from("clients")
      .update({ vasilhames_rua: Math.max(0, atual + delta) })
      .eq("id", id);
    if (error) throw error;
  }, "Não foi possível atualizar os vasilhames do cliente");

  const valesMut = useMutacao<{ id: string; delta: number }>(async ({ id, delta }) => {
    const { data, error: erroSaldo } = await supabase.from("clients").select("vales_saldo").eq("id", id).single();
    if (erroSaldo) throw erroSaldo;
    const atual = data.vales_saldo ?? 0;
    const { error } = await supabase
      .from("clients")
      .update({ vales_saldo: Math.max(0, atual + delta) })
      .eq("id", id);
    if (error) throw error;
  }, "Não foi possível atualizar o saldo de vales");

  const creditoMut = useMutacao<{ id: string; delta: number }>(async ({ id, delta }) => {
    const { data, error: e1 } = await supabase.from("clients").select("*").eq("id", id).single();
    if (e1) throw e1;
    const atual = Number((data as { saldo_credito?: number }).saldo_credito ?? 0);
    const novo = Math.max(0, Math.round((atual + delta) * 100) / 100);
    const { error } = await supabase
      .from("clients")
      .update({ saldo_credito: novo } as never)
      .eq("id", id);
    if (error) throw error;
  }, "Não foi possível atualizar o crédito do cliente");

  const importarMut = useMutation({
    mutationFn: async (lista: ClienteImportado[]) => {
      if (!userId) throw new Error("Sessão expirada");
      const hoje = isoLocal(new Date());
      const linhas = lista
        .filter((c) => c.nome?.trim())
        .map((c) => ({
          user_id: userId,
          code: c.codigo?.trim() || null,
          nome: c.nome.trim(),
          telefone: c.telefone?.trim() || "",
          endereco: c.endereco?.trim() || "",
          bairro: c.bairro?.trim() || null,
          consumo_medio_dias: 7,
          cadastrado_em: c.cadastradoEm?.trim() || hoje,
          ultima_compra: c.cadastradoEm?.trim() || hoje,
        }));
      if (linhas.length === 0) return 0;
      const { error } = await supabase.from("clients").insert(linhas);
      if (error) throw error;
      return linhas.length;
    },
    onSuccess: invalidar,
    onError: (e: Error) => toast.error(`Falha na importação: ${e.message}`),
  });

  const valor = useMemo<Ctx>(
    () => ({
      clientes,
      carregando: isLoading,
      salvar: (c) => salvarMut.mutate(c),
      remover: (id) => removerMut.mutate(id),
      registrarCompra: (id, descricao, valorCompra, data, pedidoId) =>
        compraMut.mutate({ id, descricao, valor: valorCompra, data, pedidoId }),
      removerCompraPorPedido: (pedidoId) =>
        removerCompraPorPedidoMut.mutateAsync(pedidoId).then(() => undefined),
      ajustarDivida: (id, delta) => dividaMut.mutate({ id, delta }),
      definirDivida: (id, valorDivida) =>
        definirDividaMut.mutateAsync({ id, valor: valorDivida }).then(() => undefined),
      ajustarVasilhames: (id, delta) =>
        vasilhamesMut.mutateAsync({ id, delta }).then(() => undefined),
      ajustarVales: (id, delta) => valesMut.mutateAsync({ id, delta }).then(() => undefined),
      ajustarCredito: (id, delta) => creditoMut.mutateAsync({ id, delta }).then(() => undefined),
      importar: (lista) => importarMut.mutateAsync(lista),
    }),
    [clientes, isLoading, salvarMut.mutate, removerMut.mutate, compraMut.mutate, removerCompraPorPedidoMut.mutateAsync, dividaMut.mutate, definirDividaMut.mutateAsync, vasilhamesMut.mutateAsync, valesMut.mutateAsync, creditoMut.mutateAsync, importarMut.mutateAsync],
  );

  return (
    <ClientesContext.Provider
      value={valor}
    >
      {children}
    </ClientesContext.Provider>
  );
}

export function useClientes() {
  const ctx = useContext(ClientesContext);
  if (!ctx) throw new Error("useClientes precisa estar dentro de ClientesProvider");
  return ctx;
}
