import type { Produto } from "@/lib/erp";
import { indicadorIeCliente, pendenciaIeCliente, type ClienteFiscal, type Cliente } from "@/lib/clientes";
import { quantidadeComercialItem, type Pedido } from "@/lib/pedidos";

export type ItemNota = { produtoId: string; qtd: number; preco: number };

export type LinhaNota = ItemNota & {
  nome: string; ncm: string; cfop: string; cstCsosn: string; unidade: string; total: number;
};

const arred = (v: number) => Math.round(v * 100) / 100;

/** Monta as linhas da nota com os dados fiscais do produto e calcula subtotal e total. */
export function calcularNota(itens: ItemNota[], produtos: Produto[], desconto = 0) {
  const linhas: LinhaNota[] = itens.flatMap((i) => {
    const p = produtos.find((x) => x.id === i.produtoId);
    if (!p || i.qtd <= 0) return [];
    const f = p.fiscal ?? {};
    return [{
      ...i, nome: p.nome, ncm: f.ncm ?? "", cfop: f.cfop ?? "", cstCsosn: f.cstCsosn ?? "",
      unidade: f.unidadeComercial || p.unidade || "UN", total: arred(i.qtd * i.preco),
    }];
  });
  const subtotal = arred(linhas.reduce((s, l) => s + l.total, 0));
  const desc = Math.min(Math.max(0, desconto), subtotal);
  return { linhas, subtotal, desconto: arred(desc), total: arred(subtotal - desc) };
}

export type ModeloNota = "65" | "55";

export type Emitente = {
  razaoSocial: string; nomeFantasia: string; cnpj: string; inscricaoEstadual: string;
  regimeTributario: string; logradouro: string; numero: string; bairro: string;
  municipio: string; codigoMunicipio: string; uf: string; cep: string; telefone: string;
  ambiente: "homologacao" | "producao";
  serieNfce: number; proximoNfce: number; serieNfe: number; proximoNfe: number;
};

export const EMITENTE_VAZIO: Emitente = {
  razaoSocial: "", nomeFantasia: "", cnpj: "", inscricaoEstadual: "", regimeTributario: "simples",
  logradouro: "", numero: "", bairro: "", municipio: "", codigoMunicipio: "", uf: "", cep: "",
  telefone: "", ambiente: "homologacao", serieNfce: 1, proximoNfce: 1, serieNfe: 1, proximoNfe: 1,
};

const COD_UF: Record<string, number> = { RO: 11, AC: 12, AM: 13, RR: 14, PA: 15, AP: 16, TO: 17, MA: 21, PI: 22, CE: 23, RN: 24, PB: 25, PE: 26, AL: 27, SE: 28, BA: 29, MG: 31, ES: 32, RJ: 33, SP: 35, PR: 41, SC: 42, RS: 43, MS: 50, MT: 51, GO: 52, DF: 53 };
const xesc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c] ?? c);
const dig = (s: string) => s.replace(/\D/g, "");
const n2 = (v: number) => v.toFixed(2);

/** Lista o que falta para gerar a nota (dados da empresa e códigos fiscais dos itens). */
export function pendenciasNota(e: Emitente, linhas: LinhaNota[], modelo: ModeloNota, docDest: string, fiscalDest?: ClienteFiscal) {
  const p: string[] = [];
  if (dig(e.cnpj).length !== 14) p.push("CNPJ da empresa");
  if (!e.inscricaoEstadual) p.push("Inscrição Estadual");
  if (!e.razaoSocial) p.push("Razão social");
  if (e.uf.length !== 2) p.push("UF da empresa");
  if (!dig(e.codigoMunicipio)) p.push("Código IBGE do município");
  if (!linhas.length) p.push("Itens da nota");
  for (const l of linhas) {
    if (dig(l.ncm).length !== 8) p.push(`NCM de ${l.nome}`);
    if (dig(l.cfop).length !== 4) p.push(`CFOP de ${l.nome}`);
    if (!l.cstCsosn) p.push(`CST/CSOSN de ${l.nome}`);
  }
  if (modelo === "55" && ![11, 14].includes(dig(docDest).length)) p.push("CPF/CNPJ do destinatário (obrigatório na NF-e)");
  const pendenciaIe = pendenciaIeCliente(fiscalDest);
  if (pendenciaIe) p.push("Inscrição Estadual do destinatário (Contribuinte ICMS)");
  return p;
}

