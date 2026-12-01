import { useState, type ReactNode } from "react";
import { useDialogControlado, type DialogControlado } from "@/hooks/use-dialog-controlado";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useCaixa } from "@/context/caixa";
import { useClientes } from "@/context/clientes";
import { usePedidos } from "@/context/pedidos";
import { brl } from "@/lib/erp";
import {
  FORMAS_RECEBIMENTO,
  fiadoEmAberto,
  valorEmAberto,
  type FormaPagamento,
  type Pedido,
} from "@/lib/pedidos";


import { hojeISO } from "@/lib/caixa";
import { isoLocal } from "@/lib/periodo";

/** Venda emitida hoje (fuso da Bahia): baixa converte a forma de pagamento. */
const ehDeHoje = (p: Pedido) => isoLocal(p.criadoEm) === hojeISO();

type Props = DialogControlado & {
  children?: ReactNode;
  /** Baixa de um pedido fiado específico. */
  pedido?: Pedido;
  /** Baixa de valor avulso do saldo do cliente. */
  cliente?: { id: string; nome: string };
  saldo?: number;
  onConcluido?: () => void;
};

export function BaixaFiadoDialog({ children, pedido, cliente, saldo, onConcluido, ...controle }: Props) {
  const { darBaixa, pedidos } = usePedidos();
  const { registrarMovimento, caixaAberto, caixas } = useCaixa();
  const [enviando, setEnviando] = useState(false);
  const { ajustarDivida, definirDivida } = useClientes();

  const totalPedido = pedido ? (pedido.valorFiado > 0 ? pedido.valorFiado : pedido.total) : 0;
  const valorPadrao = pedido ? totalPedido : Math.max(0, saldo ?? 0);
  const [aberto, setAberto] = useDialogControlado(controle);
  const [forma, setForma] = useState<FormaPagamento>("PIX");
  const nome = pedido?.clienteNome ?? cliente?.nome ?? "cliente";

  // Estado atual do pedido (evita usar uma cópia desatualizada).
  const pedidoAtual = pedido ? (pedidos.find((p) => p.id === pedido.id) ?? pedido) : undefined;
  // Baixas parciais já lançadas no caixa para este pedido.
  const jaRecebido = pedido
    ? caixas
        .flatMap((c) => c.movimentos)
        .filter((m) => m.motivo.startsWith(`Baixa fiado pedido #${pedido.numero} `))
        .reduce((s, m) => s + m.valor, 0)
    : 0;
  const quitado = !!pedidoAtual && (!fiadoEmAberto(pedidoAtual) || jaRecebido >= totalPedido - 0.009);
  const restantePedido = Math.max(0, Math.round((totalPedido - jaRecebido) * 100) / 100);
  const [valor, setValor] = useState(String((pedido ? restantePedido : valorPadrao).toFixed(2)));
  const valorNum = Number(valor.replace(",", ".")) || 0;

  const confirmar = () => {
    if (enviando) return;
    if (quitado) {
      toast.error("Este pedido já foi totalmente quitado. Não é possível lançar nova baixa.");
      return;
    }
    if (pedido && valorNum > restantePedido + 0.009) {
      toast.error(`Valor maior que o saldo em aberto do pedido (${brl(restantePedido)}).`);
      return;
    }
    if (valorNum <= 0) {
      toast.error("Informe um valor maior que zero.");
      return;
    }
    if (!caixaAberto) {
      toast.error("Abra o caixa para registrar recebimentos");
      return;
    }

    // Valor recebido de vendas feitas hoje: vira venda direta na forma escolhida,
    // sem lançamento de "recebimento" no extrato (evita contagem dupla).
    let valorMesmoDia = 0;

    if (pedido) {
      // Só encerra o pedido quando o valor recebido cobre o fiado em aberto.
      const quitou = valorNum + jaRecebido >= totalPedido - 0.009;
      const hoje = ehDeHoje(pedido);
      if (quitou) {
        darBaixa(pedido.id, forma, hoje);
        if (hoje) valorMesmoDia += totalPedido;
      }
      if (pedido.clienteId) {
        if (quitou) {
          // Recalcula o "Devido total" a partir dos fiados que continuam em aberto.
          const restante = pedidos
            .filter((p) => p.clienteId === pedido.clienteId && p.id !== pedido.id)
            .reduce((s, p) => s + valorEmAberto(p), 0);
          definirDivida(pedido.clienteId, restante);
        } else {
          ajustarDivida(pedido.clienteId, -valorNum);
        }
      }
    } else if (cliente) {
      // Quita os fiados mais antigos até esgotar o valor recebido e
      // recalcula o "Devido total" com o que sobrou em aberto.
      const abertos = pedidos
        .filter((p) => p.clienteId === cliente.id && fiadoEmAberto(p))
        .sort((a, b) => (a.criadoEm < b.criadoEm ? -1 : 1));
      const totalAberto = abertos.reduce((s, p) => s + valorEmAberto(p), 0);
      let resto = valorNum;
      for (const p of abertos) {
        const v = valorEmAberto(p);
        if (resto >= v - 0.009) {
          const hoje = ehDeHoje(p);
          darBaixa(p.id, forma, hoje);
          if (hoje) valorMesmoDia += v;
          resto -= v;
        } else break;
      }
      definirDivida(cliente.id, Math.max(0, Math.round((totalAberto - valorNum) * 100) / 100));
    }

    // Só fiados de dias anteriores entram no extrato como recebimento de dívida.
    const valorAntigo = Math.round((valorNum - valorMesmoDia) * 100) / 100;
    if (valorAntigo > 0.009) {
      registrarMovimento(
        forma === "Dinheiro" ? "suprimento" : "recebimento",
        valorAntigo,
        pedido
          ? `Baixa fiado pedido #${pedido.numero} — ${nome} (${forma})`
          : `Baixa fiado — ${nome} (${forma})`,
      );
    }

    setEnviando(true);
    setTimeout(() => setEnviando(false), 1500);
    toast.success(`${brl(valorNum)} recebido em ${forma} e lançado no caixa.`);
    setAberto(false);
    onConcluido?.();
  };


  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        if (o) setValor(String((pedido ? restantePedido : valorPadrao).toFixed(2)));
      }}
    >
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {pedido ? `Dar baixa — pedido #${pedido.numero}` : `Dar baixa — ${nome}`}
          </DialogTitle>
          <DialogDescription>
            Selecione a forma de pagamento efetivamente recebida. O valor entra no caixa e
            abate o saldo em aberto.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label>Valor recebido</Label>
            <Input
              inputMode="decimal"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="0,00"
            />
            <p className="text-xs text-muted-foreground">
              Saldo em aberto: {brl(pedido ? restantePedido : (saldo ?? 0))} — pagamentos parciais
              são permitidos.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Forma de pagamento recebida</Label>
            <RadioGroup
              value={forma}
              onValueChange={(v) => setForma(v as FormaPagamento)}
              className="grid grid-cols-2 gap-2"
            >
              {FORMAS_RECEBIMENTO.map((f) => (
                <Label
                  key={f}
                  htmlFor={`baixa-${pedido?.id ?? cliente?.id}-${f}`}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-3 text-sm font-medium has-[:checked]:border-primary has-[:checked]:bg-primary/5"
                >
                  <RadioGroupItem id={`baixa-${pedido?.id ?? cliente?.id}-${f}`} value={f} />
                  {f}
                </Label>
              ))}
            </RadioGroup>
          </div>

          {quitado && (
            <p className="text-xs font-medium text-destructive">
              Este pedido já foi totalmente quitado — nova baixa bloqueada.
            </p>
          )}
          {!caixaAberto && (
            <p className="text-xs font-medium text-destructive">
              Abra o caixa para registrar recebimentos.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setAberto(false)}>
            Voltar
          </Button>
          <Button onClick={confirmar} disabled={!caixaAberto || quitado || enviando}>
            Confirmar pagamento
          </Button>

        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
