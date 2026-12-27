# Twiggy Genie — order food from any AI assistant, over MCP

**India AI Open, Round 2 (AI Engineer · Build)**

Twiggy Genie turns food ordering into a set of **Model Context Protocol (MCP) tools**. Instead of opening an app and tapping through menus, you talk to whichever AI assistant you already use — Claude, ChatGPT, an IDE agent, a voice assistant — and it discovers Twiggy Genie's tools and calls them: search restaurants, read menus, check offers, build a cart, apply a coupon, place the order, track the rider.

> "Order 2 butter chicken and naan under ₹600" → the assistant calls `search_restaurants`, `get_menu`, `add_to_cart` ×2, `check_offers`, `apply_coupon`, then asks you to confirm before `place_order`.

## Try it (30 seconds, no setup)

Open **`index.html`** in any browser (or the live GitHub Pages link). No build step, no API key, no login.

- Type natural requests in English or Hinglish: *"2 butter chicken manga de, 900 ke andar"*, *"veg only dosa under 300"*, *"sabse sasta khana dikha"* (cheapest), *"jaldi wala restaurant"* (fastest), *"what's in my cart"*, *"remove naan"*, *"reorder"*, *"track my order"*.
- In the chat, every action appears as a plain-English step ("Chose Biryani Bros ★4.8", "Added 2 × Butter Chicken — ₹698", "Coupon FIRST50 applied · you save ₹120") with a tiny `MCP · tool_name` label. The raw JSON arguments/results live only in **MCP Activity**, collapsed until expanded — exactly what a real MCP client would send and receive.
- The demo is a **chat-first, Swiss Minimalist** product UI: a left sidebar (Home, Discover, Cart, Orders, Profile, plus MCP Activity and Tool Registry), a centred AI chat ("What are we eating today?") with suggested prompts and inline restaurant cards, and — on large screens — a right-hand **MCP Activity panel** showing every tool call with status, timestamp, duration and expandable JSON arguments/results (copy/export/clear included). Discover has search plus cuisine, pure-veg, rating, budget and fastest-delivery filters; menus are categorised (Recommended, Starters, Main Course, Breads, Beverages, Desserts) with dish descriptions, nutrition and ADD steppers; checkout covers coupons, address, instructions, scheduling, group-order link and simulated payment; tracking shows a simulated route illustration with working zoom (+/− buttons, mouse-wheel, pinch, drag-to-pan, recenter), ETA and a five-step timeline with cancel-before-pickup and star rating. Mobile gets a full-screen chat, compact header, bottom navigation and a fixed composer. Food imagery is elegant inline SVG (no external images to break).

**Test logins:** none needed. The demo has no accounts; order history is stored in your browser's `localStorage`.

## Run the real MCP server

```bash
cd server
npm install
npm start        # stdio transport; logs "twiggy-genie MCP server running on stdio"
```

Then register it with any MCP client, e.g. Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "node",
      "args": ["/absolute/path/to/twiggy-genie-repo/server/index.js"]
    }
  }
}
```

Ask the assistant to order food and it will list and call the 7 tools itself.

## Configuration

Copy `.env.example` to `.env` only if you extend the server (HTTP transport, real restaurant/payment APIs). The demo and the stdio server need **no secrets and no configuration**; all placeholders in `.env.example` are empty.

## Feature status (honest)

| Feature | Status |
|---|---|
| MCP server with 7 tools (`server/index.js`, `@modelcontextprotocol/sdk`, stdio) | ✅ Working |
| Browser demo showing live tool calls with args/results | ✅ Working |
| Restaurant search (cuisine/dish, rating, veg-only) | ✅ Working — 8 fictional restaurants |
| Menus with prices + veg/non-veg flags | ✅ Working — fictional data |
| Cart with subtotal, GST 5%, delivery (free ≥ ₹499) | ✅ Working |
| Coupons (`FIRST50`, `GENIE100`, `FREEDEL`) with min-order validation | ✅ Working |
| Budget + dietary (veg-only) constraint handling in chat | ✅ Working (rule-based NLU) |
| Order placement + confirmation | ⚠️ Simulated — no real payment or kitchen |
| Live tracking timeline | ⚠️ Simulated — advances on a timer |
| Reorder from history | ✅ Working (`localStorage`) |
| Swiss Minimalist chat-first UI: sidebar + centred chat + MCP Activity panel, Discover filters, categorised menus, checkout, tracking, favourites/history | ✅ Working |
| Hinglish NLU (quantities, budget, cheapest/fastest, spice, remove/clear cart) | ✅ Working (rule-based) |
| Conversational NLU: 113-dish menu, fuzzy/synonym dish matching, occasions (party/breakfast/dessert/Jain), greetings/questions, context follow-ups ("dusra wala", "ek aur add kar") | ✅ Working (rule-based; demo dataset larger than server seed data) |
| Cart: steppers, free-delivery progress, payment + schedule options, group-cart share link | ✅ Working (payment simulated) |
| Tracking: live route on map, moving rider, ETA countdown, trip card, cancel before pickup, rating | ⚠️ Simulated — advances on a timer |
| Copy MCP config + export tool-call log | ✅ Working |
| Natural-language understanding in browser demo | ⚠️ Rule-based stand-in for the AI client (keywords, quantities, budget, veg). With the real server, the MCP client's own LLM does this. |
| Real restaurants, payments, delivery riders | ❌ Not integrated — future work |

## The 7 MCP tools

`search_restaurants` · `get_menu` · `check_offers` · `add_to_cart` · `apply_coupon` · `place_order` · `track_order`

Full schemas are in the demo's **MCP Tool Registry** view and in [ARCHITECTURE.md](ARCHITECTURE.md).

## Project structure

```
index.html          Single-file demo (zero dependencies, GitHub Pages ready)
server/index.js     Real MCP server (Node + @modelcontextprotocol/sdk + zod)
server/package.json
ARCHITECTURE.md     Design, data model, trade-offs
.env.example        Empty placeholders only — no secrets needed
```

## AI usage log

- Built with AI assistance (Muse) during India AI Open Round 2: the brief, MCP tool design, demo UI, rule-based NLU, MCP server code and these docs were generated and iterated with an AI coding assistant, then tested (`node --check` on all scripts; logic tests for parsing, cart maths, coupons, order + tracking) and reviewed by the author.
- No AI API keys are used at runtime. The browser demo's "assistant" is deterministic rule-based code standing in for an MCP client's LLM, and is labelled as such in the UI.
- All restaurant names, menus, prices and offers are fictional and simulated.

## Why MCP?

Food apps are walled gardens; assistants are where users already are. MCP is the open standard that lets any assistant use any service through typed tools. Twiggy Genie is a small, complete example: one server, seven well-scoped tools, and an ordering flow an LLM can drive end-to-end — with a human confirmation step before money moves.
