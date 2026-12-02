<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Format all product quantities through the shared helpers in `src/lib/erp.ts`, because stock uses internal units while the UI must show each product's registered package unit and remainder.
- Product stock forms accept the registered principal unit and convert to internal units only on save, preventing package counts from being persisted as loose units.
- Treasury adjustments use identified `cash_movements`: cash as supplies/withdrawals and digital as signed receipts, so the existing real-time balance remains the single source of truth.
- Accounts payable share the page's date range; expand month-to-date to the full month only for due-date listings, preserving other financial calculations.
- Expense chart colors use semantic category tokens and a shared color resolver so slices and legends always match.
- The performance module derives read-only analytics from the existing ERP providers in a pure shared calculator, with URL-backed periods and tabs; this preserves realtime updates, tenant access and testable formulas without duplicating persisted financial data.
- Performance break-even is an explicitly estimated constant-operating-cost scenario, not a fixed/variable-cost accounting result; current records do not classify those costs or snapshot historical product costs.
- Arrival forms and stock persistence share the pure arrival calculator in `src/lib/vasilhames.ts` so receipt, damage and transit quantities cannot diverge; load per-product source balances from the complete movement history.
- Sale creation and editing share voucher payment normalization and quantity calculation in `src/lib/vales.ts`; persist redemption counts for quantity-based cancellation and read the latest client balance before applying deltas.
- ABC client and product views classify the existing performance revenue rankings through the pure calculator in `src/lib/curva-abc.ts`; keep period and tab selection URL-backed and never persist derived classes.
- Receipt preview and printing share `TextoCupom` and the pure allowlisted parser in `src/lib/cupom-template.ts`; parse styling from templates only, render substituted data as escaped text, and preserve literal whitespace and tag-free/empty templates.
- The AI assistant was removed at the user's request (not useful); its `ai_threads`/`ai_messages` tables are left unused.
- Permanent sale deletion uses a single owner-scoped database transaction to reverse balances and remove linked records; closed cash sessions and paid settlements block it to preserve reconciled finances.
- The Sub-Loja module reads the historical `order_items.sub_loja` and `order_items.cmv` snapshots, allocates mixed-order revenue and payments by item share, and keeps its expenses and daily closings separate from the main cash register.
- Enter selects the primary dialog action before checking availability and never falls back to secondary/dismissive actions; a capture guard blocks focused dismiss controls to prevent losing drafts.
- Main-store cash, revenue, DRE, reports and performance read `pedidosLoja` (`pedidosLojaPrincipal` in `src/lib/sub-loja.ts`), which strips Sub-Loja items and scales payments by the same share, so Sub-Loja sales count only in the Sub-Loja tab.
- Fiscal XML (NFC-e 65 / NF-e 55) is built by the pure `gerarXmlNota` in `src/lib/nota-fiscal.ts` from `fiscal_emitente` and product fiscal data; real signing/SEFAZ transmission must go through a contracted emitter service, never client-side.
- Keep mobile navigation in the shared shell and shared tables as labelled cards below 768px; all shared modal surfaces use centralized fullscreen geometry through 768px, with single-column PDV controls and safe-area footers, without changing desktop layouts or financial logic. DialogContent must default to inset-zero without translations or zoom animations and enable centered transforms only at sm; PDV width constraints must be shrinkable and fixed field widths desktop-only, preventing Safari clipping even without CSS overrides.
- Client fiscal drafts use shared IE resolution/validation and a cancelable public BrasilAPI lookup; persist the explicit indicator in the existing fiscal JSON and use it for recipient XML instead of inferring it solely from an IE number.
- Prepare sale invoices through `prepararNotaDoPedido` after orders and clients load; select the model from the fiscal CNPJ and preserve commercial prices without per-unit rounding so every entry point shares the same recipient and item mapping.
- Client CSV exports use a pure row mapper and the shared download utility, with formula-safe text, to keep exports testable and spreadsheet-safe; the active/inactive classification comes from the shared `classificarClientes` so the screen counts and every export (all, active only, inactive only) always agree.
- Management best-seller rankings expand historical item compositions through the existing stock helper and allocate each sale line's revenue by registered component prices, preserving cents without writing stock or asset balances.
- Sales cards render no per-record dialog instances; mount only the selected action with controlled shared dialogs and restore trigger focus on close, while indexing search text and grouping filter counts once per data change to avoid repeated work during typing.
- Keep commission reads separate from cash-session reads under the cash invalidation prefix, and enable commission and Sub-Loja expense/closing queries only in their consuming routes so unrelated navigation does not trigger these historical reads.
- The fullscreen mobile sidebar must provide a visible SheetClose in its non-scrolling header, so touch users can dismiss navigation without changing pages or needing Escape.
- Manual returnable-asset corrections use a dedicated stock-provider mutation with an expected previous balance and a pure asset-only patch; never save the whole product or change physical stock during this adjustment.
- PDV scanner detection uses a pure timing parser and an open-dialog capture listener; ignore editable fields and consume scanner Enter before global confirmation to prevent accidental sales.
