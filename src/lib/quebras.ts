import { lerFaltantes, MOTIVOS_AVARIA, PREFIXO_AVARIA_CARGA, type MovimentoVasilhame } from "@/lib/vasilhames";

const r2 = (n: number) => Math.round(n * 100) / 100;
const reais = (texto: string, rotulo: string) => {
  const m = new RegExp(`${rotulo}: R\\$\\s*([\\d.]+(?:,\\d+)?)`).exec(texto);
  return m?.[1] ? Number(m[1].replace(/\./g, "").replace(",", ".")) || 0 : 0;
};

export const textoReais = (n: number) => `R$ ${r2(n).toFixed(2).replace(".", ",")}`;

/** Lê os detalhes gravados no texto de uma avaria (novas e antigas, com ou sem carga). */
export function lerAvaria(motivo: string | undefined) {
  const texto = (motivo ?? "").trim();
  const naCarga = texto.startsWith(PREFIXO_AVARIA_CARGA);
  const principal = (naCarga ? texto.slice(PREFIXO_AVARIA_CARGA.length) : texto).split(" · ")[0]?.trim() ?? "";
  const principalUnificado = /^(Quebra no Transporte\/Carga|Quebra no Descarrego)(\s*\(|$)/.test(principal)
    ? principal.replace(/^Quebra no Transporte\/Carga|^Quebra no Descarrego/, "Quebra na Carga")
    : principal;
  const conhecido = MOTIVOS_AVARIA.find((m) => principalUnificado === m || principalUnificado.startsWith(`${m} (`));
  const responsavel = conhecido && principalUnificado.length > conhecido.length ? principalUnificado.slice(conhecido.length + 2, -1).trim() : "";
  return {
    motivo: conhecido ?? (principalUnificado || "Sem motivo informado"),
    naCarga,
    responsavel,
    bonificacao: Number(/Bonificação da fonte: (\d+)/.exec(texto)?.[1] ?? 0),
    descontoBonificacao: reais(texto, "Desconto da bonificação"),
    aguaPaga: reais(texto, "Água paga à fonte"),
  };
}

const ehCompra = (m: MovimentoVasilhame) =>
  m.tipo === "compra" || (m.tipo === "entrada" && (m.deltaPatrimonio > 0 || /^(Compra|Aporte)/i.test(m.motivo ?? "")));

export type QuebraLancada = ReturnType<typeof lerAvaria> & {
  id: string;
  em: string;
  produtoId?: string;
  qtd: number;
  /** Garrafão (e água já paga, quando houver) mais a água paga nas boias. */
  prejuizo: number;
  usuario?: string;
};

/** Consolida quebras e movimentação de cargas de um período já filtrado. */
export function resumoQuebras(movimentos: MovimentoVasilhame[]) {
  const quebras: QuebraLancada[] = [];
  const porMotivo = new Map<string, { motivo: string; ocorrencias: number; qtd: number; prejuizo: number }>();
  const porResponsavel = new Map<string, { nome: string; qtd: number; prejuizo: number }>();
  const t = {
    quebrados: 0, quebradosNaCarga: 0, prejuizo: 0, aguaPagaBoia: 0, bonificacao: 0, descontoBonificacao: 0,
    cargas: 0, cargaEnviada: 0, cheiosRecebidos: 0, pagoFonte: 0, enviadosFonte: 0, retornadosSemEnvase: 0,
    novos: 0, valorNovos: 0, faltaram: 0, faltantesEntregues: 0,
  };
  for (const m of movimentos) {
    if (m.tipo === "avaria_cheio" || m.tipo === "avaria_vazio") {
      const d = lerAvaria(m.motivo);
      const prejuizo = r2((m.valorTotal ?? 0) + d.aguaPaga);
      quebras.push({ ...d, id: m.id, em: m.em, qtd: m.qtd, prejuizo, ...(m.produtoId ? { produtoId: m.produtoId } : {}), ...(m.usuario ? { usuario: m.usuario } : {}) });
      t.quebrados += m.qtd;
      if (d.naCarga) t.quebradosNaCarga += m.qtd;
      t.prejuizo += prejuizo;
      t.aguaPagaBoia += d.aguaPaga;
      t.bonificacao += d.bonificacao;
      t.descontoBonificacao += d.descontoBonificacao;
      const g = porMotivo.get(d.motivo) ?? { motivo: d.motivo, ocorrencias: 0, qtd: 0, prejuizo: 0 };
      g.ocorrencias += 1; g.qtd += m.qtd; g.prejuizo = r2(g.prejuizo + prejuizo);
      porMotivo.set(d.motivo, g);
      if (d.responsavel) {
        const f = porResponsavel.get(d.responsavel) ?? { nome: d.responsavel, qtd: 0, prejuizo: 0 };
        f.qtd += m.qtd; f.prejuizo = r2(f.prejuizo + prejuizo);
        porResponsavel.set(d.responsavel, f);
      }
    } else if (ehCompra(m)) {
      if (m.tipo === "compra") { t.novos += m.qtd; t.valorNovos += m.valorTotal ?? 0; }
    } else if (m.tipo === "entrada") {
      t.cargas += 1;
      t.cheiosRecebidos += m.qtd;
      t.pagoFonte += m.valorTotal ?? 0;
      const f = lerFaltantes(m.motivo);
      t.faltaram += f.faltaram;
      t.faltantesEntregues += f.entregues;
      // Os faltantes contam só na carga em que chegam, para não entrar duas vezes na base.
      t.cargaEnviada += Math.max(0, Number(/\(carga (\d+)/.exec(m.motivo ?? "")?.[1] ?? m.qtd) - f.faltaram);
    } else if (m.tipo === "envasado") t.enviadosFonte += m.qtd;
    else if (m.tipo === "retorno_sem_envase") t.retornadosSemEnvase += m.qtd;
  }
  for (const k of ["prejuizo", "aguaPagaBoia", "descontoBonificacao", "pagoFonte", "valorNovos"] as const) t[k] = r2(t[k]);
  return {
    ...t,
    /** Quebras ocorridas na carga sobre o total de garrafões das cargas recebidas. */
    percentualQuebraCarga: t.cargaEnviada > 0 ? Math.round((t.quebradosNaCarga / t.cargaEnviada) * 1000) / 10 : 0,
    quebras: quebras.sort((a, b) => b.em.localeCompare(a.em)),
    porMotivo: [...porMotivo.values()].sort((a, b) => b.qtd - a.qtd || b.prejuizo - a.prejuizo),
    porResponsavel: [...porResponsavel.values()].sort((a, b) => b.qtd - a.qtd),
  };
}
