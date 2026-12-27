// Twiggy Genie — MCP server
// Exposes food ordering as Model Context Protocol tools over stdio, so any
// MCP client (Claude, ChatGPT, an IDE agent, a voice assistant) can search
// restaurants, build a cart, apply coupons, place and track orders.
//
// Run:  npm install && npm start
// Then point your MCP client at:  node /path/to/server/index.js
//
// Data is fictional and in-memory (simulated prototype). No secrets, no
// external APIs. Set PORT only if you later add an HTTP transport.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

/* ---------------- Simulated data (fictional restaurants) ---------------- */
const RESTAURANTS = [
  { id: "r1", name: "Punjabi Tadka", cuisine: "North Indian", rating: 4.6, eta: 32, area: "Koramangala",
    menu: [["Butter Chicken", 349, false], ["Paneer Butter Masala", 279, true], ["Butter Naan", 60, true],
           ["Garlic Naan", 80, true], ["Dal Makhani", 229, true], ["Chicken Biryani", 299, false]] },
  { id: "r2", name: "Dosa District", cuisine: "South Indian", rating: 4.7, eta: 24, area: "Indiranagar",
    menu: [["Masala Dosa", 149, true], ["Idli Sambar", 99, true], ["Medu Vada", 89, true],
           ["Filter Coffee", 59, true], ["Onion Uttapam", 139, true], ["Pongal", 119, true]] },
  { id: "r3", name: "Slice Society", cuisine: "Pizza", rating: 4.4, eta: 38, area: "HSR Layout",
    menu: [["Margherita Pizza", 249, true], ["Farm House Pizza", 399, true], ["Pepperoni Pizza", 499, false],
           ["Garlic Breadsticks", 149, true], ["Choco Lava Cake", 99, true]] },
  { id: "r4", name: "Wok This Way", cuisine: "Chinese", rating: 4.3, eta: 29, area: "BTM Layout",
    menu: [["Hakka Noodles", 199, true], ["Chicken Manchurian", 259, false], ["Veg Fried Rice", 179, true],
           ["Spring Rolls", 149, true], ["Chilli Paneer", 249, true], ["Chicken Momos", 169, false]] },
  { id: "r5", name: "Burger Barn", cuisine: "Burgers", rating: 4.2, eta: 21, area: "Whitefield",
    menu: [["Classic Veg Burger", 129, true], ["Cheese Burst Burger", 179, true], ["Grilled Chicken Burger", 199, false],
           ["Peri Peri Fries", 119, true], ["Cold Coffee", 99, true]] },
  { id: "r6", name: "Biryani Bros", cuisine: "Biryani", rating: 4.8, eta: 35, area: "Frazer Town",
    menu: [["Hyderabadi Chicken Biryani", 319, false], ["Mutton Biryani", 429, false], ["Veg Biryani", 219, true],
           ["Chicken 65", 249, false], ["Raita", 49, true], ["Gulab Jamun", 79, true]] },
  { id: "r7", name: "Green Bowl", cuisine: "Healthy", rating: 4.5, eta: 26, area: "JP Nagar",
    menu: [["Quinoa Buddha Bowl", 299, true], ["Grilled Chicken Salad", 329, false], ["Sprout Chaat", 149, true],
           ["Green Smoothie", 159, true], ["Oats Khichdi", 199, true]] },
  { id: "r8", name: "Sweet Tooth", cuisine: "Desserts", rating: 4.6, eta: 19, area: "MG Road",
    menu: [["Brownie Sundae", 199, true], ["Kulfi Falooda", 179, true], ["Cheesecake Slice", 249, true],
           ["Rasmalai", 149, true], ["Cold Coffee", 129, true]] },
];
const COUPONS = {
  FIRST50: { desc: "50% off up to ₹120", min: 199, calc: (s) => Math.min(120, Math.round(s * 0.5)) },
  GENIE100: { desc: "₹100 off above ₹499", min: 499, calc: () => 100 },
  FREEDEL: { desc: "Free delivery", min: 149, calc: () => 0, freeDel: true },
};

/* ---------------- In-memory state (one demo user) ---------------- */
let cart = { restaurantId: null, items: {} };
let appliedCoupon = null;
const orders = new Map();

const findRest = (id) => RESTAURANTS.find((r) => r.id === id);
function cartSubtotal() {
  const r = findRest(cart.restaurantId);
  if (!r) return 0;
  return Object.entries(cart.items).reduce((sum, [name, qty]) => {
    const item = r.menu.find((m) => m[0] === name);
    return sum + (item ? item[1] * qty : 0);
  }, 0);
}
function cartTotals() {
  const subtotal = cartSubtotal();
  let discount = 0;
  let delivery = subtotal === 0 ? 0 : subtotal >= 499 ? 0 : 40;
  const c = appliedCoupon && COUPONS[appliedCoupon];
  if (c && subtotal >= c.min) {
    discount = c.calc(subtotal);
    if (c.freeDel) delivery = 0;
  }
  const gst = Math.round((subtotal - discount) * 0.05);
  return { subtotal, discount, delivery, gst, total: subtotal - discount + delivery + gst };
}

