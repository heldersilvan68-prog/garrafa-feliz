import type { Json } from "@/integrations/supabase/types";
import type React from "react";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { paraMovimentoVasilhame, paraProduto, type ProdutoRow, type VasilhameRow } from "@/lib/mapeadores";
import { type ItemComposicao, type Produto } from "@/lib/erp";
import { aPrazo, faltantesPagosPendentes, notaFaltando, notaFaltantesEntregues, calcularChegadaCarga, calcularPagamentoCarga, MOTIVO_BOIA, VALOR_AGUA_PADRAO, movimentosEstoqueVenda, prepararAjustePatrimonio, saldosNaFonte, IMPACTO_AVARIA, PREFIXO_AVARIA_CARGA, type ModoVenda, type MotivoAvaria, type MovimentoVasilhame, type TipoMovVasilhame } from "@/lib/vasilhames";

/** Dados completos da chegada de uma carga da fonte. */
export type ChegadaCarga = {
  produtoId: string;
  enviados: number;
  custoEnvase: number;
  forma: string;
  vencimento?: string;
  /** Uma linha por motivo: cada quebra é gravada separadamente no histórico. */
  avarias: { qtd: number; motivo: MotivoAvaria; valorPerda: number; funcionario?: string; bonificacao?: number; /** Boia: valor da água paga à fonte por unidade. */ aguaPaga?: number }[];
  /** Cheios que ficaram com o frete: não entram agora e seguem pendentes. */
  faltando?: number;
  faltandoPago?: boolean;
  /** Faltantes já pagos de cargas anteriores entregues nesta chegada. */
  faltantesEntregues?: number;
  /** Valor descontado do pagamento da carga por água bonificada. */
  valorBonificacao?: number;
  formaPerda: string;
  retornados: number;
  data: string;
  /** Pagamentos divididos (uma parte por forma). */
  pagamentosEnvase?: { forma: string; valor: number }[];
  pagamentosPerda?: { forma: string; valor: number }[];
  /** Compra opcional de vasilhames novos junto com a carga. */
  novos?: number;
  valorNovos?: number;
  pagamentosNovos?: { forma: string; valor: number }[];
  /** Onde os vasilhames novos entram no estoque (padrão: vazio). */
  novosComo?: "cheio" | "vazio";
};
import { textoReais } from "@/lib/quebras";
import { CATEGORIA_COMPRA_MERCADORIA, CATEGORIA_ENVASE } from "@/lib/despesas";

export type ItemBaixa = { produtoId: string; qtd: number; modo?: ModoVenda; retornavel?: boolean; composicao?: ItemComposicao[] };

/** Dados financeiros opcionais de uma entrada de mercadoria (compra). */
export type CompraEntrada = {
  custoUnitario: number;
  valorTotal: number;
  data: string;
  fornecedor?: string;
  forma: string;
  /** Vencimento do boleto/título quando a compra é a prazo. */
  vencimento?: string;
  /** Descrição/categoria alternativa (ex.: custo de envase). */
  descricao?: string;
  categoria?: string;
  /** Pagamento dividido: uma despesa é lançada por forma. */
  pagamentos?: { forma: string; valor: number }[];
};

type Ctx = {
  produtos: Produto[];
  movimentos: MovimentoVasilhame[];
  carregarMaisMovimentos: () => void;
  temMaisMovimentos: boolean;
  carregandoMaisMovimentos: boolean;
  emTransitoFonte: number;
  emTransitoPorProduto: Record<string, number>;
  /** Cheios já pagos que ainda estão com o frete, por produto. */
  faltantesPagosPorProduto: Record<string, number>;
  carregando: boolean;
  salvar: (p: Produto) => void;
  remover: (id: string) => void;
  entradaEstoque: (id: string, qtd: number, compra?: CompraEntrada) => void;
  moverVazios: (id: string, qtd: number) => void;
  comprarVasilhames: (id: string, qtd: number) => Promise<void>;
  ajustarPatrimonio: (id: string, qtd: number, anterior: number) => Promise<void>;
  retornoSemEnvase: (id: string, qtd: number) => Promise<void>;
  registrarChegadaCarga: (dados: ChegadaCarga) => Promise<void>;
  registrarAvaria: (dados: {
    produtoId: string;
    estado: "cheio" | "vazio";
    motivo: MotivoAvaria;
    qtd: number;
  }) => Promise<void>;
  devolucaoCliente: (produtoId: string, qtd: number, clienteId?: string) => Promise<void>;
  baixaVenda: (
    itens: ItemBaixa[],
    vaziosRecolhidos: number,
    vinculo?: { clienteId?: string; pedidoId?: string; numeroPedido?: number },
  ) => Promise<void>;
  atualizarVendaEstoque: (itens: ItemBaixa[], vazios: number, anteriores: ItemBaixa[], vinculo: { pedidoId: string; clienteId?: string; numeroPedido?: number }) => Promise<void>;
  estornarVenda: (
    itens: ItemBaixa[],
    vaziosRecolhidos: number,
    vinculo?: { clienteId?: string; pedidoId?: string; numeroPedido?: number },
  ) => Promise<void>;
};

