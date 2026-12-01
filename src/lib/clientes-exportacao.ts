import { bairroDe, ordenarPorCodigo, type Cliente } from "./clientes";

export type SituacaoCliente = "ativo" | "inativo";

/** Pedido só interfere na situação quando não foi cancelado. */
export type PedidoParaSituacao = { clienteId: string; status: string; criadoEm: string };

export const DIAS_PARA_CLIENTE_ATIVO = 30;

export const COLUNAS_CLIENTES_CSV = [
  "Código", "Nome do cliente", "Situação", "Telefone", "Endereço", "Bairro", "Data de cadastro",
  "CPF/CNPJ", "CNPJ fiscal", "Razão social", "E-mail",
];

// Impede que textos do cadastro sejam executados como fórmulas na planilha.
const textoSeguro = (valor: string) => /^[\s]*[=+@-]/.test(valor) ? `'${valor}` : valor;

export const rotuloSituacao = (s: SituacaoCliente) => (s === "ativo" ? "Ativo" : "Inativo");

/**
 * Ativo = pelo menos 1 pedido válido (não cancelado) ou compra registrada no
 * histórico nos últimos 30 dias corridos. Todo o resto é inativo.
 */
export function classificarClientes(
  clientes: Cliente[],
  pedidos: PedidoParaSituacao[],
  agora: number = Date.now(),
): { ativos: Cliente[]; inativos: Cliente[] } {
  const limite = agora - DIAS_PARA_CLIENTE_ATIVO * 86_400_000;
  const comPedido = new Set(
    pedidos
      .filter((p) => p.status !== "cancelado" && new Date(p.criadoEm).getTime() >= limite)
      .map((p) => p.clienteId),
  );
  const ehAtivo = (c: Cliente) =>
    comPedido.has(c.id) ||
    c.historico.some((h) => new Date(`${h.data}T00:00:00`).getTime() >= limite);
  return {
    ativos: clientes.filter(ehAtivo),
    inativos: clientes.filter((c) => !ehAtivo(c)),
  };
}

export function linhasClientesCsv(
  clientes: Cliente[],
  situacaoDe?: (cliente: Cliente) => SituacaoCliente,
): string[][] {
  return ordenarPorCodigo(clientes).map((cliente) => [
    cliente.codigo ?? "",
    cliente.nome,
    situacaoDe ? rotuloSituacao(situacaoDe(cliente)) : "",
    cliente.telefone,
    cliente.endereco,
    bairroDe(cliente),
    cliente.cadastradoEm ?? cliente.criadoEm ?? "",
    cliente.documento ?? "",
    cliente.fiscal?.cnpj ?? "",
    cliente.fiscal?.razaoSocial ?? "",
    cliente.fiscal?.email ?? "",
  ].map(textoSeguro));
}
