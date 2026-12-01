import type { DadosFiscaisProduto } from "@/lib/erp";
import { isoLocal, isoParaDataLocal } from "@/lib/periodo";
import type { Categoria, ItemComposicao, ModalidadeProduto, Produto } from "@/lib/erp";
import type { Cliente, Compra } from "@/lib/clientes";
import type { FormaPagamento, ItemPedido, Pedido, StatusPedido } from "@/lib/pedidos";
import type { Caixa, MovimentoCaixa, TipoMovimento } from "@/lib/caixa";
import type { CategoriaDespesa, Despesa, FormaDespesa, StatusDespesa } from "@/lib/despesas";
import type { ModoVenda, MovimentoVasilhame, TipoMovVasilhame } from "@/lib/vasilhames";
import type { Database } from "@/integrations/supabase/types";

type Tabelas = Database["public"]["Tables"];

export type ProdutoRow = Tabelas["products"]["Row"];
export type ClienteRow = Tabelas["clients"]["Row"];
export type CompraRow = Tabelas["client_purchases"]["Row"];
export type PedidoRow = Tabelas["orders"]["Row"];
export type ItemPedidoRow = Tabelas["order_items"]["Row"];
export type PagamentoPedidoRow = Tabelas["order_payments"]["Row"];
export type CaixaRow = Tabelas["cash_registers"]["Row"];
export type MovimentoRow = Tabelas["cash_movements"]["Row"];
export type DespesaRow = Tabelas["expenses"]["Row"];
export type VasilhameRow = Tabelas["returnable_movements"]["Row"];

const num = (v: number | string | null | undefined) => Number(v ?? 0);

export const paraProduto = (r: ProdutoRow): Produto => ({
  id: r.id,
  nome: r.nome,
  categoria: r.categoria as Categoria,
  marca: r.marca ?? undefined,
  unidade: r.unidade ?? undefined,
  imagemUrl: r.imagem_url ?? undefined,
  precoCusto: num(r.preco_custo),
  precoVenda: num(r.preco_venda),
  estoqueMinimo: r.estoque_minimo,
  retornavel: r.retornavel,
  estoqueCheio: r.estoque_cheio,
  estoqueVazio: r.estoque_vazio,
  custoCasco: num(r.custo_casco),
  custoEnvase: num(r.custo_envase),
  unidadesPorFardo: Math.max(1, r.unidades_por_fardo ?? 1),
  precoCustoFardo: num(r.preco_custo_fardo),
  precoFardo: num(r.preco_fardo),
  margemDesejada: num(r.margem_desejada),
  precoVendaCasco: num(r.preco_venda_casco),
  descontoCompleta: num(r.desconto_completa),
  promoQtd: r.promo_qtd ?? 0,
  promoPreco: num(r.promo_preco),
  patrimonioCascos: r.patrimonio_cascos ?? 0,
  ocultarPdv: !!r.ocultar_pdv,
  subLoja: !!r.sub_loja,
  modalidades: paraModalidades(r.modalidades),
  codigosBarras: Array.isArray(r.codigos_barras) ? r.codigos_barras : [],
  fiscal: r.fiscal && typeof r.fiscal === "object" && !Array.isArray(r.fiscal) ? (r.fiscal as DadosFiscaisProduto) : {},
});

/** Converte o jsonb de modalidades em estrutura tipada e saneada. */
const paraModalidades = (v: unknown): ModalidadeProduto[] => {
  if (!Array.isArray(v)) return [];
  return v
    .map((m): ModalidadeProduto | null => {
      if (!m || typeof m !== "object") return null;
      const o = m as Record<string, unknown>;
      const composicao: ItemComposicao[] = Array.isArray(o.composicao)
        ? o.composicao
            .map((c) => {
              if (!c || typeof c !== "object") return null;
              const co = c as Record<string, unknown>;
              const produtoId = String(co.produtoId ?? "");
              const qtd = Number(co.qtd ?? 0);
              return produtoId && qtd > 0 ? { produtoId, qtd } : null;
            })
            .filter((c): c is ItemComposicao => !!c)
        : [];
      const nome = String(o.nome ?? "").trim();
      if (!nome || composicao.length === 0) return null;
      return {
        id: String(o.id ?? crypto.randomUUID()),
        nome,
        preco: Number(o.preco ?? 0),
        composicao,
      };
    })
    .filter((m): m is ModalidadeProduto => !!m);
};

/** Converte o jsonb de composição gravado no item do pedido. */
const paraComposicao = (v: unknown): ItemComposicao[] | undefined => {
  if (!Array.isArray(v)) return undefined;
  const lista = v
    .map((c) => {
      if (!c || typeof c !== "object") return null;
      const co = c as Record<string, unknown>;
      const produtoId = String(co.produtoId ?? "");
      const qtd = Number(co.qtd ?? 0);
      return produtoId && qtd > 0 ? { produtoId, qtd } : null;
    })
    .filter((c): c is ItemComposicao => !!c);
  return lista.length > 0 ? lista : undefined;
};


