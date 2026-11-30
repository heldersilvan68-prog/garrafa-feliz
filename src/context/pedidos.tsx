import type React from "react";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useEstoque } from "@/context/estoque";
import { pedidosLojaPrincipal } from "@/lib/sub-loja";
import {
  paraPedido,
  mapearPedidos,
  type ItemPedidoRow,
  type PagamentoPedidoRow,
  type PedidoRow,
} from "@/lib/mapeadores";
import { buscarTodos } from "@/lib/supabase-paginado";
import type { FormaPagamento, Pedido, StatusPedido } from "@/lib/pedidos";
import type { Database } from "@/integrations/supabase/types";

type NovoPedido = Omit<Pedido, "id" | "numero" | "criadoEm" | "status"> & {
  /** Status inicial — vendas de balcão já entram como concluídas. */
  status?: StatusPedido;
};

type Ctx = {
  pedidos: Pedido[];
  /** Pedidos sem os itens da Sub-Loja: base do caixa e do faturamento da loja central. */
  pedidosLoja: Pedido[];
  carregando: boolean;
  criar: (p: NovoPedido) => Promise<Pedido>;
  alterarStatus: (id: string, status: StatusPedido) => void;
  atualizar: (id: string, dados: Partial<Pedido>) => Promise<void>;
  cancelar: (id: string, motivo: string, observacao?: string) => Promise<void>;
  excluir: (id: string, numero: number) => Promise<void>;
  /**
   * Baixa de fiado. Com `converterParcelas`, a venda deixa de ser fiado e passa
   * a contar como venda direta na forma recebida (usado no mesmo dia da venda).
   */
  darBaixa: (id: string, forma: FormaPagamento, converterParcelas?: boolean) => void;
};

const PedidosContext = (((globalThis as Record<string, unknown>).__ctx_PedidosContext ??= createContext<Ctx | null>(null)) as React.Context<Ctx | null>);