/** Gera o XML (layout 4.00, sem assinatura) para NFC-e (65) ou NF-e (55). */
export function gerarXmlNota(o: {
  modelo: ModeloNota; emitente: Emitente; linhas: LinhaNota[]; subtotal: number; desconto: number; total: number;
  destinatario?: { nome: string; documento: string; fiscal?: import("./clientes").ClienteFiscal }; data?: Date;
}) {
  const { modelo, emitente: e, linhas } = o;
  const data = (o.data ?? new Date()).toISOString().replace(/\.\d{3}Z$/, "-00:00");
  const serie = modelo === "65" ? e.serieNfce : e.serieNfe;
  const numero = modelo === "65" ? e.proximoNfce : e.proximoNfe;
  const tpAmb = e.ambiente === "producao" ? 1 : 2;
  const crt = e.regimeTributario === "normal" ? 3 : 1;
  const doc = dig(o.destinatario?.documento ?? "");
  const indicadorIe = indicadorIeCliente(o.destinatario?.fiscal);
  const pendenciaIe = pendenciaIeCliente(o.destinatario?.fiscal);
  if (doc && pendenciaIe) throw new Error(pendenciaIe);
  const dest = doc
    ? `<dest>${doc.length === 14 ? `<CNPJ>${doc}</CNPJ>` : `<CPF>${doc}</CPF>`}<xNome>${xesc(tpAmb === 2 ? "NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL" : o.destinatario?.nome || "CONSUMIDOR")}</xNome>${enderDest(o.destinatario?.fiscal)}<indIEDest>${indicadorIe}</indIEDest>${indicadorIe === "1" ? `<IE>${dig(o.destinatario?.fiscal?.inscricaoEstadual ?? "")}</IE>` : ""}${o.destinatario?.fiscal?.email ? `<email>${xesc(o.destinatario.fiscal.email)}</email>` : ""}</dest>`
    : "";
  const rateio = o.subtotal > 0 ? o.desconto / o.subtotal : 0;
  const dets = linhas.map((l, i) => {
    const desc = Math.round(l.total * rateio * 100) / 100;
    const icms = crt === 1
      ? `<ICMSSN102><orig>0</orig><CSOSN>${xesc(l.cstCsosn)}</CSOSN></ICMSSN102>`
      : `<ICMS00><orig>0</orig><CST>${xesc(l.cstCsosn)}</CST><modBC>3</modBC><vBC>0.00</vBC><pICMS>0.00</pICMS><vICMS>0.00</vICMS></ICMS00>`;
    return `<det nItem="${i + 1}"><prod><cProd>${xesc(l.produtoId.slice(0, 60))}</cProd><cEAN>SEM GTIN</cEAN><xProd>${xesc(l.nome)}</xProd><NCM>${dig(l.ncm)}</NCM><CFOP>${dig(l.cfop)}</CFOP><uCom>${xesc(l.unidade)}</uCom><qCom>${l.qtd.toFixed(4)}</qCom><vUnCom>${l.preco.toFixed(4)}</vUnCom><vProd>${n2(l.total)}</vProd><cEANTrib>SEM GTIN</cEANTrib><uTrib>${xesc(l.unidade)}</uTrib><qTrib>${l.qtd.toFixed(4)}</qTrib><vUnTrib>${l.preco.toFixed(4)}</vUnTrib>${desc > 0 ? `<vDesc>${n2(desc)}</vDesc>` : ""}<indTot>1</indTot></prod><imposto><ICMS>${icms}</ICMS><PIS><PISOutr><CST>99</CST><vBC>0.00</vBC><pPIS>0.00</pPIS><vPIS>0.00</vPIS></PISOutr></PIS><COFINS><COFINSOutr><CST>99</CST><vBC>0.00</vBC><pCOFINS>0.00</pCOFINS><vCOFINS>0.00</vCOFINS></COFINSOutr></COFINS></imposto></det>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="4.00"><ide><cUF>${COD_UF[e.uf.toUpperCase()] ?? ""}</cUF><natOp>VENDA</natOp><mod>${modelo}</mod><serie>${serie}</serie><nNF>${numero}</nNF><dhEmi>${data}</dhEmi><tpNF>1</tpNF><idDest>1</idDest><cMunFG>${dig(e.codigoMunicipio)}</cMunFG><tpImp>${modelo === "65" ? 4 : 1}</tpImp><tpEmis>1</tpEmis><tpAmb>${tpAmb}</tpAmb><finNFe>1</finNFe><indFinal>1</indFinal><indPres>1</indPres><procEmi>0</procEmi><verProc>ERP</verProc></ide><emit><CNPJ>${dig(e.cnpj)}</CNPJ><xNome>${xesc(e.razaoSocial)}</xNome><xFant>${xesc(e.nomeFantasia)}</xFant><enderEmit><xLgr>${xesc(e.logradouro)}</xLgr><nro>${xesc(e.numero)}</nro><xBairro>${xesc(e.bairro)}</xBairro><cMun>${dig(e.codigoMunicipio)}</cMun><xMun>${xesc(e.municipio)}</xMun><UF>${xesc(e.uf)}</UF><CEP>${dig(e.cep)}</CEP><cPais>1058</cPais><xPais>BRASIL</xPais></enderEmit><IE>${dig(e.inscricaoEstadual)}</IE><CRT>${crt}</CRT></emit>${dest}${dets}<total><ICMSTot><vBC>0.00</vBC><vICMS>0.00</vICMS><vICMSDeson>0.00</vICMSDeson><vFCP>0.00</vFCP><vBCST>0.00</vBCST><vST>0.00</vST><vFCPST>0.00</vFCPST><vFCPSTRet>0.00</vFCPSTRet><vProd>${n2(o.subtotal)}</vProd><vFrete>0.00</vFrete><vSeg>0.00</vSeg><vDesc>${n2(o.desconto)}</vDesc><vII>0.00</vII><vIPI>0.00</vIPI><vIPIDevol>0.00</vIPIDevol><vPIS>0.00</vPIS><vCOFINS>0.00</vCOFINS><vOutro>0.00</vOutro><vNF>${n2(o.total)}</vNF></ICMSTot></total><transp><modFrete>9</modFrete></transp><pag><detPag><tPag>01</tPag><vPag>${n2(o.total)}</vPag></detPag></pag></infNFe></NFe>`;
}

/** Converte os itens de uma venda em itens de nota, na quantidade comercial vendida e com o mesmo total da linha. */
export function itensNotaDoPedido(itens: import("./pedidos").ItemPedido[]): ItemNota[] {
  return itens.map((i) => {
    const qtd = quantidadeComercialItem(i);
    const preco = i.embalagem === "fardo" && (i.quantidadeEmbalagens ?? 0) > 0
      ? i.precoEmbalagem ?? (qtd > 0 ? i.qtd * i.precoUnit / qtd : i.precoUnit)
      : i.precoUnit;
    return { produtoId: i.produtoId, qtd, preco };
  });
}

/** One preparation path for all sale-to-invoice entry points. */
export function prepararNotaDoPedido(pedido: Pedido, cliente?: Cliente) {
  const cnpj = cliente?.fiscal?.cnpj?.trim() ?? "";
  const empresa = cnpj.length > 0;
  const fiscal: ClienteFiscal = empresa
    ? { ...cliente?.fiscal, indicadorIe: indicadorIeCliente(cliente?.fiscal) }
    : { indicadorIe: "9" };
  return {
    modelo: empresa ? "55" as const : "65" as const,
    nome: empresa ? cliente?.fiscal?.razaoSocial?.trim() || cliente?.nome || pedido.clienteNome : cliente?.nome || pedido.clienteNome || "CLIENTE PADRÃO",
    documento: empresa ? cnpj : cliente?.documento?.trim() ?? "",
    fiscal,
    itens: itensNotaDoPedido(pedido.itens),
    desconto: pedido.desconto ?? 0,
  };
}

function enderDest(f?: import("./clientes").ClienteFiscal) {
  if (!f?.logradouro || !f.municipio || !f.codigoMunicipio || !f.uf) return "";
  return `<enderDest><xLgr>${xesc(f.logradouro)}</xLgr><nro>${xesc(f.numero || "S/N")}</nro>${f.complemento ? `<xCpl>${xesc(f.complemento)}</xCpl>` : ""}<xBairro>${xesc(f.bairro || "-")}</xBairro><cMun>${dig(f.codigoMunicipio)}</cMun><xMun>${xesc(f.municipio)}</xMun><UF>${xesc(f.uf)}</UF>${f.cep ? `<CEP>${dig(f.cep)}</CEP>` : ""}<cPais>1058</cPais><xPais>BRASIL</xPais></enderDest>`;
}