export const paraCompra = (r: CompraRow): Compra => ({
  id: r.id,
  data: r.data,
  descricao: r.descricao,
  valor: num(r.valor),
  pedidoId: r.order_id ?? undefined,
});

/** Média de dias entre compras reais do cliente (mínimo 1 dia). */
const consumoMedio = (datas: string[], padrao: number) => {
  const unicas = [...new Set(datas)].sort();
  if (unicas.length < 2) return Math.max(1, padrao || 7);
  const intervalos: number[] = [];
  for (let i = 1; i < unicas.length; i++) {
    const dias = Math.round(
      (isoParaDataLocal(unicas[i]).getTime() -
        isoParaDataLocal(unicas[i - 1]).getTime()) /
        86_400_000,
    );
    if (dias > 0) intervalos.push(dias);
  }
  if (intervalos.length === 0) return Math.max(1, padrao || 7);
  return Math.max(1, Math.round(intervalos.reduce((s, d) => s + d, 0) / intervalos.length));
};

export const paraCliente = (r: ClienteRow, compras: CompraRow[]): Cliente => {
  const historico = compras
    .sort((a, b) => (a.data < b.data ? 1 : -1))
    .map(paraCompra);
  const datas = historico.map((h) => h.data);
  return {
    id: r.id,
    codigo: r.code ?? undefined,
    nome: r.nome,
    telefone: r.telefone,
    endereco: r.endereco,
    bairro: r.bairro ?? undefined,
    documento: r.documento ?? undefined,
    fiscal: (r.fiscal ?? {}) as Cliente["fiscal"],
    cadastradoEm: r.cadastrado_em ?? undefined,
    // Data real do cadastro no fuso operacional (America/Bahia).
    criadoEm: r.created_at ? isoLocal(r.created_at) : (r.cadastrado_em ?? undefined),
    divida: num(r.divida),
    vasilhamesRua: r.vasilhames_rua ?? 0,
    valesSaldo: r.vales_saldo ?? 0,
    saldoCredito: num((r as { saldo_credito?: number | string | null }).saldo_credito),
    // Consumo médio e última compra são 100% calculados pelo sistema.
    consumoMedioDias: consumoMedio(datas, r.consumo_medio_dias),
    ultimaCompra:
      datas[0] ??
      r.ultima_compra ??
      r.cadastrado_em ??
      isoLocal(new Date()),
    historico,
    parceiro: !!(r as { parceiro?: boolean }).parceiro,
  };
};


export const paraItemPedido = (r: ItemPedidoRow): ItemPedido => ({
  produtoId: r.product_id ?? "",
  nome: r.nome,
  qtd: r.qtd,
  precoUnit: num(r.preco_unit),
  embalagem: r.embalagem === "fardo" ? "fardo" : r.embalagem === "un" ? "un" : undefined,
  quantidadeEmbalagens: r.quantidade_embalagens ?? undefined,
  precoEmbalagem: r.preco_embalagem === null ? undefined : num(r.preco_embalagem),
  rotuloEmbalagem: r.rotulo_embalagem ?? undefined,
  retornavel: r.retornavel,
  modo: (r.modo as ModoVenda | null) ?? "refil",
  composicao: paraComposicao(r.composicao),
  subLoja: r.sub_loja,
  cmv: r.cmv === null ? undefined : num(r.cmv),
});

export const paraPedido = (
  r: PedidoRow,
  itens: ItemPedidoRow[],
  pagamentos: PagamentoPedidoRow[] = [],
): Pedido => ({
  id: r.id,
  numero: r.numero,
  clienteId: r.client_id ?? "",
  clienteNome: r.cliente_nome,
  telefone: r.telefone,
  enderecoEntrega: r.endereco_entrega?.trim() || r.endereco,
  endereco: r.endereco,
  bairro: r.bairro,
  itens: itens.filter((i) => i.order_id === r.id).map(paraItemPedido),
  pagamentos: pagamentos
    .filter((p) => p.order_id === r.id)
    .map((p) => ({ forma: p.forma as FormaPagamento, valor: num(p.valor) })),
  total: num(r.total),
  pagamento: r.pagamento as FormaPagamento,
  pago: r.pago,
  valorFiado: num(r.valor_fiado),
  trocoPara: r.troco_para === null ? undefined : num(r.troco_para),
  desconto: num(r.desconto),
  creditoUsado: num((r as { credito_usado?: number | null }).credito_usado ?? 0),
  valesCredito: r.vales_credito ?? 0,
  valesResgatados: r.vales_resgatados ?? 0,
  vaziosRecolhidos: r.vazios_recolhidos,
  entregador: r.entregador,
  status: r.status as StatusPedido,
  criadoEm: r.created_at,
  observacao: r.observacao ?? undefined,
  motivoCancelamento: r.motivo_cancelamento ?? undefined,
  formaBaixa: (r.forma_baixa as FormaPagamento | null) ?? undefined,
  pagoEm: r.pago_em ?? undefined,
  obsCancelamento: r.obs_cancelamento ?? undefined,
  acertoParceriaId: r.partner_settlement_id ?? undefined,
  comissaoParceria: num(r.comissao_parceria),
});

