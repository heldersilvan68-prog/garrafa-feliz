import type { ClienteFiscal } from "@/lib/clientes";

const texto = (dados: Record<string, unknown>, campo: string): string => {
  const valor = dados[campo];
  return typeof valor === "string" || typeof valor === "number" ? String(valor).trim() : "";
};

/** Only the requested public registration fields enter the client draft. */
export function dadosFiscaisDoCnpj(dados: Record<string, unknown>): ClienteFiscal {
  const logradouro = [texto(dados, "descricao_tipo_de_logradouro"), texto(dados, "logradouro")].filter(Boolean).join(" ");
  return {
    razaoSocial: texto(dados, "razao_social"),
    email: texto(dados, "email"),
    codigoMunicipio: texto(dados, "codigo_municipio_ibge"),
    logradouro,
    numero: texto(dados, "numero"),
    complemento: texto(dados, "complemento"),
    bairro: texto(dados, "bairro"),
    cep: texto(dados, "cep"),
    municipio: texto(dados, "municipio"),
    uf: texto(dados, "uf"),
  };
}

export async function consultarCnpj(cnpj: string, signal?: AbortSignal): Promise<ClienteFiscal> {
  const digitos = cnpj.replace(/\D/g, "");
  if (digitos.length !== 14) throw new Error("Informe um CNPJ com 14 dígitos.");
  const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digitos}`, { signal: signal ?? null });
  if (response.status === 404) throw new Error("CNPJ não encontrado. Confira o número informado.");
  if (response.status === 429) throw new Error("Muitas consultas. Aguarde um momento e tente novamente.");
  if (!response.ok) throw new Error("A consulta de CNPJ está indisponível. Tente novamente mais tarde.");
  const dados: unknown = await response.json();
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) throw new Error("Não foi possível ler os dados deste CNPJ.");
  const fiscal = dadosFiscaisDoCnpj(dados as Record<string, unknown>);
  if (!fiscal.razaoSocial) throw new Error("A consulta não retornou a razão social. Preencha os dados manualmente.");
  return fiscal;
}