export function PedidosProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();

  const { data: pedidos = [], isLoading } = useQuery({
    queryKey: ["pedidos", userId],
    enabled: !!userId,
    queryFn: async () => {
      const [linhas, itens, pagos] = await Promise.all([
        buscarTodos<PedidoRow>((de, ate) =>
          supabase
            .from("orders")
            .select("*")
            .order("created_at", { ascending: false })
            .range(de, ate),
        ),
        buscarTodos<ItemPedidoRow>((de, ate) =>
          supabase.from("order_items").select("*").range(de, ate),
        ),
        buscarTodos<PagamentoPedidoRow>((de, ate) =>
          supabase.from("order_payments").select("*").range(de, ate),
        ),
      ]);
      return mapearPedidos(linhas, itens, pagos);
    },
  });

  const invalidar = () => {
    // Uma venda mexe em saldo do cliente, caixa e estoque: recarrega tudo.
    for (const chave of ["pedidos", "clientes", "caixa", "produtos", "movimentos-vasilhames", "despesas", "acertos-parceria"]) {
      queryClient.invalidateQueries({ queryKey: [chave] });
    }
  };

  const useMutacao = <T,>(fn: (v: T) => Promise<void>, erro: string) =>
    useMutation({
      mutationFn: fn,
      onSuccess: invalidar,
      onError: (e: Error) => toast.error(`${erro}: ${e.message}`),
    });

  const criarMut = useMutation({
    mutationFn: async (dados: NovoPedido): Promise<Pedido> => {
      if (!userId) throw new Error("Sessão expirada");
      const numero = pedidos.reduce((m, p) => Math.max(m, p.numero), 1000) + 1;
      const { data: criado, error } = await supabase
        .from("orders")
        .insert({
          user_id: userId,
          numero,
          client_id: dados.clienteId || null,
          cliente_nome: dados.clienteNome,
          telefone: dados.telefone,
          endereco: dados.endereco,
          endereco_entrega: dados.enderecoEntrega,
          bairro: dados.bairro,
          total: dados.total,
          pagamento: dados.pagamento,
          pago: dados.pago,
          valor_fiado: dados.valorFiado ?? 0,
          troco_para: dados.trocoPara ?? null,
          vazios_recolhidos: dados.vaziosRecolhidos,
          desconto: dados.desconto ?? 0,
          vales_credito: dados.valesCredito ?? 0,
          vales_resgatados: dados.valesResgatados ?? 0,
          ...(dados.status ? { status: dados.status } : {}),
          entregador: dados.entregador,
          observacao: dados.observacao ?? null,
        })
        .select("*")
        .single();
      if (error) throw error;

      if (dados.itens.length > 0) {
        const { error: erroItens } = await supabase.from("order_items").insert(
          dados.itens.map((i) => ({
            user_id: userId,
            order_id: (criado as PedidoRow).id,
            product_id: i.produtoId || null,
            nome: i.nome,
            qtd: i.qtd,
            preco_unit: i.precoUnit,
            embalagem: i.embalagem ?? null,
            quantidade_embalagens: i.quantidadeEmbalagens ?? null,
            preco_embalagem: i.precoEmbalagem ?? null,
            rotulo_embalagem: i.rotuloEmbalagem ?? null,
            retornavel: i.retornavel,
            modo: i.modo,
            composicao: i.composicao ?? null,
            sub_loja: i.subLoja ?? false,
            cmv: i.cmv ?? null,
          })),
        );
        if (erroItens) throw erroItens;
      }

      if (dados.pagamentos.length > 0) {
        const { error: erroPagos } = await supabase.from("order_payments").insert(
          dados.pagamentos.map((x) => ({
            user_id: userId,
            order_id: (criado as PedidoRow).id,
            forma: x.forma,
            valor: x.valor,
          })),
        );
        if (erroPagos) throw erroPagos;
      }

      return {
        ...paraPedido(criado as PedidoRow, []),
        itens: dados.itens,
        pagamentos: dados.pagamentos,
      };
    },
    onSuccess: invalidar,
    onError: (e: Error) => toast.error(`Não foi possível criar o pedido: ${e.message}`),
  });

  const statusMut = useMutacao<{ id: string; status: StatusPedido }>(async ({ id, status }) => {
    const { error } = await supabase.from("orders").update({ status }).eq("id", id);
    if (error) throw error;
  }, "Não foi possível alterar o status");

  const atualizarMut = useMutacao<{ id: string; dados: Partial<Pedido> }>(
    async ({ id, dados }) => {
      if (!userId) throw new Error("Sessão expirada");
      const linha: Database["public"]["Tables"]["orders"]["Update"] = {};
      if (dados.clienteNome !== undefined) linha["cliente_nome"] = dados.clienteNome;
      if (dados.telefone !== undefined) linha["telefone"] = dados.telefone;
      if (dados.endereco !== undefined) linha["endereco"] = dados.endereco;
      if (dados.enderecoEntrega !== undefined)
        linha["endereco_entrega"] = dados.enderecoEntrega;
      if (dados.bairro !== undefined) linha["bairro"] = dados.bairro;
      if (dados.total !== undefined) linha["total"] = dados.total;
      if (dados.valesResgatados !== undefined) linha["vales_resgatados"] = dados.valesResgatados;
      if (dados.pagamento !== undefined) linha["pagamento"] = dados.pagamento;
      if (dados.pago !== undefined) linha["pago"] = dados.pago;
      if (dados.valorFiado !== undefined) linha["valor_fiado"] = dados.valorFiado;
      if (dados.trocoPara !== undefined) linha["troco_para"] = dados.trocoPara ?? null;
      if (dados.vaziosRecolhidos !== undefined)
        linha["vazios_recolhidos"] = dados.vaziosRecolhidos;
      if (dados.entregador !== undefined) linha["entregador"] = dados.entregador;
      if (dados.status !== undefined) linha["status"] = dados.status;
      if (dados.observacao !== undefined) linha["observacao"] = dados.observacao ?? null;

      if (Object.keys(linha).length > 0) {
        const { error } = await supabase.from("orders").update(linha).eq("id", id);
        if (error) throw error;
      }

      if (dados.pagamentos) {
        await supabase.from("order_payments").delete().eq("order_id", id);
        if (dados.pagamentos.length > 0) {
          const { error: erroPagos } = await supabase.from("order_payments").insert(
            dados.pagamentos.map((x) => ({
              user_id: userId,
              order_id: id,
              forma: x.forma,
              valor: x.valor,
            })),
          );
          if (erroPagos) throw erroPagos;
        }
      }

      if (dados.itens) {
        const { error: erroDelete } = await supabase
          .from("order_items")
          .delete()
          .eq("order_id", id);
        if (erroDelete) throw erroDelete;
        if (dados.itens.length > 0) {
          const { error: erroInsert } = await supabase.from("order_items").insert(
            dados.itens.map((i) => ({
              user_id: userId,
              order_id: id,
              product_id: i.produtoId || null,
              nome: i.nome,
              qtd: i.qtd,
              preco_unit: i.precoUnit,
              embalagem: i.embalagem ?? null,
              quantidade_embalagens: i.quantidadeEmbalagens ?? null,
              preco_embalagem: i.precoEmbalagem ?? null,
              rotulo_embalagem: i.rotuloEmbalagem ?? null,
              retornavel: i.retornavel,
              modo: i.modo,
              composicao: i.composicao ?? null,
              sub_loja: i.subLoja ?? false,
              cmv: i.cmv ?? null,
            })),
          );
          if (erroInsert) throw erroInsert;
        }
      }
    },
    "Não foi possível atualizar o pedido",
  );

  const cancelarMut = useMutacao<{ id: string; motivo: string; observacao?: string }>(
    async ({ id, motivo, observacao }) => {
      const { error } = await supabase
        .from("orders")
        .update({
          status: "cancelado" as const,
          motivo_cancelamento: motivo,
          obs_cancelamento: observacao?.trim() || null,
        })
        .eq("id", id);
      if (error) throw error;
    },
    "Não foi possível cancelar o pedido",
  );

  const baixaMut = useMutacao<{
    id: string;
    forma: FormaPagamento;
    converterParcelas?: boolean;
  }>(async ({ id, forma, converterParcelas }) => {
    const { error } = await supabase
      .from("orders")
      .update({
        pago: true,
        pagamento: forma,
        forma_baixa: forma,
        pago_em: new Date().toISOString(),
        valor_fiado: 0,
      })
      .eq("id", id);
    if (error) throw error;

    if (!converterParcelas) return;
    // Venda quitada no mesmo dia: a parcela em Fiado passa a ser venda direta
    // na forma efetivamente recebida (Dinheiro/PIX/Cartão).
    if (!userId) return;
    const { data: parcelas, error: erroLeitura } = await supabase
      .from("order_payments")
      .select("id, forma, valor")
      .eq("order_id", id);
    if (erroLeitura) throw erroLeitura;

    const fiadas = (parcelas ?? []).filter((x) => x.forma === "Fiado");
    if (fiadas.length === 0) return;
    const total = fiadas.reduce((s, x) => s + Number(x.valor), 0);

    const { error: erroRemover } = await supabase
      .from("order_payments")
      .delete()
      .in(
        "id",
        fiadas.map((x) => x.id),
      );
    if (erroRemover) throw erroRemover;

    const { error: erroInserir } = await supabase
      .from("order_payments")
      .insert({ user_id: userId, order_id: id, forma, valor: total });
    if (erroInserir) throw erroInserir;
  }, "Não foi possível dar baixa no fiado");

  const excluirMut = useMutacao<{ id: string; numero: number }>(async ({ id, numero }) => {
    const { error } = await supabase.rpc("excluir_venda_definitiva", { _order_id: id, _numero: numero });
    if (error) throw error;
  }, "Não foi possível excluir a venda");

  const { produtos } = useEstoque();
  const pedidosLoja = useMemo(() => pedidosLojaPrincipal(pedidos, produtos), [pedidos, produtos]);

  const valor = useMemo<Ctx>(
    () => ({
      pedidos,
      pedidosLoja,
      carregando: isLoading,
      criar: (p) => criarMut.mutateAsync(p),
      alterarStatus: (id, status) => statusMut.mutate({ id, status }),
      atualizar: (id, dados) => atualizarMut.mutateAsync({ id, dados }),
      cancelar: (id, motivo, observacao) =>
        cancelarMut.mutateAsync({ id, motivo, observacao }).then(() => undefined),
      excluir: (id, numero) => excluirMut.mutateAsync({ id, numero }).then(() => undefined),
      darBaixa: (id, forma, converterParcelas) =>
        baixaMut.mutate({ id, forma, converterParcelas }),
    }),
    [pedidos, pedidosLoja, isLoading, criarMut.mutateAsync, statusMut.mutate, atualizarMut.mutateAsync, cancelarMut.mutateAsync, excluirMut.mutateAsync, baixaMut.mutate],
  );

  return (
    <PedidosContext.Provider
      value={valor}
    >
      {children}
    </PedidosContext.Provider>
  );
}

export function usePedidos() {
  const ctx = useContext(PedidosContext);
  if (!ctx) throw new Error("usePedidos precisa estar dentro de PedidosProvider");
  return ctx;
}