/** Monta listas sem repetir filtros completos para cada registro pai. */
export function mapearClientes(linhas: ClienteRow[], compras: CompraRow[]) {
  const porCliente = new Map<string, CompraRow[]>();
  for (const compra of compras) {
    const lista = porCliente.get(compra.client_id) ?? [];
    lista.push(compra);
    porCliente.set(compra.client_id, lista);
  }
  return linhas.map((linha) => paraCliente(linha, porCliente.get(linha.id) ?? []));
}

export function mapearPedidos(
  linhas: PedidoRow[],
  itens: ItemPedidoRow[],
  pagamentos: PagamentoPedidoRow[],
) {
  const itensPorPedido = new Map<string, ItemPedidoRow[]>();
  const pagamentosPorPedido = new Map<string, PagamentoPedidoRow[]>();
  for (const item of itens) {
    const lista = itensPorPedido.get(item.order_id) ?? [];
    lista.push(item);
    itensPorPedido.set(item.order_id, lista);
  }
  for (const pagamento of pagamentos) {
    const lista = pagamentosPorPedido.get(pagamento.order_id) ?? [];
    lista.push(pagamento);
    pagamentosPorPedido.set(pagamento.order_id, lista);
  }
  return linhas.map((linha) =>
    paraPedido(
      linha,
      itensPorPedido.get(linha.id) ?? [],
      pagamentosPorPedido.get(linha.id) ?? [],
    ),
  );
}

export const paraMovimentoVasilhame = (r: VasilhameRow): MovimentoVasilhame => ({
  id: r.id,
  produtoId: r.product_id ?? undefined,
  clienteId: r.client_id ?? undefined,
  pedidoId: r.order_id ?? undefined,
  tipo: r.tipo as TipoMovVasilhame,
  qtd: r.qtd,
  motivo: r.motivo ?? undefined,
  usuario: r.usuario ?? undefined,
  deltaCheio: r.delta_cheio ?? 0,
  deltaVazio: r.delta_vazio ?? 0,
  deltaPatrimonio: r.delta_patrimonio ?? 0,
  custoUnitario: num(r.custo_unitario),
  valorTotal: num(r.valor_total),
  fornecedor: r.fornecedor ?? undefined,
  formaPagamento: r.forma_pagamento ?? undefined,
  despesaId: r.expense_id ?? undefined,
  em: r.created_at,
});

export const paraMovimento = (r: MovimentoRow): MovimentoCaixa => ({
  id: r.id,
  tipo: r.tipo as TipoMovimento,
  valor: num(r.valor),
  motivo: r.motivo,
  em: r.created_at,
});

export const paraCaixa = (r: CaixaRow, movimentos: MovimentoRow[]): Caixa => ({
  id: r.id,
  dia: r.dia,
  trocoInicial: num(r.troco_inicial),
  abertoEm: r.aberto_em,
  fechadoEm: r.fechado_em ?? undefined,
  contado: r.contado === null ? undefined : num(r.contado),
  diferenca: r.diferenca === null ? undefined : num(r.diferenca),
  contadoPix: r.contado_pix === null ? undefined : num(r.contado_pix),
  contadoCartao: r.contado_cartao === null ? undefined : num(r.contado_cartao),
  diferencaPix: r.diferenca_pix === null ? undefined : num(r.diferenca_pix),
  diferencaCartao: r.diferenca_cartao === null ? undefined : num(r.diferenca_cartao),
  movimentos: movimentos
    .filter((m) => m.cash_register_id === r.id)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .map(paraMovimento),
});

export const paraDespesa = (r: DespesaRow): Despesa => ({
  id: r.id,
  descricao: r.descricao,
  categoria: r.categoria as CategoriaDespesa,
  valor: num(r.valor),
  data: r.data,
  forma: r.forma as FormaDespesa,
  status: r.status as StatusDespesa,
  observacoes: r.observacoes ?? undefined,
  criadoEm: r.created_at,
  recorrenciaId: r.recorrencia_id ?? undefined,
  recorrenciaDia: r.recorrencia_dia ?? undefined,
  recorrenciaMeses: r.recorrencia_meses ?? undefined,
  recorrenciaParcela: r.recorrencia_parcela ?? undefined,
});
