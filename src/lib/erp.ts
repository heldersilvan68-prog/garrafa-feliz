/** Categorias são cadastros dinâmicos no banco (product_categories). */
export type Categoria = string;

/** Sugestões usadas apenas quando o usuário ainda não cadastrou nenhuma categoria. */
export const CATEGORIAS_SUGERIDAS: string[] = [
  "Galão 20L",
  "Galão 10L",
  "Água Mineral 500ml",
  "Água Mineral 1,5L",
  "Refrigerante",
  "Cerveja",
  "Energético",
];

export type Produto = {
  id: string;
  nome: string;
  categoria: Categoria;
  marca?: string;
  unidade?: string;
  /** URL da foto do produto (opcional). */
  imagemUrl?: string;
  precoCusto: number;
  precoVenda: number;
  estoqueMinimo: number;
  retornavel: boolean;
  estoqueCheio: number;
  estoqueVazio: number;
  /** Custo do vasilhame/casco vazio (usado em avarias e patrimônio). */
  custoCasco: number;
  /** Custo do envase na fonte (usado na previsão de custo e avarias). */
  custoEnvase: number;
  /** Quantidade de unidades por fardo/caixa (1 = vendido só avulso). */
  unidadesPorFardo: number;
  /** Preço de custo do fardo/caixa fechado (R$). */
  precoCustoFardo: number;
  /** Preço de venda do fardo/caixa fechado (R$). */
  precoFardo: number;
  /** Margem de lucro desejada (%) usada para sugerir o preço de venda. */
  margemDesejada: number;
  /** Preço de venda do casco/vasilhame vazio (R$). */
  precoVendaCasco: number;
  /** Desconto automático por unidade (R$), deduzido do preço praticado no PDV. */
  descontoCompleta: number;
  /** Promoção de atacado: quantidade do combo (0 = sem promoção). */
  promoQtd: number;
  /** Promoção de atacado: preço do combo fechado (R$). */
  promoPreco: number;
  /**
   * Patrimônio fixo de cascos (ativo imobilizado). Só muda em compra de
   * vasilhames, avarias/perdas e venda definitiva de casco.
   */
  patrimonioCascos: number;
  /** Quando true, o produto não aparece como card na tela de vendas (PDV). */
  ocultarPdv?: boolean;
  /** Receita e resultado deste produto pertencem à Sub-Loja / setor interno. */
  subLoja?: boolean;
  /** Modalidades de venda com baixa composta no estoque. */
  modalidades?: ModalidadeProduto[];
  /** Dados fiscais para futura emissão de nota fiscal. */
  fiscal?: DadosFiscaisProduto;
  /** Códigos de barras (unidade, fardo…) para leitor. */
  codigosBarras?: string[];
};

export type DadosFiscaisProduto = {
  ncm?: string;
  cest?: string;
  cfop?: string;
  origem?: string;
  cstCsosn?: string;
  ean?: string;
  unidadeComercial?: string;
  aliquotaIcms?: number;
  aliquotaPis?: number;
  aliquotaCofins?: number;
  aliquotaIpi?: number;
  observacoes?: string;
};

/** Preenche somente a origem ausente no rascunho do cadastro. */
export function fiscalProdutoComPadrao(fiscal?: DadosFiscaisProduto): DadosFiscaisProduto {
  return { ...fiscal, origem: fiscal?.origem?.trim() || "0" };
}

/** Item da composição de estoque de uma modalidade (baixa individual). */
export type ItemComposicao = { produtoId: string; qtd: number };

/** Modalidade/variação de venda de um produto (ex.: Troca de Refil, Venda Completa). */
export type ModalidadeProduto = {
  id: string;
  /** Rótulo exibido no seletor do PDV. */
  nome: string;
  /** Preço final cobrado do cliente nesta modalidade. */
  preco: number;
  /** Produtos baixados do estoque por unidade vendida nesta modalidade. */
  composicao: ItemComposicao[];
};

/**
 * Achata itens com composição de modalidade em baixas individuais por produto.
 * Itens sem composição passam intactos; o `modo`/`retornavel` dos sub-itens
 * vem do cadastro de cada produto da composição.
 *
 * Regra de segurança: se a composição explícita NÃO incluir o produto
 * principal (item.produtoId), a modalidade consome 1 unidade dele por venda.
 */
