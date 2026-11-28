let products = [];
const cart = {};
const money = cents => (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

async function init() {
  const response = await fetch("/api/products");
  products = await response.json();
  document.querySelector("#products").innerHTML = products.map(p => `
    <article class="product">
      <h3>${p.name}</h3><p>${p.description}</p><strong>${money(p.price)}</strong>
      <p>Stock : ${p.stock}</p>
      <button ${p.stock < 1 ? "disabled" : ""} onclick="add('${p.id}')">Ajouter au panier</button>
    </article>`).join("");
  renderCart();
}
function add(id) {
  cart[id] = (cart[id] || 0) + 1;
  renderCart();
}
function renderCart() {
  const rows = Object.entries(cart).filter(([,q]) => q > 0);
  const items = rows.map(([id,q]) => {
    const p = products.find(x => x.id === id);
    return { p, q };
  });
  document.querySelector("#cart").innerHTML = items.length
    ? items.map(({p,q}) => `<div class="line"><span>${p.name} × ${q}</span><span>${money(p.price*q)}</span></div>`).join("")
    : "Ton panier est vide.";
  document.querySelector("#total").textContent =
    "Total : " + money(items.reduce((sum,{p,q}) => sum+p.price*q,0));
}
document.querySelector("#pay").addEventListener("click", async () => {
  const message = document.querySelector("#message");
  const items = Object.entries(cart).map(([id,quantity]) => ({id,quantity}));
  if (!items.length) { message.textContent = "Ajoute d'abord un produit."; return; }
  message.textContent = "Préparation du paiement…";
  try {
    const response = await fetch("/api/checkout", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({items})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Erreur de paiement.");
    window.location.href = data.url;
  } catch (error) { message.textContent = error.message; }
});
init().catch(() => document.querySelector("#products").textContent = "Impossible de charger les produits.");
