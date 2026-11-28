require("dotenv").config();
const express = require("express");
const Stripe = require("stripe");
const Database = require("better-sqlite3");
const path = require("path");

const app = express();
const db = new Database("boutique.db");
const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    email TEXT,
    amount INTEGER NOT NULL,
    currency TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    name TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_amount INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS stock (
    product_id TEXT PRIMARY KEY,
    quantity INTEGER NOT NULL
  );
`);

const products = [
  { id: "article-1", name: "T-shirt", description: "T-shirt de démonstration", price: 1990, stock: 20 },
  { id: "article-2", name: "Sweat", description: "Sweat de démonstration", price: 3990, stock: 10 },
  { id: "article-3", name: "Casquette", description: "Casquette de démonstration", price: 1490, stock: 15 }
];

for (const p of products) {
  db.prepare("INSERT OR IGNORE INTO stock(product_id, quantity) VALUES (?, ?)")
    .run(p.id, p.stock);
}

// Le webhook Stripe doit recevoir le corps brut : route déclarée avant express.json().
app.post("/api/stripe-webhook", express.raw({ type: "application/json" }), (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.sendStatus(503);

  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error("Signature webhook invalide:", err.message);
    return res.status(400).send("Webhook invalide");
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const items = db.prepare("SELECT * FROM order_items WHERE order_id = ?").all(session.id);
    const save = db.transaction(() => {
      db.prepare(`INSERT OR IGNORE INTO orders(id,email,amount,currency,status)
        VALUES(?,?,?,?,?)`).run(
          session.id,
          session.customer_details?.email || null,
          session.amount_total || 0,
          session.currency || "eur",
          "payée"
        );

      for (const item of items) {
        db.prepare("UPDATE stock SET quantity = MAX(0, quantity - ?) WHERE product_id = ?")
          .run(item.quantity, item.product_id);
      }
    });
    save();
    console.log("Commande payée :", session.id);
  }

  res.json({ received: true });
});

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/products", (req, res) => {
  const stockRows = db.prepare("SELECT product_id, quantity FROM stock").all();
  const stockMap = Object.fromEntries(stockRows.map(x => [x.product_id, x.quantity]));
  res.json(products.map(p => ({ ...p, stock: stockMap[p.id] ?? 0 })));
});

app.post("/api/checkout", async (req, res) => {
  try {
    if (!stripe) return res.status(503).json({ error: "Ajoute ta clé Stripe de test dans .env." });
    const cart = req.body?.items;
    if (!Array.isArray(cart) || cart.length === 0) {
      return res.status(400).json({ error: "Ton panier est vide." });
    }

    const quantities = new Map();
    for (const item of cart) {
      if (!item || typeof item.id !== "string" ||
          !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
        return res.status(400).json({ error: "Panier invalide." });
      }
      quantities.set(item.id, (quantities.get(item.id) || 0) + item.quantity);
    }

    const lineItems = [];
    const orderItems = [];
    for (const [id, quantity] of quantities) {
      const product = products.find(p => p.id === id);
      const stock = db.prepare("SELECT quantity FROM stock WHERE product_id = ?").get(id);
      if (!product || !stock || stock.quantity < quantity) {
        return res.status(400).json({ error: "Article indisponible ou stock insuffisant." });
      }
      lineItems.push({
        quantity,
        price_data: {
          currency: "eur",
          unit_amount: product.price,
          product_data: { name: product.name, description: product.description }
        }
      });
      orderItems.push({ id, name: product.name, quantity, price: product.price });
    }

    const baseUrl = process.env.BASE_URL || "http://localhost:3000";
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      success_url: `${baseUrl}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/?paiement=annule`,
      billing_address_collection: "auto"
    });

    const insert = db.transaction(() => {
      const stmt = db.prepare(`INSERT INTO order_items(order_id,product_id,name,quantity,unit_amount)
        VALUES(?,?,?,?,?)`);
      for (const item of orderItems) {
        stmt.run(session.id, item.id, item.name, item.quantity, item.price);
      }
    });
    insert();

    res.json({ url: session.url });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Impossible de préparer le paiement." });
  }
});

app.get("/api/orders", (req, res) => {
  // Endpoint de démonstration : à protéger par authentification avant toute mise en ligne.
  res.json(db.prepare("SELECT id, email, amount, currency, status, created_at FROM orders ORDER BY created_at DESC").all());
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Boutique lancée sur le port ${port}`));
