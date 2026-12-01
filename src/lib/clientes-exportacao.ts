import { bairroDe, ordenarPorCodigo, type Cliente } from "./clientes";

export const COLUNAS_CLIENTES_CSV = [
  "Código", "Nome do cliente", "Telefone", "Endereço", "Bairro", "Data de cadastro",
  "CPF/CNPJ", "CNPJ fiscal", "Razão social", "E-mail",
];

// Impede que textos do cadastro sejam executados como fórmulas na planilha.
const textoSeguro = (valor: string) => /^[\s]*[=+@-]/.test(valor) ? `'${valor}` : valor;

export function linhasClientesCsv(clientes: Cliente[]): string[][] {
  return ordenarPorCodigo(clientes).map((cliente) => [
    cliente.codigo ?? "",
    cliente.nome,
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