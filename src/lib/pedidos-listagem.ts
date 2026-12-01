import { parcelasDe, type Pedido, type StatusPedido } from "@/lib/pedidos";

export type FiltroFormaVenda = "especie" | "pix" | "cartao" | "fiado";
export const FORMAS_GRUPO: Record<FiltroFormaVenda, string[]> = {
  especie: ["Dinheiro"], pix: ["PIX"], cartao: ["Débito", "Crédito"], fiado: ["Fiado"],
};

export const normalizarBuscaVenda = (valor: string) => valor.normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();

/** Normaliza cada venda uma vez, não a cada tecla digitada. */
export function indexarBuscaVendas(pedidos: Pedido[], codigos: Map<string, string>) {
  return new Map(pedidos.map((pedido) => [pedido.id, [
    String(pedido.numero), pedido.clienteNome, pedido.entregador,
    pedido.enderecoEntrega, pedido.endereco, codigos.get(pedido.clienteId) ?? "",
  ].map(normalizarBuscaVenda).join("\0")]));
}

export function pesquisarVendas(pedidos: Pedido[], indice: Map<string, string>, termo: string) {
  const busca = normalizarBuscaVenda(termo).replace(/^#/, "");
  return busca ? pedidos.filter((pedido) => indice.get(pedido.id)?.includes(busca)) : pedidos;
}

/** Agrupa contadores e formas em uma única passagem, preservando pagamentos mistos. */
export function agruparVendas(pedidos: Pedido[]) {
  const status: Record<StatusPedido, Pedido[]> = { pendente: [], "em-rota": [], concluido: [], cancelado: [] };
  const formas: Record<FiltroFormaVenda, Pedido[]> = { especie: [], pix: [], cartao: [], fiado: [] };
  for (const pedido of pedidos) {
    status[pedido.status].push(pedido);
    if (pedido.status === "cancelado") continue;
    const pagamentos = new Set(parcelasDe(pedido).map((parcela) => parcela.forma));
    for (const forma of Object.keys(FORMAS_GRUPO) as FiltroFormaVenda[]) {
      if (FORMAS_GRUPO[forma].some((valor) => pagamentos.has(valor as Pedido["pagamento"]))) {
        formas[forma].push(pedido);
      }
    }
  }
  return { status, formas };
}