export function expandirComposicao<T extends { produtoId: string; qtd: number }>(
  itens: T[],
  produtos: Pick<Produto, "id" | "retornavel">[],
): Array<{ produtoId: string; qtd: number; retornavel: boolean; modo?: "refil" | "casco" | "completa" }> {
  const porId = new Map(produtos.map((p) => [p.id, p]));
  const saida: Array<{ produtoId: string; qtd: number; retornavel: boolean; modo?: "refil" | "casco" | "completa" }> = [];
  for (const item of itens) {
    const composicao = (item as { composicao?: ItemComposicao[] }).composicao;
    if (composicao && composicao.length > 0) {
      // Modalidade tem preço fechado: o casco da composição é pago na venda,
      // então nada dela gera empréstimo de vasilhame (modo "completa").
      let paiIncluido = false;
      for (const sub of composicao) {
        if (!sub.produtoId || sub.qtd <= 0) continue;
        if (sub.produtoId === item.produtoId) paiIncluido = true;
        saida.push({
          produtoId: sub.produtoId,
          qtd: sub.qtd * item.qtd,
          retornavel: porId.get(sub.produtoId)?.retornavel ?? false,
          modo: "completa",
        });
      }
      if (!paiIncluido) {
        saida.push({
          produtoId: item.produtoId,
          qtd: item.qtd,
          retornavel: porId.get(item.produtoId)?.retornavel ?? false,
          modo: "completa",
        });
      }
    } else {
      saida.push({
        produtoId: item.produtoId,
        qtd: item.qtd,
        retornavel: (item as { retornavel?: boolean }).retornavel ?? porId.get(item.produtoId)?.retornavel ?? false,
        modo: (item as { modo?: "refil" | "casco" | "completa" }).modo,
      });
    }
  }
  return saida;
}

export const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/* ---------- Fardos / caixas e precificação ---------- */

/** Unidades por fardo (mínimo 1 — produtos vendidos apenas avulsos). */
export const unidPorFardo = (p: Pick<Produto, "unidadesPorFardo">) =>
  Math.max(1, Math.floor(p.unidadesPorFardo || 1));

/** Converte um total de unidades em fardos + unidades soltas. */
export const emFardos = (unidades: number, porFardo: number) => {
  const upf = Math.max(1, Math.floor(porFardo || 1));
  const total = Math.max(0, Math.floor(unidades || 0));
  return { fardos: Math.floor(total / upf), soltas: total % upf, porFardo: upf };
};

/**
 * Rótulo da embalagem-pai conforme a unidade de medida cadastrada no produto
 * (CX/Caixa → "cx", FD/Fardo → "fardo", PCT → "pct"...). Cai em "fardo".
 */
export const rotuloEmbalagem = (unidade?: string) => {
  const u = (unidade ?? "").trim().toLowerCase();
  if (!u) return { singular: "fardo", plural: "fardos" };
  if (u.startsWith("cx") || u.startsWith("caix")) return { singular: "cx", plural: "cx" };
  if (u.startsWith("fd") || u.startsWith("fard")) return { singular: "fardo", plural: "fardos" };
  if (u.startsWith("pct") || u.startsWith("pac")) return { singular: "pct", plural: "pct" };
  if (u.startsWith("un") || u === "l" || u.startsWith("lit"))
    return { singular: "fardo", plural: "fardos" };
  return { singular: u, plural: u };
};

/** Nome por extenso usado em campos de entrada de estoque. */
export const nomeEmbalagem = (unidade?: string) => {
  const u = (unidade ?? "").trim().toLowerCase();
  if (u.startsWith("cx") || u.startsWith("caix")) return { singular: "caixa", plural: "caixas" };
  if (u.startsWith("fd") || u.startsWith("fard")) return { singular: "fardo", plural: "fardos" };
  if (u.startsWith("pct") || u.startsWith("pac")) return { singular: "pacote", plural: "pacotes" };
  return { singular: "unidade", plural: "unidades" };
};

/* ---------- Regra global de unidade de medida (fonte única) ---------- */

export type MedidaPrincipal = "fardo" | "un";

/**
 * Unidade principal cadastrada no produto: embalagem-pai (CX/FD/PCT/Pacote)
 * ou unidade avulsa (UN/L/KG/Garrafão). Padrão: unidade avulsa.
 */
