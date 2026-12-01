import { useState } from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEstoque } from "@/context/estoque";
import { prepararAjustePatrimonio, retornaveis } from "@/lib/vasilhames";

export function PatrimonioDialog({ onClose }: { onClose: () => void }) {
  const { produtos, ajustarPatrimonio } = useEstoque();
  const lista = retornaveis(produtos);
  const [produtoId, setProdutoId] = useState(lista[0]?.id ?? "");
  const [anterior, setAnterior] = useState(lista[0]?.patrimonioCascos ?? 0);
  const [quantidade, setQuantidade] = useState(String(lista[0]?.patrimonioCascos ?? 0));
  const [salvando, setSalvando] = useState(false);
  const produto = lista.find((p) => p.id === produtoId);

  const selecionar = (id: string) => {
    const selecionado = lista.find((p) => p.id === id);
    if (!selecionado) return;
    setProdutoId(id);
    setAnterior(selecionado.patrimonioCascos);
    setQuantidade(String(selecionado.patrimonioCascos));
  };

  const salvar = async () => {
    if (!produto || salvando) return;
    const novaQuantidade = quantidade.trim() === "" ? NaN : Number(quantidade);
    try {
      prepararAjustePatrimonio(produto, novaQuantidade);
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Quantidade inválida.");
      return;
    }
    setSalvando(true);
    try {
      await ajustarPatrimonio(produto.id, novaQuantidade, anterior);
      toast.success("Patrimônio de vasilhames atualizado.");
      onClose();
    } catch {
      // A mensagem da mutação mantém o formulário aberto para correção.
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto && !salvando) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar patrimônio de vasilhames</DialogTitle>
          <DialogDescription>Patrimônio total de cascos por produto.</DialogDescription>
        </DialogHeader>
        {lista.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum produto retornável cadastrado.</p> : (
          <div className="flex flex-col gap-4">
            <div className="grid gap-2">
              <Label htmlFor="patrimonio-produto">Produto</Label>
              <Select value={produtoId} onValueChange={selecionar} disabled={salvando}>
                <SelectTrigger id="patrimonio-produto"><SelectValue /></SelectTrigger>
                <SelectContent>{lista.map((p) => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="patrimonio-quantidade">Quantidade de vasilhames</Label>
              <Input id="patrimonio-quantidade" type="number" inputMode="numeric" min={0} step={1} value={quantidade} disabled={salvando} onChange={(e) => setQuantidade(e.target.value)} />
              <p className="text-sm text-muted-foreground">Patrimônio atual: <span className="tabular-nums">{anterior}</span></p>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" data-enter-cancel="" disabled={salvando} onClick={onClose}>Cancelar</Button>
          <Button disabled={salvando || !produto} onClick={() => void salvar()}><Save className="size-4" />{salvando ? "Salvando…" : "Salvar quantidade"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}