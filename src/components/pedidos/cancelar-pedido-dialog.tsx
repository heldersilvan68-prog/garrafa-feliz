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
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { useClientes } from "@/context/clientes";
import { useDespesas } from "@/context/despesas";
import { useEstoque } from "@/context/estoque";
import { usePedidos } from "@/context/pedidos";
import { brl } from "@/lib/erp";
import { MOTIVOS_CANCELAMENTO, saldoFiadoCliente, type Pedido } from "@/lib/pedidos";
import { saldoVasilhamesPedido } from "@/lib/vasilhames";
import { expandirComposicao } from "@/lib/erp";
import { useCaixa } from "@/context/caixa";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

export function CancelarPedidoDialog({
  pedido,
  children,
  ...controle
}: {
  pedido: Pedido;
  children?: ReactNode;
} & DialogControlado) {
  const { cancelar, pedidos } = usePedidos();
  const { estornarVenda, produtos } = useEstoque();
  const { definirDivida, ajustarVasilhames, ajustarVales, ajustarCredito, removerCompraPorPedido } = useClientes();
  useDespesas();
  const { caixaAberto, registrarMovimento } = useCaixa();
  const qc = useQueryClient();
  const [aberto, setAberto] = useDialogControlado(controle);
  const [motivo, setMotivo] = useState(MOTIVOS_CANCELAMENTO[0]!);
  const [obs, setObs] = useState("");
  const [processando, setProcessando] = useState(false);

  // O estoque é baixado na criação do pedido, então todo cancelamento estorna.
  const estorna = pedido.itens.length > 0;
  const valorFiadoAberto = !pedido.pago
    ? pedido.valorFiado > 0
      ? pedido.valorFiado
      : pedido.pagamento === "Fiado"
        ? pedido.total
        : 0
    : 0;
  const fiadoEmAberto = valorFiadoAberto > 0;

  const confirmar = async () => {
    if (motivo === "Outro" && !obs.trim()) {
      toast.error("Descreva o motivo do cancelamento.");
      return;
    }
    if (pedido.acertoParceriaId && !caixaAberto) {
      toast.error("Este pedido já foi acertado com a parceira. Abra o caixa para estornar.");
      return;
    }
    setProcessando(true);
    try {
      // 0) Pedido já acertado com empresa parceira: estorna comissão e fiado recebido.
      if (pedido.acertoParceriaId) {
        const { data: acerto } = await supabase
          .from("partner_settlements")
          .select("*")
          .eq("id", pedido.acertoParceriaId)
          .maybeSingle();
        if (acerto && !acerto.estornado_em) {
          const comissao = Number(pedido.comissaoParceria ?? 0);
          const fiado =
            pedido.valorFiado > 0 ? pedido.valorFiado : pedido.pagamento === "Fiado" ? pedido.total : 0;
          const novaComissao = Math.max(0, Math.round((Number(acerto.comissao_total) - comissao) * 100) / 100);
          await supabase
            .from("partner_settlements")
            .update({
              comissao_total: novaComissao,
              fiado_total: Math.max(0, Math.round((Number(acerto.fiado_total) - fiado) * 100) / 100),
              liquido: Math.round((Number(acerto.liquido) - fiado + comissao) * 100) / 100,
            })
            .eq("id", acerto.id);
          if (acerto.expense_id && comissao > 0) {
            if (novaComissao <= 0.009) await supabase.from("expenses").delete().eq("id", acerto.expense_id);
            else await supabase.from("expenses").update({ valor: novaComissao }).eq("id", acerto.expense_id);
          }
          // Devolve ao caixa o líquido recebido por este pedido (fiado − comissão).
          const devolver = Math.round((fiado - comissao) * 100) / 100;
          const motivoMov = `Estorno parceria pedido #${pedido.numero}`;
          if (Math.abs(devolver) > 0.009) {
            if (acerto.forma === "Dinheiro")
              registrarMovimento(devolver > 0 ? "sangria" : "suprimento", Math.abs(devolver), `${motivoMov} (Dinheiro)`);
            else registrarMovimento("recebimento", -devolver, `${motivoMov} (PIX)`);
          }
          qc.invalidateQueries({ queryKey: ["acertos-parceria"] });
          qc.invalidateQueries({ queryKey: ["despesas"] });
        }
      }

      // 1) Marca como cancelado — todos os cálculos (Painel, Caixa, Relatórios)
      // já ignoram pedidos cancelados, então faturamento e formas de pagamento
      // deixam de contar este valor imediatamente.
      await cancelar(pedido.id, motivo, obs);

      // 2) Produtos e vasilhames voltam ao depósito.
      if (estorna) {
        await estornarVenda(pedido.itens, pedido.vaziosRecolhidos, {
          clienteId: pedido.clienteId || undefined,
          pedidoId: pedido.id,
          numeroPedido: pedido.numero,
        });
      }

      if (pedido.clienteId) {
        // 3) Caderneta: recalcula o saldo devedor exato considerando o pedido cancelado.
        const restantes = pedidos.map((p) =>
          p.id === pedido.id ? { ...p, status: "cancelado" as const } : p,
        );
        await definirDivida(pedido.clienteId, saldoFiadoCliente(restantes, pedido.clienteId));

        // 4) Vales: desfaz o pacote vendido e devolve os vales resgatados.
        const deltaVales = (pedido.valesResgatados ?? 0) - (pedido.valesCredito ?? 0);
        if (deltaVales !== 0) await ajustarVales(pedido.clienteId, deltaVales);

        // Crédito em R$ usado da ficha volta para o cliente.
        if ((pedido.creditoUsado ?? 0) > 0) await ajustarCredito(pedido.clienteId, pedido.creditoUsado ?? 0);

        // 5) Cascos que ficaram na rua nesta venda voltam a não pertencer ao cliente.
        const deltaVasilhames = saldoVasilhamesPedido(
          expandirComposicao(pedido.itens, produtos),
          pedido.vaziosRecolhidos,
        );
        if (deltaVasilhames !== 0) {
          await ajustarVasilhames(pedido.clienteId, -deltaVasilhames);
        }
      }

      // 6) Taxa de maquininha lançada automaticamente na venda deixa de existir.
      await supabase
        .from("expenses")
        .delete()
        .eq("descricao", `Taxa de cartão — Pedido #${pedido.numero}`);
      qc.invalidateQueries({ queryKey: ["despesas"] });

      // 7) Remove do histórico de compras do cliente a compra vinculada a este pedido.
      await removerCompraPorPedido(pedido.id);

      toast.info(`Pedido #${pedido.numero} cancelado — ${motivo}`);
      setAberto(false);
      setObs("");
    } finally {
      setProcessando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancelar pedido #{pedido.numero}</DialogTitle>
          <DialogDescription>
            Informe o motivo do cancelamento — ele ficará registrado no pedido.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-muted-foreground">
            <p className="font-medium text-destructive">
              Esta ação reverte o pedido de {brl(pedido.total)}.
            </p>
            <ul className="mt-1 list-inside list-disc space-y-0.5">
              {estorna && <li>Os produtos e vasilhames voltam para o estoque.</li>}
              <li>O valor deixa de contar nas vendas, no caixa e no financeiro.</li>
              {fiadoEmAberto && <li>A dívida do fiado é removida da caderneta do cliente.</li>}
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <Label>Motivo do cancelamento</Label>
            <RadioGroup value={motivo} onValueChange={setMotivo} className="grid gap-2">
              {MOTIVOS_CANCELAMENTO.map((m) => (
                <Label
                  key={m}
                  htmlFor={`cancel-${pedido.id}-${m}`}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-3 text-sm has-[[data-state=checked]]:border-destructive has-[[data-state=checked]]:bg-destructive/5"
                >
                  <RadioGroupItem id={`cancel-${pedido.id}-${m}`} value={m} />
                  {m}
                </Label>
              ))}
            </RadioGroup>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={`cancel-obs-${pedido.id}`}>Observações</Label>
            <Textarea
              id={`cancel-obs-${pedido.id}`}
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Detalhes adicionais (opcional)"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setAberto(false)}>
            Voltar
          </Button>
          <Button
            variant="destructive"
            disabled={processando}
            onClick={() => void confirmar()}
          >
            {processando ? "Cancelando…" : "Confirmar cancelamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