export const medidaPrincipal = (unidade?: string): MedidaPrincipal => {
  const u = (unidade ?? "").trim().toLowerCase();
  if (!u) return "un";
  if (
    u.startsWith("cx") ||
    u.startsWith("caix") ||
    u.startsWith("fd") ||
    u.startsWith("fard") ||
    u.startsWith("pct") ||
    u.startsWith("pac")
  )
    return "fardo";
  return "un";
};

export type DadosMedidaProduto = {
  /** Unidade principal de compra/venda do produto. */
  principal: MedidaPrincipal;
  /** Rótulos amigáveis da unidade principal ("cx", "fardo", "un."...). */
  rotulo: { singular: string; plural: string };
  /** Custo padrão na unidade principal (R$). */
  custoPadrao: number;
  /** Preço de venda padrão na unidade principal (R$). */
  vendaPadrao: number;
  /** Quantas unidades internas de estoque cada unidade principal representa. */
  fator: number;
};

/**
 * REGRA SISTÊMICA: leitura centralizada de preços, custos e conversão do
 * produto conforme a unidade de medida cadastrada. Todos os módulos (PDV,
 * entrada de estoque, pedidos, financeiro e relatórios) devem consumir daqui.
 */
export const getDadosMedidaProduto = (
  p: Pick<
    Produto,
    | "unidade"
    | "precoCusto"
    | "precoVenda"
    | "precoCustoFardo"
    | "precoFardo"
    | "unidadesPorFardo"
  >,
): DadosMedidaProduto => {
  const upf = unidPorFardo(p);
  const principal = medidaPrincipal(p.unidade) === "fardo" && upf > 1 ? "fardo" : "un";
  if (principal === "fardo") {
    return {
      principal,
      rotulo: rotuloEmbalagem(p.unidade),
      custoPadrao:
        (p.precoCustoFardo || 0) > 0
          ? p.precoCustoFardo
          : Math.round((p.precoCusto || 0) * upf * 100) / 100,
      vendaPadrao:
        (p.precoFardo || 0) > 0
          ? p.precoFardo
          : Math.round((p.precoVenda || 0) * upf * 100) / 100,
      fator: upf,
    };
  }
  return {
    principal,
    rotulo: { singular: "un.", plural: "un." },
    custoPadrao: custoUnitario(p),
    vendaPadrao: p.precoVenda || 0,
    fator: 1,
  };
};

/** Texto global de quantidade: "10 fardos e 6 un." / "1 cx e 1 un.". */
export const rotuloQuantidade = (unidades: number, porFardo: number, unidade?: string) => {
  const { fardos, soltas, porFardo: upf } = emFardos(unidades, porFardo);
  if (upf <= 1) return `${Math.max(0, Math.floor(unidades || 0))} un.`;
  const rot = rotuloEmbalagem(unidade);
  if (fardos === 0 && soltas === 0) return `0 ${rot.plural}`;
  const partes: string[] = [];
  if (fardos > 0) partes.push(`${fardos} ${fardos === 1 ? rot.singular : rot.plural}`);
  if (soltas > 0 || fardos === 0) partes.push(`${soltas} un.`);
  return partes.join(" e ");
};

/** Compatibilidade: estoque e vendas seguem exatamente a mesma regra visual. */
export const rotuloEstoque = rotuloQuantidade;

/** Formata a quantidade usando a unidade e o fator cadastrados no produto. */
export const rotuloQuantidadeProduto = (
  unidades: number,
  produto?: Pick<Produto, "unidadesPorFardo" | "unidade">,
) => rotuloQuantidade(unidades, produto ? unidPorFardo(produto) : 1, produto?.unidade);

/** Converte a quantidade digitada na unidade principal para unidades internas. */
export const paraUnidadesInternas = (
  quantidade: number,
  produto: Pick<Produto, "unidadesPorFardo" | "unidade">,
) => {
  const fator = medidaPrincipal(produto.unidade) === "fardo" ? unidPorFardo(produto) : 1;
  return Math.max(0, Math.floor(quantidade || 0)) * fator;
};

/** Converte unidades internas para o valor mostrado no campo de estoque. */
export const daUnidadeInterna = (
  unidades: number,
  produto: Pick<Produto, "unidadesPorFardo" | "unidade">,
) => {
  const fator = medidaPrincipal(produto.unidade) === "fardo" ? unidPorFardo(produto) : 1;
  return Math.max(0, Math.floor(unidades || 0)) / fator;
};

