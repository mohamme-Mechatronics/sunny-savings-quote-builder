<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Imported application
- Keep the target TanStack runtime and pinned framework dependencies; import feature modules without source platform bootstrap or unused integrations to avoid runtime drift.
- Keep browser storage access inside browser execution paths; this imported app is an offline, single-device quote tool with no active server database or authentication.
- Store imported media as project asset pointers and cache required stationery/fonts for offline exports; binary repository copies would inflate Git history.
- Precache app images and export fonts from src/data/offline-assets.json with the generated Workbox worker; first offline quote export must not depend on previously viewing its assets.
- Register the app-shell worker only through src/lib/pwa.ts and show readiness only after worker installation and start-page caching; previews must never register it.
- Page navigations stay NetworkFirst, but the worker treats any host response of 400+ as a failure and serves the saved start page; a missing or unpublished site must never replace the installed app with an error page.
- Paint quote stationery from cached data URLs directly onto export canvases at measured image positions; Safari can omit nested images inside SVG foreignObject.
- Ship new catalog items in both data/catalog/*.json (price source of truth, tested in the user's supplied currency: SAR or explicitly USD) and src/data/seed-catalog.json; local-db adds missing seed rows to an already-installed device and remembers deleted keys so removed items never come back. This preserves supplied prices without double conversion.
- Apply catalog specification corrections through the shared, idempotent catalog-spec-updates normalizer for both shipped JSON and installed catalogs; preserve prices, unrelated edits and saved quotes.
- Order Deye specification fields like the low-voltage 20 kW reference model, with model-specific extras afterwards; sorting must not change electrical ratings.
- List one catalog row in several sections through src/lib/catalog-sections.ts (EXTRA_SECTIONS); never duplicate the row, so the item keeps a single price and a single quote line.
- HITHIUM racks live in data/catalog/hithium-hv-racks.json as copies of the EVE racks (RACK_HITHIUM_* keys); the racks section splits them with cell buttons via rackCellOk in QuoteBuilder — keeps each cell type a separate quote line.
- Keep PDF Arabic and English company-name mappings keyed by the same brand selection so both headings change together without changing stationery or other quote content.
- Customers and quotes live in Lovable Cloud tables with no browser access; src/lib/local-db.ts reaches them only via src/lib/shared.functions.ts, gated by the shared app password session (gate.server.ts) — shared by every user, protected without accounts.