/* ---------------- Tool implementations ---------------- */
function searchRestaurants({ query, veg_only, min_rating }) {
  const list = RESTAURANTS.filter((r) => {
    if (min_rating && r.rating < min_rating) return false;
    if (veg_only && !r.menu.some((m) => m[2])) return false;
    if (query) {
      const q = query.toLowerCase();
      return r.cuisine.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) ||
             r.menu.some((m) => m[0].toLowerCase().includes(q));
    }
    return true;
  });
  return { count: list.length, restaurants: list.map((r) => ({
    id: r.id, name: r.name, cuisine: r.cuisine, rating: r.rating, eta_min: r.eta, area: r.area })) };
}
function getMenu(restaurant_id) {
  const r = findRest(restaurant_id);
  if (!r) return { error: "restaurant not found" };
  return { restaurant: r.name, items: r.menu.map((m) => ({ name: m[0], price: m[1], veg: m[2] })) };
}
function checkOffers(subtotal) {
  const sub = subtotal != null ? subtotal : cartSubtotal();
  return { subtotal: sub, offers: Object.entries(COUPONS).map(([code, c]) => ({
    code, description: c.desc, min_order: c.min, eligible: sub >= c.min })) };
}
function addToCart({ restaurant_id, item_name, quantity }) {
  const r = findRest(restaurant_id);
  if (!r) return { error: "restaurant not found" };
  if (!r.menu.some((m) => m[0] === item_name)) return { error: "item not on menu" };
  let note;
  if (cart.restaurantId && cart.restaurantId !== restaurant_id) {
    cart = { restaurantId: null, items: {} };
    appliedCoupon = null;
    note = "Cart cleared: switched restaurant";
  }
  cart.restaurantId = restaurant_id;
  cart.items[item_name] = (cart.items[item_name] || 0) + Math.max(1, quantity | 0);
  return { added: item_name, quantity: cart.items[item_name], restaurant: r.name,
           cart_subtotal: cartSubtotal(), ...(note ? { note } : {}) };
}
function applyCoupon(codeRaw) {
  const code = String(codeRaw || "").toUpperCase();
  const c = COUPONS[code];
  const sub = cartSubtotal();
  if (!c) return { error: "unknown coupon " + code };
  if (sub < c.min) return { error: `${code} needs a minimum order of ₹${c.min}; cart is ₹${sub}` };
  appliedCoupon = code;
  const t = cartTotals();
  return { applied: code, description: c.desc, discount: t.discount, new_total: t.total };
}
function placeOrder({ address, payment_method }) {
  if (!cart.restaurantId || cartSubtotal() === 0) return { error: "cart is empty" };
  const r = findRest(cart.restaurantId);
  const t = cartTotals();
  const order = {
    id: "TG-" + Math.floor(1000 + Math.random() * 9000),
    restaurant: r.name,
    items: Object.entries(cart.items).map(([name, qty]) => ({ name, qty })),
    total: t.total, address: address || "Home",
    payment: payment_method || "UPI", eta_min: r.eta,
    placed_at: Date.now(),
  };
  orders.set(order.id, order);
  cart = { restaurantId: null, items: {} };
  appliedCoupon = null;
  return { order_id: order.id, status: "confirmed", restaurant: r.name,
           total_paid: t.total, eta_min: r.eta, payment: order.payment };
}
function trackOrder(order_id) {
  const o = orders.get(order_id);
  if (!o) return { error: "order not found" };
  const steps = ["Order confirmed", "Being prepared", "Picked up by rider", "On the way", "Delivered"];
  // Simulated progression: one step every 45 seconds.
  const step = Math.min(4, Math.floor((Date.now() - o.placed_at) / 45000));
  return { order_id: o.id, status: steps[step], step: step + 1, of: 5,
           eta_min: step >= 4 ? 0 : Math.max(2, Math.round((o.eta_min * (4 - step)) / 4)) };
}

/* ---------------- MCP server + tool registration ---------------- */
const server = new McpServer({ name: "twiggy-genie", version: "1.0.0" });
const reply = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] });

server.tool("search_restaurants",
  "Search restaurants by cuisine, dish keyword, minimum rating or veg-only preference.",
  { query: z.string().optional().describe("Cuisine or dish keyword, e.g. 'biryani'"),
    veg_only: z.boolean().optional(),
    min_rating: z.number().optional() },
  async (args) => reply(searchRestaurants(args)));

server.tool("get_menu",
  "Get the full menu of a restaurant: item names, prices and veg/non-veg flags.",
  { restaurant_id: z.string() },
  async ({ restaurant_id }) => reply(getMenu(restaurant_id)));

server.tool("check_offers",
  "List coupon offers applicable to the current cart subtotal, with eligibility.",
  { subtotal: z.number().optional() },
  async ({ subtotal }) => reply(checkOffers(subtotal)));

server.tool("add_to_cart",
  "Add an item (by exact menu name) from a restaurant to the cart. Switching restaurant clears the previous cart.",
  { restaurant_id: z.string(), item_name: z.string(), quantity: z.number().int().min(1) },
  async (args) => reply(addToCart(args)));

server.tool("apply_coupon",
  "Apply a coupon code to the cart. Validates minimum order value.",
  { code: z.string() },
  async ({ code }) => reply(applyCoupon(code)));

server.tool("place_order",
  "Place the order for the current cart. Returns order id, total paid and ETA. Payment is simulated.",
  { address: z.string(),
    payment_method: z.enum(["UPI", "card", "cash_on_delivery"]).optional() },
  async (args) => reply(placeOrder(args)));

server.tool("track_order",
  "Get live status of an order: confirmed, preparing, picked up, on the way, delivered, with ETA.",
  { order_id: z.string() },
  async ({ order_id }) => reply(trackOrder(order_id)));

await server.connect(new StdioServerTransport());
console.error("twiggy-genie MCP server running on stdio (7 tools)");
