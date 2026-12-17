import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEstoque } from "@/context/estoque";
import { Campo } from "@/components/ui/campo";
import { InputMoeda } from "@/components/ui/input-moeda";
import { brl, getDadosMedidaProduto } from "@/lib/erp";
import { hojeISO } from "@/lib/caixa";
import { aPrazo, IMPACTO_AVARIA, bonificacaoFonte, BONIFICACAO_POR_QUEBRA_NA_FONTE, calcularChegadaCarga, calcularPagamentoCarga, MOTIVO_BOIA, VALOR_AGUA_PADRAO, FORMAS_COMPRA, MOTIVO_COM_FUNCIONARIO, MOTIVOS_AVARIA, perdaPadraoAvaria, type MotivoAvaria } from "@/lib/vasilhames";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { CATEGORIA_COMPRA_MERCADORIA, CATEGORIA_ENVASE } from "@/lib/despesas";

function MovimentoDialog({
  children,
  produtoId,
}: {
  children: ReactNode;
  produtoId?: string;
}) {
  const { produtos, moverVazios } = useEstoque();
  const lista = produtos.filter((p) => p.retornavel);
  const [aberto, setAberto] = useState(false);
  const [id, setId] = useState(produtoId ?? lista[0]?.id ?? "");
  const [qtd, setQtd] = useState("10");

  const confirmar = () => {
    const n = Number(qtd);
    if (!id || !Number.isFinite(n) || n <= 0) {
      toast.error("Informe um produto e uma quantidade válida.");
      return;
    }
    moverVazios(id, n);
    toast.success(`${n} vasilhame(s) vazios enviados para a envasadora.`);
    setAberto(false);
  };

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enviar Vazios para Envasadora</DialogTitle>
          <DialogDescription>
            Retira os vasilhames vazios do depósito para envio ao envase na fonte.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <Campo label="Produto">
            <Select value={id} onValueChange={setId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o produto" />
              </SelectTrigger>
              <SelectContent>
                {lista.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nome} · {p.estoqueVazio} vazios
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          <Campo label="Quantidade" htmlFor="qtd">
            <Input
              id="qtd"
              type="number"
              min={1}
              value={qtd}
              onChange={(e) => setQtd(e.target.value)}
            />
          </Campo>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={confirmar}>Confirmar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Entrada de estoque cheio com gestão financeira da compra:
 * à vista lança despesa paga no dia; a prazo gera título em Contas a Pagar.
 */
export function EntradaEstoqueDialog({
  children,
  produtoId,
}: {
  children: ReactNode;
  produtoId?: string;
}) {
  const { produtos, movimentos, entradaEstoque } = useEstoque();
  const [aberto, setAberto] = useState(false);
  const [id, setId] = useState(produtoId ?? produtos[0]?.id ?? "");
  const [qtd, setQtd] = useState("10");
  const [custo, setCusto] = useState(0);
  const [totalManual, setTotalManual] = useState<number | null>(null);
  const [data, setData] = useState(hojeISO());
  const [fornecedor, setFornecedor] = useState("");
  const [pagamentos, setPagamentos] = useState<{ forma: string; valor: number }[]>([
    { forma: "PIX", valor: 0 },
  ]);
  const [vencimento, setVencimento] = useState(hojeISO());

  const produto = produtos.find((p) => p.id === id);
  // Regra global de unidade de medida: define custo padrão e conversão.
  const medida = produto ? getDadosMedidaProduto(produto) : null;
  const fator = medida?.fator ?? 1;
  const rotuloUn = medida?.principal === "fardo" ? medida.rotulo.singular : "un.";
  const quantidade = Math.max(0, Math.floor(Number(qtd) || 0));
  const unidadesInternas = quantidade * fator;
  const total =
    totalManual !== null
      ? totalManual
      : Math.round(quantidade * custo * 100) / 100;
  // Com uma única forma, ela assume o total automaticamente.
  const partes =
    pagamentos.length === 1 ? [{ forma: pagamentos[0].forma, valor: total }] : pagamentos;
  const prazo = partes.some((p) => aPrazo(p.forma) && p.valor > 0);
  const diferenca =
    Math.round((total - partes.reduce((s, p) => s + (p.valor || 0), 0)) * 100) / 100;

  // Preenche o custo padrão conforme a unidade de medida cadastrada no produto.
  useEffect(() => {
    if (!produto) return;
    setCusto(getDadosMedidaProduto(produto).custoPadrao);
    setTotalManual(null);
  }, [produto?.id]);

  const fornecedores = useMemo(
    () =>
      [...new Set(movimentos.map((m) => m.fornecedor).filter((f): f is string => !!f))].sort(),
    [movimentos],
  );

  const confirmar = () => {
    if (!id || quantidade <= 0) {
      toast.error("Informe um produto e uma quantidade válida.");
      return;
    }
    if (total > 0 && diferenca !== 0) {
      toast.error("A soma das formas de pagamento deve ser igual ao valor total da compra.");
      return;
    }
    entradaEstoque(id, unidadesInternas, {
      custoUnitario: fator > 1 ? Math.round((custo / fator) * 100) / 100 : custo,
      valorTotal: total,
      data,
      fornecedor: fornecedor.trim() || undefined,
      forma: partes.length === 1 ? partes[0].forma : partes.map((p) => p.forma).join(" + "),
      pagamentos: partes,
      vencimento: prazo ? vencimento : undefined,
    });
    toast.success(
      total > 0
        ? prazo
          ? `Entrada de ${unidadesInternas} un. registrada e título de ${brl(total)} lançado em Contas a Pagar.`
          : `Entrada de ${unidadesInternas} un. registrada e despesa de ${brl(total)} lançada no financeiro.`
        : `Entrada de ${unidadesInternas} un. registrada no estoque cheio.`,
    );
    setAberto(false);
    setTotalManual(null);
  };

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Entrada de Estoque Cheio</DialogTitle>
          <DialogDescription>
            Registre a chegada de mercadoria e o lançamento financeiro da compra.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2 sm:grid-cols-2">
          <Campo label="Produto" className="sm:col-span-2">
            <Select
              value={id}
              onValueChange={(v) => {
                setId(v);
                setTotalManual(null);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione o produto" />
              </SelectTrigger>
              <SelectContent>
                {produtos.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>

          <Campo
            label={`Quantidade comprada (${rotuloUn})`}
            htmlFor="qtdEntrada"
            dica={fator > 1 ? `Cada ${rotuloUn} = ${fator} un. no estoque.` : undefined}
          >
            <Input
              id="qtdEntrada"
              type="number"
              min={1}
              value={qtd}
              onChange={(e) => {
                setQtd(e.target.value);
                setTotalManual(null);
              }}
            />
          </Campo>

          <Campo label={`Custo por ${rotuloUn} (R$)`}>
            <InputMoeda
              valor={custo}
              onValor={(n) => {
                setCusto(n);
                setTotalManual(null);
              }}
            />
          </Campo>

          <Campo label="Valor total da compra (R$)" dica="Calculado automaticamente (editável).">
            <InputMoeda valor={total} onValor={(n) => setTotalManual(n)} />
          </Campo>

          <Campo label="Data da entrada" htmlFor="dataEntrada">
            <Input
              id="dataEntrada"
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
          </Campo>

          <Campo label="Fornecedor (opcional)" htmlFor="fornecedor" className="sm:col-span-2">
            <Input
              id="fornecedor"
              list="lista-fornecedores"
              placeholder="Nome do fornecedor / distribuidora"
              value={fornecedor}
              onChange={(e) => setFornecedor(e.target.value)}
            />
          </Campo>
          <datalist id="lista-fornecedores">
            {fornecedores.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>

          <div className="grid gap-2 sm:col-span-2">
            <Label>Formas de pagamento</Label>
            {pagamentos.map((pg, i) => (
              <div key={i} className="flex items-center gap-2">
                <Select
                  value={pg.forma}
                  onValueChange={(v) =>
                    setPagamentos((l) => l.map((x, j) => (j === i ? { ...x, forma: v } : x)))
                  }
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {FORMAS_COMPRA.map((f) => (
                      <SelectItem key={f} value={f}>
                        {f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="w-40">
                  <InputMoeda
                    valor={pagamentos.length === 1 ? total : pg.valor}
                    onValor={(n) =>
                      setPagamentos((l) => l.map((x, j) => (j === i ? { ...x, valor: n } : x)))
                    }
                  />
                </div>
                {pagamentos.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setPagamentos((l) => l.filter((_, j) => j !== i))}
                  >
                    Remover
                  </Button>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              onClick={() =>
                setPagamentos((l) => {
                  const base =
                    l.length === 1 ? [{ ...l[0], valor: total }] : l;
                  const usado = base.reduce((s, x) => s + x.valor, 0);
                  return [
                    ...base,
                    { forma: "Dinheiro", valor: Math.max(0, Math.round((total - usado) * 100) / 100) },
                  ];
                })
              }
            >
              + Adicionar outra forma de pagamento
            </Button>
            {diferenca !== 0 && (
              <p className="text-xs font-medium text-destructive">
                {diferenca > 0
                  ? `Faltam ${brl(diferenca)} para fechar o total da compra.`
                  : `A soma excede o total da compra em ${brl(-diferenca)}.`}
              </p>
            )}
          </div>

          {prazo && (
            <Campo label="Vencimento do boleto" htmlFor="vencimento">
              <Input
                id="vencimento"
                type="date"
                value={vencimento}
                onChange={(e) => setVencimento(e.target.value)}
              />
            </Campo>
          )}

          <p className="text-xs text-muted-foreground sm:col-span-2">
            {`O estoque sobe agora. Dinheiro sai do Saldo em Espécie (Gaveta); PIX/Cartão/Transferência saem do Saldo em Conta / Digital${prazo ? "; Boleto entra em Contas a Pagar" : ""}.`}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={confirmar}>Confirmar entrada</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MoverVaziosDialog(props: { children: ReactNode; produtoId?: string }) {
  return <MovimentoDialog {...props} />;
}

export function AporteVasilhameDialog({ children }: { children: ReactNode }) {
  const { produtos, comprarVasilhames } = useEstoque();
  const vasilhames = produtos.filter((p) => p.retornavel);
  const [aberto, setAberto] = useState(false);
  const [id, setId] = useState(vasilhames[0]?.id ?? "");
  const [qtd, setQtd] = useState("100");

  const confirmar = async () => {
    const n = Number(qtd);
    if (!id || !Number.isFinite(n) || n <= 0) {
      toast.error("Informe um produto e uma quantidade válida.");
      return;
    }

    await comprarVasilhames(id, n);
    toast.success(`${n} novos vasilhames comprados e adicionados ao estoque cheio!`);
    setAberto(false);
  };

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Comprar Vasilhames Novos (Cheios)</DialogTitle>
          <DialogDescription>
            Adicione novos cascos comprados diretamente cheios. Isso aumenta o estoque cheio e o Patrimônio Total.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label>Produto / Casco</Label>
            <Select value={id} onValueChange={setId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o casco" />
              </SelectTrigger>
              <SelectContent>
                {vasilhames.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="qtdAporte">Quantidade Comprada</Label>
            <Input
              id="qtdAporte"
              type="number"
              min={1}
              value={qtd}
              onChange={(e) => setQtd(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={confirmar}>Confirmar Compra</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Parte = { forma: string; valor: number };

/** Seletor de pagamento com opção de dividir entre várias formas. */
function PagamentoMisto({
  label,
  total,
  partes,
  onChange,
  semPrazo,
}: {
  label: string;
  total: number;
  partes: Parte[];
  onChange: (p: Parte[]) => void;
  semPrazo?: boolean;
}) {
  const formas = FORMAS_COMPRA.filter((f) => !semPrazo || !aPrazo(f));
  const dividido = partes.length > 1;
  const soma = Math.round(partes.reduce((s, p) => s + p.valor, 0) * 100) / 100;
  const dif = Math.round((total - soma) * 100) / 100;
  const set = (i: number, d: Partial<Parte>) =>
    onChange(partes.map((p, j) => (j === i ? { ...p, ...d } : p)));
  return (
    <div className="grid gap-2 sm:col-span-2">
      <div className="flex items-center justify-between gap-2">
        <Label>{label}</Label>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={dividido}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? [{ forma: partes[0]?.forma ?? "PIX", valor: total }, { forma: "Dinheiro", valor: 0 }]
                  : [{ forma: partes[0]?.forma ?? "PIX", valor: total }],
              )
            }
          />
          Dividir pagamento (múltiplas formas)
        </label>
      </div>
      {partes.map((p, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <div className="min-w-[180px] flex-1">
            <Select value={p.forma} onValueChange={(v) => set(i, { forma: v })}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {formas.map((f) => (
                  <SelectItem key={f} value={f}>
                    {f === "Dinheiro" ? "Dinheiro do Caixa (Espécie)" : f}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {dividido && (
            <>
              <div className="w-36">
                <InputMoeda valor={p.valor} onValor={(n) => set(i, { valor: n })} />
              </div>
              {partes.length > 2 && (
                <Button variant="ghost" size="sm" onClick={() => onChange(partes.filter((_, j) => j !== i))}>
                  Remover
                </Button>
              )}
            </>
          )}
        </div>
      ))}
      {dividido && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChange([...partes, { forma: "PIX", valor: Math.max(0, dif) }])}
          >
            + Adicionar outra forma
          </Button>
          {dif !== 0 && (
            <span className="text-xs text-destructive">
              {dif > 0 ? `Faltam ${brl(dif)}` : `Excede em ${brl(-dif)}`} (total {brl(total)})
            </span>
          )}
        </div>
      )}
    </div>
  );
}

const partesFinais = (partes: Parte[], total: number): Parte[] =>
  partes.length === 1 ? [{ forma: partes[0].forma, valor: total }] : partes.filter((p) => p.valor > 0);
const partesOk = (partes: Parte[], total: number) =>
  partes.length === 1 ||
  Math.abs(partes.reduce((s, p) => s + p.valor, 0) - total) < 0.005;

type LinhaAvaria = {
  chave: number;
  qtd: string;
  motivo: MotivoAvaria;
  unit: number;
  totalManual: number | null;
  funcionario: string;
  bonusManual: string | null;
  /** Boia: valor da água paga à fonte por unidade. */
  agua: number;
};

let proximaChaveAvaria = 1;
const novaLinhaAvaria = (unit: number): LinhaAvaria => ({
  chave: proximaChaveAvaria++,
  qtd: "0",
  motivo: MOTIVOS_AVARIA[0],
  unit,
  totalManual: null,
  funcionario: "",
  bonusManual: null,
  agua: VALOR_AGUA_PADRAO,
});

function SeloAba({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="ml-1.5 rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-primary-foreground">
      {n}
    </span>
  );
}

function LinhaResumo({ rotulo, valor, className }: { rotulo: string; valor: string; className?: string }) {
  return (
    <div className={cn("flex justify-between gap-3", className)}>
      <span className="min-w-0">{rotulo}</span>
      <span className="shrink-0 tabular-nums">{valor}</span>
    </div>
  );
}

export function RetornoEnvaseDialog({ children, produtoId }: { children: ReactNode; produtoId?: string }) {
  const { produtos, registrarChegadaCarga, emTransitoPorProduto, faltantesPagosPorProduto } = useEstoque();
  const vasilhames = produtos.filter((p) => p.retornavel);
  const [aberto, setAberto] = useState(false);
  const [aba, setAba] = useState("carga");
  const [salvando, setSalvando] = useState(false);
  const [idEscolhido, setId] = useState(produtoId ?? "");
  // Os produtos podem carregar depois da janela: sem escolha, usa o primeiro retornável.
  const id = idEscolhido || vasilhames[0]?.id || "";
  const [qtd, setQtd] = useState<string | null>(null);
  const [custoEnvase, setCustoEnvase] = useState(0);
  const [pgEnvase, setPgEnvase] = useState<Parte[]>([{ forma: "PIX", valor: 0 }]);
  const [vencimento, setVencimento] = useState(hojeISO());
  const [linhas, setLinhas] = useState<LinhaAvaria[]>(() => [novaLinhaAvaria(0)]);
  const [pgPerda, setPgPerda] = useState<Parte[]>([{ forma: "PIX", valor: 0 }]);
  const [retornados, setRetornados] = useState("0");
  const [novos, setNovos] = useState("0");
  const [novoUnit, setNovoUnit] = useState(0);
  const [novoTotalManual, setNovoTotalManual] = useState<number | null>(null);
  const [pgNovos, setPgNovos] = useState<Parte[]>([{ forma: "PIX", valor: 0 }]);
  const [novosComo, setNovosComo] = useState<"cheio" | "vazio">("vazio");
  const [valorBonus, setValorBonus] = useState(VALOR_AGUA_PADRAO);
  const [faltando, setFaltando] = useState("0");
  const [faltandoPago, setFaltandoPago] = useState(true);
  const [entreguesManual, setEntreguesManual] = useState<string | null>(null);

  const produto = vasilhames.find((p) => p.id === id);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const perdaDe = (motivo: MotivoAvaria) => perdaPadraoAvaria(motivo, produto?.custoCasco || 0, produto?.custoEnvase || 0);
  const perdaPadrao = perdaDe(MOTIVOS_AVARIA[0]);
  const quantidadeCarga = qtd ?? String(Math.max(0, emTransitoPorProduto[id] ?? 0));
  const enviados = Math.max(0, Math.floor(Number(quantidadeCarga) || 0));
  const avulsa = enviados === 0;
  const avarias = linhas.map((l) => {
    const n = Math.max(0, Math.floor(Number(l.qtd) || 0));
    const bonusPadrao = bonificacaoFonte(l.motivo, n);
    return {
      ...l,
      n,
      total: l.totalManual ?? r2(n * l.unit),
      bonus: l.motivo === "Quebra na Fonte" ? Math.max(0, Math.floor(Number(l.bonusManual ?? bonusPadrao) || 0)) : 0,
      bonusTexto: l.bonusManual ?? String(bonusPadrao),
    };
  });
  const lancadas = avarias.filter((a) => a.n > 0);
  const nQuebra = lancadas.reduce((t, a) => t + a.n, 0);
  const perdaTotal = r2(lancadas.reduce((t, a) => t + a.total, 0));
  const bonusTotal = lancadas.reduce((t, a) => t + a.bonus, 0);
  const nRetorno = avulsa ? 0 : Math.max(0, Math.floor(Number(retornados) || 0));
  const nNovos = Math.max(0, Math.floor(Number(novos) || 0));
  const nFaltando = avulsa ? 0 : Math.max(0, Math.floor(Number(faltando) || 0));
  // Faltantes já pagos de cargas anteriores: sugeridos como entregues agora, sem nova cobrança.
  const pendentesPagos = Math.max(0, faltantesPagosPorProduto[id] ?? 0);
  const nEntregues = avulsa ? 0 : Math.min(enviados, pendentesPagos, Math.max(0, Math.floor(Number(entreguesManual ?? pendentesPagos) || 0)));
  const { recebidos, quebraCarga, quebraCheio } = calcularChegadaCarga(
    enviados,
    lancadas.map((a) => ({ qtd: a.n, motivo: a.motivo })),
    nRetorno,
    nFaltando,
  );
  const forma = pgEnvase[0]?.forma ?? "PIX";
  const prazo = pgEnvase.length === 1 && aPrazo(forma);
  const nBoia = avulsa ? 0 : lancadas.reduce((t, a) => t + (a.motivo === MOTIVO_BOIA ? a.n : 0), 0);
  const { totalEnvase, abatAvaria, abatRetorno, abatFaltando, abatEntregues, aguaBoia, abatBonificacao, valorFinal } = calcularPagamentoCarga({
    faltando: nFaltando,
    faltandoPago,
    faltantesEntregues: nEntregues,
    enviados,
    custoEnvase,
    avarias: lancadas.map((a) => ({ qtd: a.n, motivo: a.motivo, aguaPaga: a.agua })),
    retornados: nRetorno,
    bonificacao: bonusTotal,
    valorBonificacao: valorBonus,
  });
  const totalNovos = novoTotalManual ?? r2(nNovos * novoUnit);
  const novosCheios = novosComo === "cheio" ? nNovos : 0;
  const deltaCheio = recebidos + novosCheios - quebraCheio;
  const deltaVazio = nRetorno + (nNovos - novosCheios);
  const deltaPatrimonio = nNovos - nQuebra;
  const sinal = (n: number) => `${n > 0 ? "+" : ""}${n}`;

  const setLinha = (chave: number, d: Partial<LinhaAvaria>) =>
    setLinhas((atual) => atual.map((l) => (l.chave === chave ? { ...l, ...d } : l)));

  // Sugere o saldo enviado à fonte; atualizações do saldo não apagam a edição manual.
  useEffect(() => {
    if (!aberto || !produto) return;
    setCustoEnvase(produto.custoEnvase || 0);
    setLinhas((atual) => atual.map((l) => ({ ...l, unit: perdaDe(l.motivo), totalManual: null })));
    setNovoUnit(produto.custoCasco || 0);
    setNovoTotalManual(null);
    setQtd(null);
  }, [aberto, produto?.id]);

  const resetar = () => {
    setLinhas([novaLinhaAvaria(perdaPadrao)]);
    setRetornados("0");
    setNovos("0");
    setNovoTotalManual(null);
    setPgEnvase([{ forma: "PIX", valor: 0 }]);
    setPgPerda([{ forma: "PIX", valor: 0 }]);
    setPgNovos([{ forma: "PIX", valor: 0 }]);
    setNovosComo("vazio");
    setValorBonus(VALOR_AGUA_PADRAO);
    setFaltando("0");
    setFaltandoPago(true);
    setEntreguesManual(null);
    setAba("carga");
  };

  const confirmar = async () => {
    if (!id) {
      toast.error("Selecione um produto.");
      return;
    }
    if (avulsa && nQuebra === 0 && nNovos === 0) {
      toast.error("Informe a quantidade da carga, uma avaria ou uma compra de vasilhames.");
      return;
    }
    if (recebidos < 0) {
      toast.error("Avarias + retornos + faltantes não podem exceder a quantidade da carga.");
      return;
    }
    if (
      (valorFinal > 0 && !partesOk(pgEnvase, valorFinal)) ||
      (nQuebra > 0 && perdaTotal > 0 && !partesOk(pgPerda, perdaTotal)) ||
      (nNovos > 0 && totalNovos > 0 && !partesOk(pgNovos, totalNovos))
    ) {
      toast.error("A soma das formas de pagamento precisa ser igual ao valor total.");
      return;
    }
    setSalvando(true);
    try {
      await registrarChegadaCarga({
        produtoId: id,
        enviados,
        custoEnvase,
        forma,
        vencimento: prazo ? vencimento : undefined,
        avarias: lancadas.map((a) => ({
          qtd: a.n,
          motivo: a.motivo,
          valorPerda: a.total,
          ...(a.motivo === MOTIVO_COM_FUNCIONARIO && a.funcionario.trim() ? { funcionario: a.funcionario.trim() } : {}),
          ...(a.bonus > 0 ? { bonificacao: a.bonus } : {}),
          ...(a.motivo === MOTIVO_BOIA ? { aguaPaga: a.agua } : {}),
        })),
        valorBonificacao: valorBonus,
        faltando: nFaltando,
        faltandoPago,
        faltantesEntregues: nEntregues,
        formaPerda: pgPerda[0]?.forma ?? "PIX",
        retornados: nRetorno,
        data: hojeISO(),
        pagamentosEnvase: partesFinais(pgEnvase, valorFinal),
        pagamentosPerda: partesFinais(pgPerda, perdaTotal),
        novos: nNovos,
        valorNovos: totalNovos,
        pagamentosNovos: partesFinais(pgNovos, totalNovos),
        novosComo,
      });
      toast.success(
        avulsa
          ? "Lançamento registrado sem entrada de carga."
          : `Carga registrada: ${recebidos} cheio(s) no estoque · ${brl(valorFinal)} de envase lançado.`,
      );
      resetar();
      setAberto(false);
    } finally {
      setSalvando(false);
    }
  };

  const classeAba = "shrink-0";
  const classePainel = "mt-0 grid gap-4 sm:grid-cols-2";

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent data-mobile-fullscreen="" className="flex max-h-[92vh] w-[95vw] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <DialogTitle>Registrar Chegada da Carga</DialogTitle>
          <DialogDescription>
            Entrada dos cheios, compra de vasilhames, avarias, vazios retornados e pagamentos em um só lugar.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <Tabs value={aba} onValueChange={setAba} className="flex min-h-0 min-w-0 flex-1 flex-col gap-0">
            <TabsList data-abas-rolagem="" className="mx-6 mt-4 flex h-auto shrink-0 flex-nowrap justify-start gap-1 overflow-x-auto scroll-smooth p-1 md:flex-wrap">
              <TabsTrigger value="carga" className={classeAba}>Carga e Pagamento</TabsTrigger>
              <TabsTrigger value="novos" className={classeAba}>Vasilhames Novos<SeloAba n={nNovos} /></TabsTrigger>
              <TabsTrigger value="avarias" className={classeAba}>Avarias<SeloAba n={nQuebra} /></TabsTrigger>
              <TabsTrigger value="retorno" className={classeAba}>Retorno de Vazios<SeloAba n={nRetorno} /></TabsTrigger>
            </TabsList>

            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-6">
              <TabsContent value="carga" className={classePainel}>
                <Campo label="Produto" className="sm:col-span-2">
                  <Select value={id} onValueChange={setId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o produto" />
                    </SelectTrigger>
                    <SelectContent>
                      {vasilhames.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Campo>
                <Campo label="Quantidade da carga enviada" htmlFor="qtdChegada" dica="Use 0 para registrar só avaria avulsa ou compra.">
                  <Input id="qtdChegada" type="number" min={0} value={quantidadeCarga} onChange={(e) => setQtd(e.target.value)} />
                </Campo>
                {!avulsa && (
                  <>
                    <Campo label="Custo de envase por unidade (R$)">
                      <InputMoeda valor={custoEnvase} onValor={setCustoEnvase} />
                    </Campo>
                    <Campo
                      label="Cheios faltando (ficaram com o frete)"
                      htmlFor="qtdFaltando"
                      dica="Não entram no estoque agora; ficam pendentes até o frete trazer."
                    >
                      <Input id="qtdFaltando" type="number" min={0} value={faltando} onChange={(e) => setFaltando(e.target.value)} />
                    </Campo>
                    {nFaltando > 0 && (
                      <Campo label="Pagamento dos faltantes">
                        <Select value={faltandoPago ? "pago" : "depois"} onValueChange={(v) => setFaltandoPago(v === "pago")}>
                          <SelectTrigger aria-label="Pagamento dos faltantes">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pago">Pago junto com esta carga</SelectItem>
                            <SelectItem value="depois">Pagar só quando chegarem</SelectItem>
                          </SelectContent>
                        </Select>
                      </Campo>
                    )}
                    {pendentesPagos > 0 && (
                      <Campo
                        label="Faltantes já pagos entregues agora"
                        htmlFor="qtdEntregues"
                        dica={`${pendentesPagos} cheio(s) já pago(s) ainda com o frete. Os entregues entram no estoque sem cobrar de novo.`}
                        className="sm:col-span-2"
                      >
                        <Input id="qtdEntregues" type="number" min={0} max={pendentesPagos} value={entreguesManual ?? String(nEntregues)} onChange={(e) => setEntreguesManual(e.target.value)} />
                      </Campo>
                    )}
                    <PagamentoMisto label={`Pagamento do envase (${brl(valorFinal)})`} total={valorFinal} partes={pgEnvase} onChange={setPgEnvase} />
                    {prazo && (
                      <Campo label="Vencimento do boleto" htmlFor="vencEnvase">
                        <Input id="vencEnvase" type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
                      </Campo>
                    )}
                  </>
                )}
                {avulsa && (
                  <p className="self-end text-xs text-muted-foreground">
                    Sem carga: serão lançadas apenas a avaria e/ou a compra de vasilhames.
                  </p>
                )}
              </TabsContent>

              <TabsContent value="novos" className={classePainel}>
                <p className="text-sm font-semibold sm:col-span-2">Compra de vasilhames novos (opcional)</p>
                <Campo label="Quantidade de vasilhames novos" htmlFor="qtdNovos">
                  <Input
                    id="qtdNovos"
                    type="number"
                    min={0}
                    value={novos}
                    onChange={(e) => {
                      setNovos(e.target.value);
                      setNovoTotalManual(null);
                    }}
                  />
                </Campo>
                <Campo label="Valor unitário (R$)">
                  <InputMoeda
                    valor={novoUnit}
                    onValor={(n) => {
                      setNovoUnit(n);
                      setNovoTotalManual(null);
                    }}
                  />
                </Campo>
                <Campo label="Valor total (R$)" dica="Calculado automaticamente (editável).">
                  <InputMoeda valor={totalNovos} onValor={setNovoTotalManual} />
                </Campo>
                <Campo label="Entram no estoque como" dica="Cheio: prontos para vender. Vazio: aguardando envase.">
                  <Select value={novosComo} onValueChange={(v) => setNovosComo(v as "cheio" | "vazio")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="vazio">Vazio (aguardando envase)</SelectItem>
                      <SelectItem value="cheio">Cheio (pronto para venda)</SelectItem>
                    </SelectContent>
                  </Select>
                </Campo>
                {nNovos > 0 && (
                  <PagamentoMisto label="Pagamento dos vasilhames novos" total={totalNovos} partes={pgNovos} onChange={setPgNovos} semPrazo />
                )}
              </TabsContent>

              <TabsContent value="avarias" className="mt-0 grid gap-4">
                <p className="text-sm font-semibold">
                  {avulsa ? "Avaria / Quebra avulsa (sem carga)" : "Avaria / Quebra na carga (opcional)"}
                </p>
                {avarias.map((a, i) => (
                  <div
                    key={a.chave}
                    data-testid="linha-avaria"
                    className="grid gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 sm:grid-cols-2"
                  >
                    <div className="flex items-center justify-between gap-2 sm:col-span-2">
                      <p className="text-sm font-medium">Avaria {i + 1}</p>
                      {linhas.length > 1 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Remover avaria ${i + 1}`}
                          onClick={() => setLinhas((atual) => atual.filter((l) => l.chave !== a.chave))}
                        >
                          Remover
                        </Button>
                      )}
                    </div>
                    <Campo label="Garrafões quebrados" htmlFor={`qtdQuebra-${a.chave}`}>
                      <Input
                        id={`qtdQuebra-${a.chave}`}
                        type="number"
                        min={0}
                        value={a.qtd}
                        onChange={(e) => setLinha(a.chave, { qtd: e.target.value, totalManual: null, bonusManual: null })}
                      />
                    </Campo>
                    <Campo label="Motivo da avaria">
                      <Select value={a.motivo} onValueChange={(v) => setLinha(a.chave, { motivo: v as MotivoAvaria, unit: perdaDe(v as MotivoAvaria), totalManual: null, bonusManual: null })}>
                        <SelectTrigger aria-label={`Motivo da avaria ${i + 1}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {MOTIVOS_AVARIA.map((m) => (
                            <SelectItem key={m} value={m}>
                              {m}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Campo>
                    <Campo label="Valor da perda por unidade (R$)" dica={a.motivo === MOTIVO_BOIA ? "Só o garrafão: a água da boia entra no pagamento da carga (editável)." : IMPACTO_AVARIA[a.motivo] === "carga" ? "Só o garrafão: a água não é paga (editável)." : "Garrafão + água já paga (editável)."}>
                      <InputMoeda valor={a.unit} onValor={(n) => setLinha(a.chave, { unit: n, totalManual: null })} />
                    </Campo>
                    <Campo label="Valor total da perda (R$)" dica="Calculado automaticamente (editável).">
                      <InputMoeda valor={a.total} onValor={(n) => setLinha(a.chave, { totalManual: n })} />
                    </Campo>
                    {a.motivo === MOTIVO_COM_FUNCIONARIO && (
                      <Campo label="Funcionário responsável" htmlFor={`funcionario-${a.chave}`} dica="Opcional." className="sm:col-span-2">
                        <Input
                          id={`funcionario-${a.chave}`}
                          maxLength={80}
                          value={a.funcionario}
                          onChange={(e) => setLinha(a.chave, { funcionario: e.target.value })}
                        />
                      </Campo>
                    )}
                    {a.motivo === MOTIVO_BOIA && (
                      <Campo
                        label="Valor da água paga à fonte por boia (R$)"
                        dica={avulsa ? "Sem carga não há pagamento à fonte." : `Somado ao pagamento da carga: ${brl(r2(a.n * Math.min(custoEnvase, a.agua)))}.`}
                        className="sm:col-span-2"
                      >
                        <InputMoeda valor={a.agua} onValor={(n) => setLinha(a.chave, { agua: n })} />
                      </Campo>
                    )}
                    {a.motivo === "Quebra na Fonte" && (
                      <Campo label="Desconto por água bonificada (R$)" dica="Descontado do pagamento da carga (editável).">
                        <InputMoeda valor={valorBonus} onValor={setValorBonus} />
                      </Campo>
                    )}
                    {a.motivo === "Quebra na Fonte" && (
                      <Campo
                        label="Bonificação da fonte (águas/envases)"
                        htmlFor={`bonus-${a.chave}`}
                        dica={`${BONIFICACAO_POR_QUEBRA_NA_FONTE} por garrafão quebrado na fonte (editável).`}
                      >
                        <Input
                          id={`bonus-${a.chave}`}
                          type="number"
                          min={0}
                          value={a.bonusTexto}
                          onChange={(e) => setLinha(a.chave, { bonusManual: e.target.value })}
                        />
                      </Campo>
                    )}
                  </div>
                ))}
                <div>
                  <Button variant="outline" size="sm" onClick={() => setLinhas((atual) => [...atual, novaLinhaAvaria(perdaPadrao)])}>
                    + Adicionar outra avaria
                  </Button>
                </div>
                {nQuebra > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <PagamentoMisto label={`Pagamento da avaria (${brl(perdaTotal)})`} total={perdaTotal} partes={pgPerda} onChange={setPgPerda} semPrazo />
                  </div>
                )}
              </TabsContent>

              <TabsContent value="retorno" className={classePainel}>
                <p className="text-sm font-semibold sm:col-span-2">Retorno de vazios (voltaram sem envasar)</p>
                {avulsa ? (
                  <p className="text-sm text-muted-foreground sm:col-span-2">
                    Informe a quantidade da carga enviada para lançar vazios retornados.
                  </p>
                ) : (
                  <>
                    <Campo label="Garrafões vazios retornados" htmlFor="qtdRetorno">
                      <Input id="qtdRetorno" type="number" min={0} value={retornados} onChange={(e) => setRetornados(e.target.value)} />
                    </Campo>
                    <div className="grid gap-1 rounded-lg border border-border bg-muted/40 p-3 text-sm">
                      <p className="font-medium">Impacto no depósito</p>
                      <LinhaResumo rotulo="Vazios que voltam ao depósito" valor={sinal(nRetorno)} />
                      <LinhaResumo rotulo="Abatimento no envase" valor={brl(abatRetorno)} />
                      <LinhaResumo rotulo="Cheios que entram" valor={String(Math.max(0, recebidos))} />
                    </div>
                  </>
                )}
              </TabsContent>
            </div>
          </Tabs>

          <aside
            aria-label="Resumo da Carga"
            className="grid shrink-0 content-start gap-1 border-t border-border bg-primary/5 px-4 py-3 text-sm sm:px-6 lg:w-80 lg:gap-1.5 lg:overflow-y-auto lg:border-l lg:border-t-0 lg:py-4"
          >
            <p className="font-semibold max-lg:hidden">Resumo da Carga</p>
            {!avulsa && (
              <>
                <LinhaResumo className="max-lg:hidden" rotulo={`Valor total do envase (${enviados} un.)`} valor={brl(totalEnvase)} />
                <LinhaResumo className="text-destructive max-lg:hidden" rotulo={`− Abatimento por avaria (${quebraCarga} un.)`} valor={brl(abatAvaria)} />
                <LinhaResumo className="text-destructive max-lg:hidden" rotulo={`− Abatimento por retorno (${nRetorno} un.)`} valor={brl(abatRetorno)} />
                {abatFaltando > 0 && <LinhaResumo className="text-destructive max-lg:hidden" rotulo={`− Faltantes a pagar na entrega (${nFaltando} un.)`} valor={brl(abatFaltando)} />}
                {abatEntregues > 0 && <LinhaResumo className="text-destructive max-lg:hidden" rotulo={`− Faltantes já pagos (${nEntregues} un.)`} valor={brl(abatEntregues)} />}
                {aguaBoia > 0 && <LinhaResumo className="max-lg:hidden" rotulo={`+ Água das boias (${nBoia} un.)`} valor={brl(aguaBoia)} />}
                {abatBonificacao > 0 && <LinhaResumo className="text-destructive max-lg:hidden" rotulo={`− Bonificação da fonte (${bonusTotal} águas)`} valor={brl(abatBonificacao)} />}
                <LinhaResumo className="font-semibold lg:mt-1 lg:border-t lg:border-border lg:pt-2" rotulo="Valor final a pagar à fonte" valor={brl(valorFinal)} />
              </>
            )}
            {nNovos > 0 && <LinhaResumo rotulo={`Compra de vasilhames novos (${nNovos} un.)`} valor={brl(totalNovos)} />}
            {nQuebra > 0 && <LinhaResumo rotulo={`Perda por avaria (${nQuebra} un.)`} valor={brl(perdaTotal)} />}
            {bonusTotal > 0 && (
              <p data-testid="bonificacao-total" className="rounded-md border border-primary/40 bg-primary/10 px-2 py-1 font-semibold text-primary">
                Bonificação da fonte: {bonusTotal} água(s){avulsa ? "" : ` · desconto de ${brl(abatBonificacao)}`}
              </p>
            )}
            {recebidos >= 0 ? (
              <div className="flex justify-around gap-2 pt-1 text-center text-xs lg:mt-1 lg:border-t lg:border-border lg:pt-2">
                <div><p className="text-muted-foreground">Cheios</p><p className="text-sm font-semibold tabular-nums">{sinal(deltaCheio)}</p></div>
                <div><p className="text-muted-foreground">Vazios</p><p className="text-sm font-semibold tabular-nums">{sinal(deltaVazio)}</p></div>
                <div><p className="text-muted-foreground">Patrimônio</p><p className="text-sm font-semibold tabular-nums">{sinal(deltaPatrimonio)}</p></div>
              </div>
            ) : (
              <p className="text-xs font-medium text-destructive">Avarias + retornos + faltantes excedem a quantidade da carga.</p>
            )}
            {nFaltando > 0 && (
              <p data-testid="faltando-resumo" className="text-xs font-medium text-amber-700 dark:text-amber-400">
                {nFaltando} cheio(s) com o frete: {faltandoPago ? "já pagos, entram depois sem nova cobrança." : "serão pagos na entrega."}
              </p>
            )}
            {quebraCheio > 0 && (
              <p className="text-xs text-muted-foreground max-lg:hidden">
                Inclui baixa de {quebraCheio} cheio(s) do depósito por quebra interna ou de funcionário.
              </p>
            )}
          </aside>
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-background px-6 py-4">
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={salvando || recebidos < 0}>
            {salvando ? "Salvando..." : "Confirmar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