/** Custo unitário avulso, com fallback pelo custo do fardo rateado. */
export const custoUnitario = (
  p: Pick<Produto, "precoCusto" | "precoCustoFardo" | "unidadesPorFardo">,
) => {
  const upf = unidPorFardo(p);
  if (p.precoCusto > 0) return p.precoCusto;
  return upf > 1 && p.precoCustoFardo > 0
    ? Math.round(((p.precoCustoFardo || 0) / upf) * 100) / 100
    : 0;
};

/**
 * Custo real de N unidades: fardos fechados pelo preço de custo do fardo +
 * unidades avulsas pelo custo unitário (evita divisões arbitrárias).
 */
export const custoUnidades = (
  p: Pick<Produto, "precoCusto" | "precoCustoFardo" | "unidadesPorFardo">,
  unidades: number,
) => {
  const upf = unidPorFardo(p);
  const unit = custoUnitario(p);
  if (upf <= 1 || !(p.precoCustoFardo > 0)) {
    return Math.round(Math.max(0, unidades) * unit * 100) / 100;
  }
  const { fardos, soltas } = emFardos(unidades, upf);
  return Math.round((fardos * p.precoCustoFardo + soltas * unit) * 100) / 100;
};


/** Preço de venda sugerido: custo + (custo × margem / 100). */
export const precoSugerido = (custo: number, margem: number) =>
  Math.round((custo + (custo * (margem || 0)) / 100) * 100) / 100;

/** Margem real praticada sobre o custo (%). */
export const margemReal = (custo: number, venda: number) =>
  custo > 0 ? ((venda - custo) / custo) * 100 : 0;

/* ---------- Promoções progressivas (atacado) ---------- */

/** Produto com tabela de atacado configurada ("a cada X unidades por R$ Y"). */
export const temPromocao = (p: Pick<Produto, "promoQtd" | "promoPreco">) =>
  (p.promoQtd || 0) > 1 && (p.promoPreco || 0) > 0;

/**
 * Total do item aplicando a promoção progressiva:
 * combos fechados no preço do lote + unidades restantes no preço avulso.
 */
export const totalComPromocao = (
  qtd: number,
  precoUnit: number,
  promoQtd: number,
  promoPreco: number,
) => {
  const q = Math.max(0, Math.floor(qtd || 0));
  if (!(promoQtd > 1 && promoPreco > 0)) return q * precoUnit;
  const combos = Math.floor(q / promoQtd);
  const restante = q % promoQtd;
  return Math.round((combos * promoPreco + restante * precoUnit) * 100) / 100;
};

/** Preço de venda praticado conforme o modo de venda de um retornável. */
export const precoPorModo = (
  p: Pick<Produto, "precoVenda" | "precoVendaCasco" | "custoCasco">,
  modo: "refil" | "casco" | "completa",
) => {
  // Sem preço de venda do casco cadastrado, usa o custo do casco como base
  // para nunca exibir R$ 0,00 no PDV.
  const casco = p.precoVendaCasco || p.custoCasco || 0;
  if (modo === "casco") return Math.round(casco * 100) / 100;
  if (modo === "completa")
    return Math.round(((p.precoVenda || 0) + casco) * 100) / 100;
  return p.precoVenda || 0;
};

/**
 * Desconto automático por unidade (R$) deduzido do preço praticado no PDV.
 * Para fardo fechado, o desconto é multiplicado pelas unidades do fardo.
 */
export const precoComDesconto = (
  preco: number,
  p: Pick<Produto, "descontoCompleta">,
  unidadesPorPreco = 1,
) =>
  Math.max(
    0,
    Math.round((preco - (p.descontoCompleta || 0) * Math.max(1, unidadesPorPreco)) * 100) / 100,
  );

/** Valor do estoque considerando fardos fechados + unidades avulsas. */
export const valorEstoque = (p: Produto) => {
  const upf = unidPorFardo(p);
  if (upf <= 1 || !(p.precoFardo > 0)) return (p.estoqueCheio || 0) * (p.precoVenda || 0);
  const { fardos, soltas } = emFardos(p.estoqueCheio || 0, upf);
  return fardos * p.precoFardo + soltas * (p.precoVenda || 0);
};

/** Lucro previsto por unidade/fardo. */
export const lucroPrevisto = (custo: number, venda: number) => venda - custo;
