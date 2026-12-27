# Twiggy Genie — Architecture

## Idea in one line

Expose food ordering as **Model Context Protocol (MCP) tools**, so any AI assistant (the MCP *client*) can order food by calling typed tools on the Twiggy Genie *server* — no app UI required.

## System diagram

```mermaid
flowchart LR
    U[User] -->|"order 2 butter chicken<br/>and naan under ₹600"| C[Any AI assistant<br/>MCP client: Claude / ChatGPT /<br/>IDE agent / voice assistant]
    C -->|1. tools/list| S[Twiggy Genie<br/>MCP server]
    S -->|7 tool schemas| C
    C -->|2. tools/call search_restaurants| S
    C -->|3. tools/call get_menu| S
    C -->|4. tools/call add_to_cart ×N| S
    C -->|5. tools/call check_offers + apply_coupon| S
    C -->|6. confirm with user| U
    C -->|7. tools/call place_order| S
    C -->|8. tools/call track_order| S
    S --> D[(In-memory data<br/>8 fictional restaurants,<br/>cart, orders)]
```

The browser demo (`index.html`) replaces the MCP client with a small rule-based NLU engine so the whole flow is visible with no API key — but it calls the **same tool implementations with the same names, arguments and results** as `server/index.js`, and renders each call as a card. The registry view renders the same manifest an MCP client receives from `tools/list`.

## Components

