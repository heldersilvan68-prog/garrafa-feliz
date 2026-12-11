import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDialogControlado, type DialogControlado } from "@/hooks/use-dialog-controlado";
import { ProdutoFoto } from "@/components/produto-foto";
import { Minus, Plus, Trash2 } from "lucide-react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useEstoque } from "@/context/estoque";
import { usePedidos } from "@/context/pedidos";
import { useEntregadores } from "@/context/entregadores";
import { brl } from "@/lib/erp";
import {
  FORMAS_PAGAMENTO,
  parcelasDe,
  valorEmAberto,
  type FormaPagamento,
  type ItemPedido,
  type Pedido,
  totalItemPedido,
} from "@/lib/pedidos";
import { useClientes } from "@/context/clientes";
import { saldoVasilhamesPedido } from "@/lib/vasilhames";
import { expandirComposicao } from "@/lib/erp";
import { ajustarPagamentosVale, quantidadeValesResgatados } from "@/lib/vales";
import { calcularCmvItem } from "@/lib/sub-loja";

type Parcela = { forma: FormaPagamento; valor: string };

export function EditarPedidoDialog({
  pedido,
  children,
  ...controle
}: {
  pedido: Pedido;
  children?: ReactNode;
} & DialogControlado) {
  const { produtos, atualizarVendaEstoque } = useEstoque();
  const { atualizar, pedidos } = usePedidos();
  const { clientes, definirDivida, ajustarCredito, ajustarVasilhames, ajustarVales } = useClientes();
  const { opcoes } = useEntregadores();

  const [aberto, setAberto] = useDialogControlado(controle);
  const [salvando, setSalvando] = useState(false);
  const [carrinho, setCarrinho] = useState<Record<string, number>>({});
  const [precos, setPrecos] = useState<Record<string, string>>({});
  const [endereco, setEndereco] = useState(pedido.enderecoEntrega);
  const [parcelas, setParcelas] = useState<Parcela[]>([]);
  const [trocoPara, setTrocoPara] = useState(pedido.trocoPara ? String(pedido.trocoPara) : "");
  const [vazios, setVazios] = useState(String(pedido.vaziosRecolhidos));
  const [entregador, setEntregador] = useState(pedido.entregador);
  const [lancarCredito, setLancarCredito] = useState(false);
  // Desconto/crédito aplicado na venda original: preservado para o crédito do
  // cliente não virar entrada fictícia de caixa ao editar o pedido.
  const [desconto, setDesconto] = useState(pedido.desconto);
  // Recálculo dinâmico: total anterior para aplicar a diferença na 1ª forma,
  // e flag de ajuste manual dos vazios (para não sobrescrever o usuário).
  const ultimoTotal = useRef<number | null>(null);
  const vaziosManual = useRef(false);

  const opcoesEntregador = [...new Set([...opcoes, pedido.entregador].filter(Boolean))];

  useEffect(() => {
    if (!aberto) return;
    setCarrinho(Object.fromEntries(pedido.itens.map((i) => [i.produtoId, i.qtd])));
    setPrecos(Object.fromEntries(pedido.itens.map((i) => [i.produtoId, String(i.precoUnit)])));
    setEndereco(pedido.enderecoEntrega);
    setParcelas(
      parcelasDe(pedido).map((x) => ({ forma: x.forma, valor: String(x.valor || "") })),
    );
    setTrocoPara(pedido.trocoPara ? String(pedido.trocoPara) : "");
    setVazios(String(pedido.vaziosRecolhidos));
    setEntregador(pedido.entregador);
    setLancarCredito(
      parcelasDe(pedido).reduce((s, x) => s + x.valor, 0) - pedido.total > 0.009,
    );
    setDesconto(pedido.desconto);
    ultimoTotal.current = null;
    vaziosManual.current = false;
  }, [aberto, pedido]);

  const itens: ItemPedido[] = produtos
    .filter((p) => (carrinho[p.id] ?? 0) > 0)
    .map((p) => {
      const original = pedido.itens.find((i) => i.produtoId === p.id);
      const qtd = carrinho[p.id] ?? 0;
      const precoUnit = Math.max(0, Number(precos[p.id] ?? p.precoVenda) || 0);
      const embalagemInalterada =
        original?.embalagem === "fardo" &&
        original.qtd === qtd &&
        Math.abs(original.precoUnit - precoUnit) < 0.000001;
      // Linhas de modalidade mantêm nome, preço e composição originais.
      const deModalidade = (original?.composicao?.length ?? 0) > 0;
      return {
        produtoId: p.id,
        nome: deModalidade ? original!.nome : p.nome,
        qtd,
        precoUnit: deModalidade ? original!.precoUnit : precoUnit,
        embalagem: embalagemInalterada ? original.embalagem : "un",
        quantidadeEmbalagens: embalagemInalterada
          ? original.quantidadeEmbalagens
          : undefined,
        precoEmbalagem: embalagemInalterada ? original.precoEmbalagem : undefined,
        rotuloEmbalagem: embalagemInalterada ? original.rotuloEmbalagem : undefined,
        retornavel: deModalidade ? original!.retornavel : p.retornavel,
        modo: original?.modo ?? "refil",
        composicao: original?.composicao,
        subLoja: original?.subLoja ?? p.subLoja ?? false,
      } satisfies ItemPedido;
    })
    .map((item) => ({ ...item, cmv: calcularCmvItem(item, produtos) }));


  const bruto = itens.reduce((s, i) => s + totalItemPedido(i), 0);
  const descontoAplicado = Math.min(Math.max(0, desconto), bruto);
  const total = Math.round((bruto - descontoAplicado) * 100) / 100;
  const pagamentosEfetivos = ajustarPagamentosVale(total, parcelas.map((x) => ({ forma: x.forma, valor: Number(x.valor) || 0 })));
  const valesResgatados = quantidadeValesResgatados(itens, pagamentosEfetivos);
  const pago = Math.round(pagamentosEfetivos.reduce((s, x) => s + x.valor, 0) * 100) / 100;
  const restante = Math.round((total - pago) * 100) / 100;
  const valorFiado =
    Math.round(
      parcelas
        .filter((x) => x.forma === "Fiado")
        .reduce((s, x) => s + (Number(x.valor) || 0), 0) * 100,
    ) / 100;
  const excedente = restante < -0.009 ? Math.abs(restante) : 0;
  // Excedente já creditado em edições anteriores deste pedido (evita crédito em dobro).
  const excedenteAnterior = Math.max(
    0,
    Math.round((parcelasDe(pedido).reduce((s, x) => s + x.valor, 0) - pedido.total) * 100) / 100,
  );
  // Galões retornáveis (modo refil) no pedido — base para os vazios recolhidos.
  const retornaveisQtd = itens
    .filter((i) => i.retornavel && i.modo === "refil")
    .reduce((s, i) => s + i.qtd, 0);

  // Recálculo automático: ao mudar o total (botões +/- ou preço), a diferença
  // é aplicada na 1ª forma de pagamento; com uma única forma, ela iguala o total.
  useEffect(() => {
    if (!aberto) return;
    if (ultimoTotal.current === null) {
      ultimoTotal.current = total;
      return;
    }
    const diff = Math.round((total - ultimoTotal.current) * 100) / 100;
    ultimoTotal.current = total;
    if (Math.abs(diff) < 0.009) return;
    setParcelas((ps) => {
      if (ps.length === 0) return ps;
      if (ps.length === 1) return [{ ...ps[0], valor: total.toFixed(2) }];
      const primeiro = Math.round(((Number(ps[0].valor) || 0) + diff) * 100) / 100;
      return ps.map((y, i) => (i === 0 ? { ...y, valor: Math.max(0, primeiro).toFixed(2) } : y));
    });
  }, [aberto, total]);

  // Vazios recolhidos acompanham a soma de retornáveis, salvo ajuste manual.
  useEffect(() => {
    if (!aberto || vaziosManual.current) return;
    setVazios(String(retornaveisQtd));
  }, [aberto, retornaveisQtd]);

  const dinheiroInformado = parcelas.some((x) => x.forma === "Dinheiro");
  const formaPrincipal =
    [...pagamentosEfetivos]
      .filter((x) => (Number(x.valor) || 0) > 0)
      .sort((a, b) => (Number(b.valor) || 0) - (Number(a.valor) || 0))[0]?.forma ??
    parcelas[0]?.forma ??
    pedido.pagamento;

  const mudar = (id: string, delta: number) =>
    setCarrinho((c) => {
      const n = Math.max(0, (c[id] ?? 0) + delta);
      const next = { ...c };
      if (n === 0) delete next[id];
      else next[id] = n;
      return next;
    });

  const salvar = async () => {
    if (salvando) return;
    if (itens.length === 0) {
      toast.error("O pedido precisa ter pelo menos um produto.");
      return;
    }
    if (excedente > 0 && lancarCredito && !pedido.clienteId) {
      toast.error("Crédito exige um cliente cadastrado no pedido.");
      return;
    }
    if (excedente > 0 && lancarCredito && excedente > pago - valorFiado + 0.009) {
      toast.error("O excedente não pode vir de parcela em fiado.");
      return;
    }
    if (restante > 0.009 || (excedente > 0 && !lancarCredito)) {
      toast.error(
        restante > 0
          ? `Falta distribuir ${brl(restante)} entre as formas de pagamento.`
          : `Total pago excede o pedido em ${brl(Math.abs(restante))}.`,
      );
      return;
    }
    const saldoVales = clientes.find((c) => c.id === pedido.clienteId)?.valesSaldo ?? 0;
    if (valesResgatados > saldoVales + (pedido.valesResgatados ?? 0)) {
      toast.error("Saldo de vales insuficiente para esta alteração.");
      return;
    }
    if (valesResgatados > 0 && !pedido.clienteId) {
      toast.error("Vales exigem um cliente cadastrado.");
      return;
    }
    setSalvando(true);
    try {
    await atualizar(pedido.id, {
      itens,
      total,
      desconto: descontoAplicado,
      enderecoEntrega: endereco.trim() || pedido.enderecoEntrega,
      pagamento: formaPrincipal,
      pago: valorFiado <= 0,
      valorFiado,
      pagamentos: pagamentosEfetivos.filter((x) => x.valor > 0),
      valesResgatados,
      trocoPara: dinheiroInformado ? Number(trocoPara) || undefined : undefined,
      vaziosRecolhidos: Math.max(0, Number(vazios) || 0),
      entregador,
    });

    await atualizarVendaEstoque(
      itens.filter((i) => i.produtoId),
      Math.max(0, Number(vazios) || 0),
      pedido.itens.filter((i) => i.produtoId),
      { pedidoId: pedido.id, ...(pedido.clienteId ? { clienteId: pedido.clienteId } : {}), numeroPedido: pedido.numero },
    );

    // Sincroniza o "Devido total" do cliente com os fiados que continuam em aberto.
    if (pedido.clienteId) {
      const deltaVales = (pedido.valesResgatados ?? 0) - valesResgatados;
      if (deltaVales !== 0) await ajustarVales(pedido.clienteId, deltaVales);
      // Recalcula os cascos na rua: estorna o saldo antigo do pedido e aplica o novo.
      const saldoAntigo = saldoVasilhamesPedido(
        expandirComposicao(pedido.itens, produtos),
        pedido.vaziosRecolhidos,
      );
      const saldoNovo = saldoVasilhamesPedido(
        expandirComposicao(itens, produtos),
        Math.max(0, Number(vazios) || 0),
      );
      const deltaCascos = saldoNovo - saldoAntigo;
      if (deltaCascos !== 0) void ajustarVasilhames(pedido.clienteId, deltaCascos);
      const outros = pedidos
        .filter((p) => p.clienteId === pedido.clienteId && p.id !== pedido.id)
        .reduce((s, p) => s + valorEmAberto(p), 0);
      definirDivida(pedido.clienteId, outros + valorFiado);
      // Troco lançado como crédito: só a diferença em relação ao já creditado antes.
      const novoExcedente = excedente > 0 && lancarCredito ? excedente : 0;
      const delta = Math.round((novoExcedente - excedenteAnterior) * 100) / 100;
      if (Math.abs(delta) > 0.009) {
        void ajustarCredito(pedido.clienteId, delta);
        if (delta > 0) toast.success(`${brl(delta)} lançado como crédito para ${pedido.clienteNome}`);
      }
    }

    toast.success(`Pedido #${pedido.numero} atualizado — ${brl(total)}`);
    setAberto(false);
    } catch {
      toast.error("Não foi possível concluir a alteração do pedido e dos vales.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent className="max-h-[92vh] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Editar pedido #{pedido.numero}</DialogTitle>
          <DialogDescription>
            Ajuste itens, pagamento e entrega antes de finalizar — {pedido.clienteNome}.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh] pr-3">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor={`edit-end-${pedido.id}`}>Endereço de entrega</Label>
              <Input
                id={`edit-end-${pedido.id}`}
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label>Itens</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {produtos.map((p) => {
                  const q = carrinho[p.id] ?? 0;
                  return (
                    <div
                      key={p.id}
                      className="flex flex-col gap-2 rounded-lg border border-border p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <ProdutoFoto url={p.imagemUrl} nome={p.nome} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{p.nome}</p>
                            <p className="text-xs text-muted-foreground">{brl(p.precoVenda)}</p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="size-8"
                            onClick={() => mudar(p.id, -1)}
                            aria-label={`Remover ${p.nome}`}
                          >
                            <Minus className="size-4" />
                          </Button>
                          <span className="w-7 text-center text-sm font-semibold tabular-nums">
                            {q}
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="size-8"
                            onClick={() => mudar(p.id, 1)}
                            aria-label={`Adicionar ${p.nome}`}
                          >
                            <Plus className="size-4" />
                          </Button>
                        </div>
                      </div>
                      {q > 0 && (
                        <div className="flex items-center gap-2">
                          <Label
                            htmlFor={`edit-preco-${pedido.id}-${p.id}`}
                            className="shrink-0 text-xs text-muted-foreground"
                          >
                            Preço unit.
                          </Label>
                          <Input
                            id={`edit-preco-${pedido.id}-${p.id}`}
                            type="number"
                            min="0"
                            step="0.01"
                            className="h-8 w-24"
                            value={precos[p.id] ?? String(p.precoVenda)}
                            onChange={(e) => setPrecos((s) => ({ ...s, [p.id]: e.target.value }))}
                          />
                          <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                            = {brl(q * (Number(precos[p.id] ?? p.precoVenda) || 0))}
                          </span>
                        </div>
                      )}
                    </div>
                  );

                })}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <Label>Formas de pagamento</Label>
              {parcelas.map((x, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Select
                    value={x.forma}
                    onValueChange={(v) =>
                      setParcelas((ps) =>
                        ps.map((y, i) => (i === idx ? { ...y, forma: v as FormaPagamento } : y)),
                      )
                    }
                  >
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FORMAS_PAGAMENTO.map((f) => (
                        <SelectItem key={f} value={f}>
                          {f}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0,00"
                    className="w-32"
                    value={x.forma === "Vale" ? String(pagamentosEfetivos[idx]?.valor ?? 0) : x.valor}
                    onChange={(e) =>
                      setParcelas((ps) =>
                        ps.map((y, i) => (i === idx ? { ...y, valor: e.target.value } : y)),
                      )
                    }
                  />
                  {parcelas.length > 1 && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      aria-label="Remover forma de pagamento"
                      onClick={() => setParcelas((ps) => ps.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setParcelas((ps) => [
                      ...ps,
                      { forma: "Dinheiro", valor: restante > 0 ? String(restante) : "" },
                    ])
                  }
                >
                  <Plus className="size-4" />
                  Adicionar forma
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setParcelas((ps) =>
                      ps.length === 0
                        ? [{ forma: pedido.pagamento, valor: String(total) }]
                        : ps.map((y, i) => (i === 0 ? { ...y, valor: String(total) } : { ...y, valor: "" })),
                    )
                  }
                >
                  Lançar total na 1ª forma
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-muted/30 p-3 text-sm">
                <span className="text-muted-foreground">
                  Total do pedido: <strong className="tabular-nums text-foreground">{brl(total)}</strong>
                </span>
                {descontoAplicado > 0 && (
                  <span className="text-muted-foreground">
                    Desconto/crédito:{" "}
                    <strong className="tabular-nums text-success">− {brl(descontoAplicado)}</strong>
                  </span>
                )}
                <span className="text-muted-foreground">
                  Total pago: <strong className="tabular-nums text-foreground">{brl(pago)}</strong>
                </span>
                <span
                  className={
                    Math.abs(restante) < 0.01
                      ? "font-medium text-success"
                      : "font-medium text-destructive"
                  }
                >
                  Saldo restante: <span className="tabular-nums">{brl(restante)}</span>
                </span>
              </div>
              {excedente > 0 && (
                <label className="flex items-start gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm">
                  <Checkbox
                    checked={lancarCredito}
                    onCheckedChange={(v) => setLancarCredito(v === true)}
                    disabled={!pedido.clienteId}
                    className="mt-0.5"
                  />
                  <span>
                    Lançar valor excedente (troco) de <strong>{brl(excedente)}</strong> como crédito
                    no saldo do cliente
                    {!pedido.clienteId && (
                      <span className="block text-xs text-muted-foreground">
                        Disponível apenas para pedidos com cliente cadastrado.
                      </span>
                    )}
                  </span>
                </label>
              )}
            </div>

            {dinheiroInformado && (
              <div className="flex flex-col gap-2">
                <Label htmlFor={`edit-troco-${pedido.id}`}>Troco para R$</Label>
                <Input
                  id={`edit-troco-${pedido.id}`}
                  type="number"
                  min={0}
                  step="0.01"
                  value={trocoPara}
                  onChange={(e) => setTrocoPara(e.target.value)}
                  placeholder="0,00"
                />
                <p className="text-xs text-muted-foreground">
                  Troco a devolver:{" "}
                  <strong>{brl(Math.max(0, (Number(trocoPara) || 0) - total))}</strong>
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor={`edit-vazios-${pedido.id}`}>Galões vazios recolhidos</Label>
                <Input
                  id={`edit-vazios-${pedido.id}`}
                  type="number"
                  min={0}
                  value={vazios}
                  onChange={(e) => {
                    vaziosManual.current = true;
                    setVazios(e.target.value);
                  }}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label>Entregador</Label>
                <Select value={entregador} onValueChange={setEntregador}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {opcoesEntregador.map((e) => (
                      <SelectItem key={e} value={e}>
                        {e}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Separator />
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Novo total</span>
              <span className="text-xl font-semibold tabular-nums">{brl(total)}</span>
            </div>
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={salvando}>{salvando ? "Salvando…" : "Salvar alterações"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