const EstoqueContext = (((globalThis as Record<string, unknown>).__ctx_EstoqueContext ??= createContext<Ctx | null>(null)) as React.Context<Ctx | null>);

export function EstoqueProvider({ children }: { children: ReactNode }) {
  const { userId, user } = useAuth();
  const email = user?.email;
  const queryClient = useQueryClient();

  const { data: produtos = [], isLoading } = useQuery({
    queryKey: ["produtos", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .order("nome", { ascending: true });
      if (error) throw error;
      return (data as ProdutoRow[]).map(paraProduto);
    },
  });

  const movimentosQuery = useInfiniteQuery({
    queryKey: ["movimentos-vasilhames", userId],
    enabled: !!userId,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const inicio = pageParam * 50;
      const { data, error } = await supabase
        .from("returnable_movements")
        .select("*")
        .order("created_at", { ascending: false })
        .range(inicio, inicio + 49);
      if (error) throw error;
      return (data as VasilhameRow[]).map(paraMovimentoVasilhame);
    },
    getNextPageParam: (ultima, paginas) => (ultima.length === 50 ? paginas.length : undefined),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const movimentos = useMemo(
    () => movimentosQuery.data?.pages.flat() ?? [],
    [movimentosQuery.data],
  );
  const { data: fonte } = useQuery({
    queryKey: ["movimentos-vasilhames", "saldo-transito", userId],
    enabled: !!userId,
    queryFn: async () => {
      const movimentosFonte: Parameters<typeof saldosNaFonte>[0] = [];
      for (let inicio = 0; ; inicio += 1000) {
        const { data, error } = await supabase
          .from("returnable_movements")
          .select("product_id,tipo,qtd,motivo,delta_patrimonio")
          .in("tipo", ["envasado", "entrada", "retorno_sem_envase", "avaria_cheio"])
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(inicio, inicio + 999);
        if (error) throw error;
        movimentosFonte.push(...(data ?? []).map((m) => ({ ...m, produtoId: m.product_id, deltaPatrimonio: m.delta_patrimonio })));
        if ((data?.length ?? 0) < 1000) break;
      }
      return { saldos: saldosNaFonte(movimentosFonte), faltantes: faltantesPagosPendentes(movimentosFonte) };
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const emTransitoPorProduto = useMemo(() => fonte?.saldos ?? {}, [fonte]);
  const faltantesPagosPorProduto = useMemo(() => fonte?.faltantes ?? {}, [fonte]);
  const emTransitoFonte = Object.values(emTransitoPorProduto).reduce((total, saldo) => total + saldo, 0);

  const invalidar = () => {
    queryClient.invalidateQueries({ queryKey: ["produtos"] });
    queryClient.invalidateQueries({ queryKey: ["movimentos-vasilhames"] });
  };

  const useMutacao = <T,>(fn: (v: T) => Promise<void>, erro: string) =>
    useMutation({
      mutationFn: fn,
      onSuccess: invalidar,
      onError: (e: Error) => toast.error(`${erro}: ${e.message}`),
    });

  const logar = async (dados: {
    produtoId?: string;
    clienteId?: string;
    pedidoId?: string;
    tipo: TipoMovVasilhame;
    qtd: number;
    motivo?: string;
    deltaCheio?: number;
    deltaVazio?: number;
    deltaPatrimonio?: number;
    custoUnitario?: number;
    valorTotal?: number;
    fornecedor?: string;
    formaPagamento?: string;
    despesaId?: string;
  }) => {
    if (!userId) return;
    await supabase.from("returnable_movements").insert({
      user_id: userId,
      product_id: dados.produtoId ?? null,
      client_id: dados.clienteId ?? null,
      order_id: dados.pedidoId ?? null,
      tipo: dados.tipo,
      qtd: dados.qtd,
      motivo: dados.motivo ?? null,
      usuario: email ?? null,
      delta_cheio: dados.deltaCheio ?? 0,
      delta_vazio: dados.deltaVazio ?? 0,
      delta_patrimonio: dados.deltaPatrimonio ?? 0,
      custo_unitario: dados.custoUnitario ?? 0,
      valor_total: dados.valorTotal ?? 0,
      fornecedor: dados.fornecedor ?? null,
      forma_pagamento: dados.formaPagamento ?? null,
      expense_id: dados.despesaId ?? null,
    });
  };

  /**
   * Lança a compra de mercadoria no financeiro:
   * à vista → despesa paga no dia; a prazo → título em Contas a Pagar.
   * Devolve o id da despesa criada para o log da movimentação.
   */
  const lancarCompra = async (
    produto: Produto,
    qtd: number,
    compra: CompraEntrada,
  ): Promise<string | undefined> => {
    if (!userId || !(compra.valorTotal > 0)) return undefined;
    const prazo = aPrazo(compra.forma);

    const nomeCategoria = compra.categoria ?? CATEGORIA_COMPRA_MERCADORIA;
    // Garante a categoria automática do lançamento.
    const { data: cats } = await supabase
      .from("expense_categories")
      .select("id,nome")
      .eq("nome", nomeCategoria)
      .limit(1);
    let categoriaId = cats?.[0]?.id ?? null;
    if (!categoriaId) {
      const { data: nova } = await supabase
        .from("expense_categories")
        .insert({
          user_id: userId,
          nome: nomeCategoria,
          cor: "var(--color-primary)",
        })
        .select("id")
        .single();
      categoriaId = nova?.id ?? null;
    }

    const partes =
      compra.pagamentos && compra.pagamentos.length > 0
        ? compra.pagamentos.filter((x) => x.valor > 0)
        : [{ forma: compra.forma, valor: compra.valorTotal }];

    let primeiroId: string | undefined;
    for (const parte of partes) {
      const prazoParte = aPrazo(parte.forma);
      const forma = prazoParte
        ? "Boleto"
        : parte.forma === "Dinheiro"
          ? "Dinheiro do Caixa"
          : parte.forma;
      const { data: despesa, error } = await supabase
        .from("expenses")
        .insert({
          user_id: userId,
          descricao:
            (compra.descricao ?? `Compra de mercadoria · ${qtd} un. ${produto.nome}`) +
            (partes.length > 1 ? ` (${parte.forma})` : ""),
          categoria: nomeCategoria,
          category_id: categoriaId,
          valor: Math.round(parte.valor * 100) / 100,
          data: prazoParte ? compra.vencimento || compra.data : compra.data,
          forma,
          status: prazoParte ? "Pendente" : "Pago",
          observacoes: [
            compra.fornecedor ? `Fornecedor: ${compra.fornecedor}` : null,
            `Custo unitário: ${compra.custoUnitario}`,
            `Entrada em ${compra.data}`,
            partes.length > 1 ? `Pagamento dividido (${partes.length} formas)` : null,
          ]
            .filter(Boolean)
            .join(" · "),
        })
        .select("id")
        .single();
      if (error) throw error;
      primeiroId ??= despesa?.id;
    }
    void prazo;
    queryClient.invalidateQueries({ queryKey: ["despesas"] });
    return primeiroId;
  };

  const salvarMut = useMutacao<Produto>(async (p) => {
    if (!userId) throw new Error("Sessão expirada");
    const linha = {
      user_id: userId,
      nome: p.nome,
      categoria: p.categoria,
      marca: p.marca?.trim() || null,
      unidade: p.unidade?.trim() || null,
      imagem_url: p.imagemUrl?.trim() || null,
      preco_custo: p.precoCusto,
      preco_venda: p.precoVenda,
      estoque_minimo: p.estoqueMinimo,
      retornavel: p.retornavel,
      estoque_cheio: p.estoqueCheio,
      estoque_vazio: p.estoqueVazio,
      custo_casco: p.custoCasco,
      custo_envase: p.custoEnvase,
      unidades_por_fardo: Math.max(1, Math.floor(p.unidadesPorFardo || 1)),
      preco_custo_fardo: p.precoCustoFardo || 0,
      preco_fardo: p.precoFardo || 0,
      margem_desejada: p.margemDesejada || 0,
      preco_venda_casco: p.precoVendaCasco || 0,
      desconto_completa: p.descontoCompleta || 0,
      promo_qtd: Math.max(0, Math.floor(p.promoQtd || 0)),
      promo_preco: p.promoPreco || 0,
      ocultar_pdv: !!p.ocultarPdv,
      sub_loja: !!p.subLoja,
      modalidades: p.modalidades ?? [],
      fiscal: (p.fiscal ?? {}) as NonNullable<Json>,
      codigos_barras: [...new Set((p.codigosBarras ?? []).map((c) => c.trim()).filter(Boolean))],
    };

    const existe = produtos.some((x) => x.id === p.id);
    // Patrimônio de cascos NUNCA é recalculado por edição manual de cheios/vazios:
    // no cadastro inicial ele nasce do saldo informado e depois só muda por evento.
    const { error } = existe
      ? await supabase.from("products").update(linha).eq("id", p.id)
      : await supabase.from("products").insert({
          ...linha,
          patrimonio_cascos: p.retornavel
            ? Math.max(0, Math.floor((p.estoqueCheio || 0) + (p.estoqueVazio || 0)))
            : 0,
        });
    if (error) throw error;
  }, "Não foi possível salvar o produto");

  const removerMut = useMutacao<string>(async (id) => {
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) throw error;
  }, "Não foi possível remover o produto");

  const patch = async (id: string, dados: Partial<ProdutoRow>) => {
    const p = produtos.find((produto) => produto.id === id);
    if (!p) throw new Error("Produto não encontrado");
    const { error } = await supabase.rpc("aplicar_movimentos_estoque", {
      _movimentos: [{ produtoId: id,
        cheio: dados.estoque_cheio === undefined ? 0 : dados.estoque_cheio - p.estoqueCheio,
        vazio: dados.estoque_vazio === undefined ? 0 : dados.estoque_vazio - p.estoqueVazio,
        patrimonio: dados.patrimonio_cascos === undefined ? 0 : dados.patrimonio_cascos - (p.patrimonioCascos || 0),
      }],
    });
    if (error) throw error;
  };

  const patrimonioMut = useMutacao<{ id: string; qtd: number; anterior: number }>(async ({ id, qtd, anterior }) => {
    if (!userId) throw new Error("Sessão expirada");
    const produto = produtos.find((p) => p.id === id);
    if (!produto) throw new Error("Produto não encontrado.");
    const ajuste = prepararAjustePatrimonio(produto, qtd);
    const { data, error } = await supabase.from("products")
      .update(ajuste)
      .eq("id", id)
      .eq("user_id", userId)
      .eq("retornavel", true)
      .eq("patrimonio_cascos", anterior)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      invalidar();
      throw new Error("O patrimônio mudou. Feche e abra novamente para conferir a quantidade atual.");
    }
    await queryClient.invalidateQueries({ queryKey: ["produtos"] });
  }, "Não foi possível ajustar o patrimônio");

  // Chegada de mercadoria cheia/recarregada vinda da fonte (O patrimônio NÃO muda)
  const entradaMut = useMutacao<{ id: string; qtd: number; compra?: CompraEntrada }>(
    async ({ id, qtd, compra }) => {
      const p = produtos.find((x) => x.id === id);
      if (!p) return;
      // O estoque sobe sempre, à vista ou a prazo.
      await patch(id, { estoque_cheio: Math.max(0, p.estoqueCheio + qtd) });
      const despesaId = compra ? await lancarCompra(p, qtd, compra) : undefined;
      await logar({
        produtoId: id,
        tipo: "entrada",
        qtd,
        motivo: compra
          ? `Compra de mercadoria · ${p.nome}${compra.fornecedor ? ` · ${compra.fornecedor}` : ""}`
          : `Chegada de carga envasada · ${p.nome}`,
        deltaCheio: qtd,
        deltaVazio: 0,
        deltaPatrimonio: 0, // Patrimônio inalterado
        custoUnitario: compra?.custoUnitario,
        valorTotal: compra?.valorTotal,
        fornecedor: compra?.fornecedor,
        formaPagamento: compra?.forma,
        despesaId,
      });
    },
    "Não foi possível registrar a chegada da carga",
  );

  // Envio de vasilhames vazios para a envasadora (O patrimônio NÃO muda)
  const vaziosMut = useMutacao<{ id: string; qtd: number }>(async ({ id, qtd }) => {
    const p = produtos.find((x) => x.id === id);
    if (!p) return;
    const mov = Math.min(qtd, p.estoqueVazio);
    await patch(id, {
      estoque_vazio: p.estoqueVazio - mov,
    });
    await logar({
      produtoId: id,
      tipo: "envasado",
      qtd: mov,
      motivo: `Envio para envasadora (em trânsito) · ${p.nome}`,
      deltaCheio: 0,
      deltaVazio: -mov,
      deltaPatrimonio: 0, // Patrimônio inalterado
    });
  }, "Não foi possível registrar envio de vasilhames");

  // Compra/Aporte de NOVOS vasilhames (AUMENTA o patrimônio total)
  const comprarMut = useMutacao<{ id: string; qtd: number }>(async ({ id, qtd }) => {
    const p = produtos.find((x) => x.id === id);
    if (!p) return;
    await patch(id, {
      estoque_cheio: p.estoqueCheio + qtd,
      patrimonio_cascos: Math.max(0, (p.patrimonioCascos || 0) + qtd),
    });
    await logar({
      produtoId: id,
      tipo: "entrada",
      qtd,
      motivo: `Compra / Aporte de novos vasilhames cheios · ${p.nome}`,
      deltaCheio: qtd,
      deltaVazio: 0,
      deltaPatrimonio: qtd, // Patrimônio AUMENTA
    });
  }, "Não foi possível registrar a compra de vasilhames");

  // Retorno sem envase (O patrimônio NÃO muda)
  const retornoMut = useMutacao<{ id: string; qtd: number }>(async ({ id, qtd }) => {
    const p = produtos.find((x) => x.id === id);
    if (!p) return;
    await patch(id, { estoque_vazio: p.estoqueVazio + qtd });
    await logar({
      produtoId: id,
      tipo: "retorno_sem_envase",
      qtd,
      motivo: `Retorno da fonte sem envasar · ${p.nome}`,
      deltaVazio: qtd,
      deltaPatrimonio: 0, // Patrimônio inalterado
    });
  }, "Não foi possível registrar o retorno da fonte");

  // Avarias e perdas (REDUZ O PATRIMÔNIO)
  const avariaMut = useMutation({
    mutationFn: async ({
      produtoId,
      estado,
      motivo,
      qtd,
    }: {
      produtoId: string;
      estado: "cheio" | "vazio";
      motivo: MotivoAvaria;
      qtd: number;
    }) => {
      if (!userId) throw new Error("Sessão expirada");
      const p = produtos.find((x) => x.id === produtoId);
      if (!p) throw new Error("Produto não encontrado");
      const cheio = estado === "cheio";
      const perdidos = Math.min(qtd, cheio ? p.estoqueCheio : p.estoqueVazio);
      if (perdidos <= 0) throw new Error("Sem saldo suficiente para registrar a avaria");

      await patch(produtoId, {
        ...(cheio
          ? { estoque_cheio: p.estoqueCheio - perdidos }
          : { estoque_vazio: p.estoqueVazio - perdidos }),
        // Avaria/perda descarta o casco: reduz o patrimônio.
        patrimonio_cascos: Math.max(0, (p.patrimonioCascos || 0) - perdidos),
      });

      const unitario = cheio ? p.custoCasco + p.custoEnvase : p.custoCasco;
      const valor = unitario * perdidos;
      if (valor > 0) {
        await supabase.from("expenses").insert({
          user_id: userId,
          descricao: cheio
            ? `Avaria/Perda de carga · ${p.nome} (${perdidos} un.) — ${motivo}`
            : `Avaria/Perda de casco · ${p.nome} (${perdidos} un.) — ${motivo}`,
          categoria: "Avarias/Perdas",
          valor,
          forma: "Dinheiro",
          status: "Pago" as const,
          observacoes: motivo,
        });
      }

      await logar({
        produtoId,
        tipo: cheio ? "avaria_cheio" : "avaria_vazio",
        qtd: perdidos,
        motivo,
        deltaCheio: cheio ? -perdidos : 0,
        deltaVazio: cheio ? 0 : -perdidos,
        deltaPatrimonio: -perdidos, // Patrimônio REDUZ
      });
    },
    onSuccess: () => {
      invalidar();
      queryClient.invalidateQueries({ queryKey: ["despesas"] });
      toast.success("Avaria registrada e lançada no financeiro!");
    },
    onError: (e: Error) => toast.error(`Não foi possível registrar a avaria: ${e.message}`),
  });

  const devolucaoMut = useMutacao<{ produtoId: string; qtd: number; clienteId?: string }>(
    async ({ produtoId, qtd, clienteId }) => {
      const p = produtos.find((x) => x.id === produtoId);
      if (!p) throw new Error("Produto não encontrado");
      await patch(produtoId, { estoque_vazio: p.estoqueVazio + qtd });
      await logar({
        produtoId,
        clienteId,
        tipo: "devolucao_cliente",
        qtd,
        motivo: `Devolução de casco pelo cliente · ${p.nome}`,
        deltaVazio: qtd,
        deltaPatrimonio: 0,
      });
    },
    "Não foi possível registrar a devolução",
  );

  // Desired returnable effects are reconciled against the applied history under row locks.
  const aplicarVenda = async (
    itensOriginais: ItemBaixa[],
    vaziosRecolhidos: number,
    sinal: 1 | -1,
    vinculo?: { clienteId?: string; pedidoId?: string; numeroPedido?: number },
    anteriores?: ItemBaixa[],
  ) => {
    const desejados = movimentosEstoqueVenda(itensOriginais, vaziosRecolhidos, produtos);
    const antigos = new Map((anteriores ? movimentosEstoqueVenda(anteriores, 0, produtos) : [])
      .map((d) => [d.produtoId, d]));
    const retornavel = new Map(produtos.map((p) => [p.id, p.retornavel]));
    const movimentos = desejados.map((d) => {
      if (retornavel.get(d.produtoId) && vinculo?.pedidoId) {
        return sinal === 1 ? d : { produtoId: d.produtoId, cheio: 0, vazio: 0, patrimonio: 0 };
      }
      const antigo = antigos.get(d.produtoId);
      antigos.delete(d.produtoId);
      return { produtoId: d.produtoId, cheio: d.cheio * sinal - (antigo?.cheio ?? 0),
        vazio: d.vazio * sinal - (antigo?.vazio ?? 0), patrimonio: d.patrimonio * sinal - (antigo?.patrimonio ?? 0) };
    });
    for (const d of antigos.values()) {
      if (!retornavel.get(d.produtoId)) movimentos.push({ produtoId: d.produtoId, cheio: -d.cheio, vazio: -d.vazio, patrimonio: -d.patrimonio });
    }
    const { error } = await supabase.rpc("aplicar_movimentos_estoque", {
      _movimentos: movimentos,
      ...(vinculo?.pedidoId ? { _pedido_id: vinculo.pedidoId, _sincronizar: true } : {}),
    });
    if (error) throw error;
    invalidar();
  };

  const baixaMut = useMutacao<{
    itens: ItemBaixa[];
    vaziosRecolhidos: number;
    vinculo?: { clienteId?: string; pedidoId?: string; numeroPedido?: number };
  }>(
    async ({ itens, vaziosRecolhidos, vinculo }) =>
      aplicarVenda(itens, vaziosRecolhidos, 1, vinculo),
    "Não foi possível atualizar o estoque",
  );

  const estornoMut = useMutation({
    mutationFn: async ({
      itens,
      vaziosRecolhidos,
      vinculo,
    }: {
      itens: ItemBaixa[];
      vaziosRecolhidos: number;
      vinculo?: { clienteId?: string; pedidoId?: string; numeroPedido?: number };
    }) => aplicarVenda(itens, vaziosRecolhidos, -1, vinculo),
    onSuccess: invalidar,
    onError: (e: Error) => toast.error(`Não foi possível estornar o estoque: ${e.message}`),
  });

  // Chegada completa da carga: cheios entram, quebras saem do patrimônio,
  // vazios retornam ao depósito e as despesas são lançadas já com abatimentos.
  const chegadaMut = useMutation({
    mutationFn: async (c: ChegadaCarga) => {
      if (!userId) throw new Error("Sessão expirada");
      const p = produtos.find((x) => x.id === c.produtoId);
      if (!p) throw new Error("Produto não encontrado");
      const avarias = c.avarias
        .map((a) => ({ ...a, qtd: Math.max(0, Math.floor(a.qtd)) }))
        .filter((a) => a.qtd > 0);
      const quebrados = avarias.reduce((t, a) => t + a.qtd, 0);
      const bonificacao = avarias.reduce((t, a) => t + Math.max(0, Math.floor(a.bonificacao ?? 0)), 0);
      const retornados = Math.max(0, Math.floor(c.retornados));
      const novos = Math.max(0, Math.floor(c.novos ?? 0));
      const avulsa = c.enviados <= 0;
      const faltando = avulsa ? 0 : Math.max(0, Math.floor(c.faltando ?? 0));
      const faltandoPago = c.faltandoPago !== false;
      const entregues = avulsa ? 0 : Math.min(Math.floor(c.enviados), Math.max(0, Math.floor(c.faltantesEntregues ?? 0)));
      const { recebidos, quebraCarga, quebraCheio } = calcularChegadaCarga(c.enviados, avarias, retornados, faltando);
      if (recebidos < 0) throw new Error("Avarias + retornos + faltantes excedem a quantidade da carga");
      if (faltando > 0 && recebidos <= 0) throw new Error("Registre a carga quando pelo menos um cheio for recebido");
      const r2 = (n: number) => Math.round(n * 100) / 100;
      const pagamento = calcularPagamentoCarga({
        enviados: c.enviados,
        custoEnvase: c.custoEnvase,
        avarias,
        retornados,
        bonificacao,
        valorBonificacao: c.valorBonificacao ?? 0,
        faltando,
        faltandoPago,
        faltantesEntregues: entregues,
      });
      const valorFinal = pagamento.valorFinal;
      const descontoBonus = pagamento.abatBonificacao;
      const notaPagamento = `${descontoBonus > 0 ? ` · Desconto da bonificação: ${textoReais(descontoBonus)}` : ""}${pagamento.aguaBoia > 0 ? ` · Água das boias paga à fonte: ${textoReais(pagamento.aguaBoia)}` : ""}${notaFaltando(faltando, faltandoPago)}${notaFaltantesEntregues(entregues)}`;

      const novosCheios = c.novosComo === "cheio" ? novos : 0;
      const novosVazios = novos - novosCheios;
      if (quebraCheio > p.estoqueCheio + recebidos + novosCheios)
        throw new Error("Estoque cheio insuficiente para a quebra interna no depósito");

      await patch(p.id, {
        estoque_cheio: p.estoqueCheio + recebidos + novosCheios - quebraCheio,
        estoque_vazio: p.estoqueVazio + (avulsa ? 0 : retornados) + novosVazios,
        patrimonio_cascos: Math.max(0, (p.patrimonioCascos || 0) - quebrados + novos),
      });

      if (recebidos > 0) {
        const despesaId =
          valorFinal > 0
            ? await lancarCompra(p, recebidos, {
                custoUnitario: c.custoEnvase,
                valorTotal: valorFinal,
                data: c.data,
                forma: c.forma,
                vencimento: aPrazo(c.forma) ? c.vencimento : undefined,
                categoria: CATEGORIA_ENVASE,
                descricao: `Custo de envase · ${recebidos} un. ${p.nome}`,
                pagamentos: c.pagamentosEnvase,
              })
            : undefined;
        await logar({
          produtoId: p.id,
          tipo: "entrada",
          qtd: recebidos,
          motivo: `Chegada de carga · ${p.nome} (carga ${c.enviados}${quebrados ? ` · ${quebrados} quebra(s)` : ""}${retornados ? ` · ${retornados} retorno(s)` : ""})${bonificacao ? ` · Bonificação da fonte: ${bonificacao} água(s)/envase(s)` : ""}${notaPagamento}`,
          deltaCheio: recebidos,
          custoUnitario: c.custoEnvase,
          valorTotal: valorFinal,
          formaPagamento: c.pagamentosEnvase?.map((x) => x.forma).join(" + ") || c.forma,
          despesaId,
        });
      }

      if (novos > 0) {
        const valorNovos = r2(c.valorNovos ?? 0);
        const despesaId =
          valorNovos > 0
            ? await lancarCompra(p, novos, {
                custoUnitario: r2(valorNovos / novos),
                valorTotal: valorNovos,
                data: c.data,
                forma: c.pagamentosNovos?.[0]?.forma ?? "PIX",
                categoria: "Compra de Vasilhames",
                descricao: `Compra de vasilhames novos · ${novos} un. ${p.nome}`,
                pagamentos: c.pagamentosNovos,
              })
            : undefined;
        await logar({
          produtoId: p.id,
          tipo: "compra",
          qtd: novos,
          motivo: `Compra de vasilhames novos · ${p.nome} (entraram ${c.novosComo === "cheio" ? "cheios" : "vazios"})`,
          deltaCheio: novosCheios,
          deltaVazio: novosVazios,
          deltaPatrimonio: novos,
          custoUnitario: r2(valorNovos / novos),
          valorTotal: valorNovos,
          formaPagamento: c.pagamentosNovos?.map((x) => x.forma).join(" + "),
          despesaId,
        });
      }

      if (quebrados > 0) {
        const valorPerda = r2(avarias.reduce((t, a) => t + a.valorPerda, 0));
        const partes =
          c.pagamentosPerda && c.pagamentosPerda.length > 0
            ? c.pagamentosPerda.filter((x) => x.valor > 0)
            : [{ forma: c.formaPerda, valor: valorPerda }];
        const rotulo = (a: (typeof avarias)[number]) => `${a.motivo}${a.funcionario ? ` (${a.funcionario})` : ""}`;
        const lancarPerda = async (descricao: string, valor: number, formaParte: string, observacoes: string) => {
          const { data: d, error } = await supabase
            .from("expenses")
            .insert({
              user_id: userId,
              descricao,
              categoria: "Avarias/Perdas",
              valor: r2(valor),
              data: c.data,
              forma: formaParte === "Dinheiro" ? "Dinheiro do Caixa" : formaParte,
              status: "Pago" as const,
              observacoes,
            })
            .select("id")
            .single();
          if (error) throw error;
          return d?.id as string | undefined;
        };
        const local = avulsa ? "" : " na carga";
        const unica = partes.length === 1 ? partes[0] : undefined;
        // Pagamento dividido: uma despesa por forma, com todos os motivos na observação.
        let despesaGeral: string | undefined;
        if (!unica && valorPerda > 0) {
          const motivos = avarias.map((a) => `${a.qtd}× ${rotulo(a)}`).join(" · ");
          for (const parte of partes) {
            const idDespesa = await lancarPerda(`Avaria/Perda${local} · ${p.nome} (${quebrados} un.) — ${motivos} (${parte.forma})`, parte.valor, parte.forma, motivos);
            despesaGeral ??= idDespesa;
          }
        }
        for (const a of avarias) {
          const impacto = IMPACTO_AVARIA[a.motivo];
          // Forma única: uma despesa por motivo, para o fechamento do mês separar cada origem.
          const despesaId =
            unica && a.valorPerda > 0
              ? await lancarPerda(`Avaria/Perda${local} · ${p.nome} (${a.qtd} un.) — ${rotulo(a)}`, a.valorPerda, unica.forma, rotulo(a))
              : despesaGeral;
          const bonus = Math.max(0, Math.floor(a.bonificacao ?? 0));
          // O desconto total da carga é repartido entre as linhas pela quantidade bonificada.
          const descontoLinha = bonificacao > 0 ? r2((descontoBonus * bonus) / bonificacao) : 0;
          const aguaPaga = a.motivo === MOTIVO_BOIA && !avulsa ? r2(a.qtd * Math.min(c.custoEnvase, Math.max(0, a.aguaPaga ?? VALOR_AGUA_PADRAO))) : 0;
          await logar({
            produtoId: p.id,
            tipo: "avaria_cheio",
            qtd: a.qtd,
            motivo: `${impacto === "carga" && !avulsa ? `${PREFIXO_AVARIA_CARGA} ` : ""}${rotulo(a)} · Saldos impactados: Patrimônio${impacto === "cheio" ? " e Estoque Cheio" : " (Estoque Cheio preservado)"}${bonus ? ` · Bonificação da fonte: ${bonus} água(s)/envase(s)` : ""}${descontoLinha > 0 ? ` · Desconto da bonificação: ${textoReais(descontoLinha)}` : ""}${aguaPaga > 0 ? ` · Água paga à fonte: ${textoReais(aguaPaga)}` : ""}`,
            deltaCheio: impacto === "cheio" ? -a.qtd : 0,
            deltaVazio: 0,
            deltaPatrimonio: -a.qtd,
            valorTotal: r2(a.valorPerda),
            formaPagamento: partes.map((x) => x.forma).join(" + ") || c.formaPerda,
            despesaId,
          });
        }
      }

      if (retornados > 0 && !avulsa) {
        await logar({
          produtoId: p.id,
          tipo: "retorno_sem_envase",
          qtd: retornados,
          motivo: `Retorno da fonte sem envasar · ${p.nome}`,
          deltaVazio: retornados,
        });
      }
    },
    onSuccess: () => {
      invalidar();
      queryClient.invalidateQueries({ queryKey: ["despesas"] });
      queryClient.invalidateQueries({ queryKey: ["caixa"] });
    },
    onError: (e: Error) => toast.error(`Não foi possível registrar a chegada: ${e.message}`),
  });

  const valor = useMemo<Ctx>(
    () => ({
      produtos,
      movimentos,
      carregarMaisMovimentos: () => void movimentosQuery.fetchNextPage(),
      temMaisMovimentos: movimentosQuery.hasNextPage,
      carregandoMaisMovimentos: movimentosQuery.isFetchingNextPage,
      emTransitoFonte: Math.max(0, emTransitoFonte),
      emTransitoPorProduto,
      faltantesPagosPorProduto,
      carregando: isLoading,
      salvar: (p) => salvarMut.mutate(p),
      remover: (id) => removerMut.mutate(id),
      entradaEstoque: (id, qtd, compra) => entradaMut.mutate({ id, qtd, compra }),
      moverVazios: (id, qtd) => vaziosMut.mutate({ id, qtd }),
      comprarVasilhames: (id, qtd) => comprarMut.mutateAsync({ id, qtd }).then(() => undefined),
      ajustarPatrimonio: (id, qtd, anterior) => patrimonioMut.mutateAsync({ id, qtd, anterior }).then(() => undefined),
      retornoSemEnvase: (id, qtd) => retornoMut.mutateAsync({ id, qtd }).then(() => undefined),
      registrarChegadaCarga: (dados) => chegadaMut.mutateAsync(dados).then(() => undefined),
      registrarAvaria: (dados) => avariaMut.mutateAsync(dados).then(() => undefined),
      devolucaoCliente: (produtoId, qtd, clienteId) =>
        devolucaoMut.mutateAsync({ produtoId, qtd, clienteId }).then(() => undefined),
      atualizarVendaEstoque: (itens, vazios, anteriores, vinculo) => aplicarVenda(itens, vazios, 1, vinculo, anteriores),
      estornarVenda: (itens, vaziosRecolhidos, vinculo) =>
        estornoMut.mutateAsync({ itens, vaziosRecolhidos, vinculo }).then(() => undefined),
       baixaVenda: (itens, vaziosRecolhidos, vinculo) =>
         baixaMut.mutateAsync({ itens, vaziosRecolhidos, vinculo }).then(() => undefined),
    }),
    [produtos, movimentos, movimentosQuery.fetchNextPage, movimentosQuery.hasNextPage, movimentosQuery.isFetchingNextPage, emTransitoFonte, emTransitoPorProduto, faltantesPagosPorProduto, isLoading, salvarMut.mutate, removerMut.mutate, entradaMut.mutate, vaziosMut.mutate, comprarMut.mutateAsync, patrimonioMut.mutateAsync, retornoMut.mutateAsync, avariaMut.mutateAsync, devolucaoMut.mutateAsync, estornoMut.mutateAsync, baixaMut.mutate, chegadaMut.mutateAsync],
  );

  return (
    <EstoqueContext.Provider
      value={valor}
    >
      {children}
    </EstoqueContext.Provider>
  );
}

export function useEstoque() {
  const ctx = useContext(EstoqueContext);
  if (!ctx) throw new Error("useEstoque precisa estar dentro de EstoqueProvider");
  return ctx;
}