| Component | File | Role |
|---|---|---|
| Demo client | `index.html` | Chat-first Swiss Minimalist UI (white/#F8F8F8, near-black text, Inter, 12–18px radii): 260px sidebar, ~820px centred chat, 348px MCP Activity panel on large screens; mobile full-screen chat with bottom navigation and fixed composer. Screens: AI chat home (suggested prompts, inline restaurant cards, plain-English assistant step lines with tiny MCP tool labels (raw JSON only in MCP Activity, collapsed)), Discover (search + cuisine/pure-veg/rating/budget/fastest filters), categorised menu, cart & checkout (coupons, address, instructions, schedule, group link, simulated payment), order tracking (simulated SVG route with zoom/pan/recenter, ETA, timeline, cancel, rating), history/reorder, favourites, coupons, profile, MCP Activity (status/timestamp/duration, expandable JSON, copy/export/clear), Tool Registry + schema explorer + copyable MCP config + server-code view. Rule-based English+Hinglish NLU. Inline-SVG food artwork, zero dependencies. |
| MCP server | `server/index.js` | Real MCP server on stdio (`@modelcontextprotocol/sdk` + `zod` schemas). Same 7 tools, same in-memory data and business logic. |
| Data | in-memory in both | 8 fictional restaurants, menus, 3 coupons, one demo cart, orders map. No database, no external APIs. |

## MCP tools (exact names)

| Tool | Inputs | Returns |
|---|---|---|
| `search_restaurants` | `query?`, `veg_only?`, `min_rating?` | `{count, restaurants[{id,name,cuisine,rating,eta_min,area}]}` |
| `get_menu` | `restaurant_id` | `{restaurant, items[{name,price,veg}]}` |
| `check_offers` | `subtotal?` | `{subtotal, offers[{code,description,min_order,eligible}]}` |
| `add_to_cart` | `restaurant_id`, `item_name`, `quantity` | `{added, quantity, restaurant, cart_subtotal, note?}` |
| `apply_coupon` | `code` | `{applied, description, discount, new_total}` or `{error}` |
| `place_order` | `address`, `payment_method?` (`UPI`/`card`/`cash_on_delivery`) | `{order_id, status, restaurant, total_paid, eta_min, payment}` |
| `track_order` | `order_id` | `{order_id, status, step, of, eta_min}` |

Design choices for LLM-friendliness: small, single-purpose tools; exact menu item names as identifiers (the model copies them from `get_menu` output instead of inventing IDs); errors returned as data (`{error: "…"}` with the reason and the numbers) so the model can self-correct, e.g. a coupon below its minimum order; money always in whole rupees.

## Data model

```text
Restaurant { id, name, cuisine, rating, eta, area, price2, offer,
             menu: [ [name, price, veg, kcal, protein_g, spice, bestseller], … ] }
Coupon     { code → { desc, min, calc(subtotal), freeDel? } }
Cart       { restaurantId, items: { itemName → qty } }        // single-restaurant cart
Order      { id "TG-####", restaurant, items[{name,qty}], total,
             address, payment, eta_min, placed_at }
Totals     subtotal − coupon discount + delivery (₹40, free ≥ ₹499
           or FREEDEL) + GST 5% on (subtotal − discount)
```

## Request flow (demo)

1. User types a request (English or Hinglish) → rule-based parser normalises spelling variants (`bhatoore`→bhature, `biriyani`→biryani), then matches dishes across the expanded 113-dish demo menu by exact name, alias/shorthand (`chole`→Chole Bhature, `momos`, `maggi`) and fuzzy keyword matching, with quantities (digits, Hindi number words, `2 plate`), budget (`under 600`, `900 ke andar`, `1500 me`), veg/Jain, spice, sort intent (cheapest/fastest/best-rated), occasions (party combo, breakfast, dessert, light/Jain), coupon codes, conversational intents (greetings, price/availability questions, comparisons) and context follow-ups (`dusra wala`, `ek aur add kar`, `total kitna hua`). Unknown dishes get an honest "not available" plus closest alternatives; unclear input gets one short clarifying question with tappable chips — never a repeated help dump. The demo menu is larger than the server seed dataset; tool names/schemas/logic are identical.
2. The orchestrator picks the restaurant covering the most requested items, then calls `search_restaurants` → `get_menu` → `add_to_cart` per item → `check_offers` → `apply_coupon` (best eligible) — each rendered in chat as a human-readable step line; JSON in/out is in MCP Activity, collapsed by default.
3. It summarises the cart, flags budget overruns and veg filtering, and **waits for explicit confirmation** before `place_order`.
4. `place_order` returns an order id; tracking advances confirmed → preparing → picked up → on the way → delivered on a timer (demo) / elapsed time (server), queryable any time via `track_order`.
5. Order history persists in `localStorage`; "reorder" replays `add_to_cart` calls for the last order.

## Trade-offs

- **Rule-based NLU in the demo vs a real LLM:** a real MCP client brings its own LLM, so shipping one in the demo would need an API key and break the zero-setup live link. The parser covers the brief's core phrasings (items, quantities, budget, veg, offers, reorder, track) and is honestly labelled a stand-in. The server is client-agnostic and works with a real LLM today.
- **In-memory, single-user state:** right for a prototype and for stdio MCP (one client process per user). Production would key carts/orders by user id in a database and add auth — the tool surface would not change.
- **Single-restaurant cart:** mirrors real food apps; switching restaurant clears the cart and says so in the tool result (`note`), so the model can inform the user.
- **Simulated payment/delivery:** `place_order` and `track_order` are honest simulations; integrating a payment gateway and rider fleet is out of scope for the round. The confirmation-before-order step is kept real, because that is the safety-critical UX pattern for agentic commerce.
- **stdio transport:** simplest MCP transport, works with desktop clients today. An HTTP/SSE transport (see `PORT` in `.env.example`) is the path to hosted, multi-user deployment.
- **Zero-dependency single-file demo:** deploys to GitHub Pages as-is and works offline; the cost is duplicated tool logic between `index.html` and `server/index.js`, kept identical by mirroring names, schemas and maths.

## Testing done

- `node --check` on every script block in `index.html` and on `server/index.js`.
- ID-wiring check: every `$("…")` reference resolves to an element id; every inline `onclick` handler is defined; no duplicate ids.
- Logic tests (Node, DOM stubbed): parsing (English + Hinglish quantities/budget, veg-only, cheapest/fastest/spice, cart intents), search, menu nutrition, add-to-cart, offers, coupon maths (₹778 − ₹120 FIRST50 + ₹33 GST = ₹691), order placement, tracking.

## Future work

Real restaurant/payment integrations, per-user auth + persistent carts, HTTP transport for hosted deployment, address book + saved preferences ("my usual"), group orders, and proactive reordering ("it's Friday — your usual biryani?") — all as additional MCP tools, no client changes needed.
