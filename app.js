const STORAGE_KEY = "apni_dukan_owner_qr_v2";

function loadShops() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : [];
}

function saveShops() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(shops));
}

let shops = loadShops();
const params = new URLSearchParams(window.location.search);
const qrShopId = params.get("shop");

let activeShopId = qrShopId || (shops.length ? shops[0].id : null);
let isOwnerUnlocked = false;
let cart = [];

function getActiveShop() {
  if (!shops.length) return null;
  return shops.find((s) => s.id === activeShopId) || shops[0];
}

function getCustomerMenuUrl(shopId) {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?shop=${encodeURIComponent(shopId)}`;
}

function getQrImageUrl(text, size = 220) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(text)}`;
}

function getUpiPayUrl(upiId, shopName, amount = 0) {
  let uri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(shopName)}&cu=INR`;
  if (amount > 0) uri += `&am=${amount}`;
  return uri;
}

function setModeUI() {
  const ownerTopbar = document.getElementById("ownerTopbar");
  const customerTopbar = document.getElementById("customerTopbar");
  const ownerSection = document.getElementById("ownerSection");
  const customerSection = document.getElementById("customerSection");

  if (qrShopId) {
    ownerTopbar.classList.add("hidden");
    customerTopbar.classList.remove("hidden");
    ownerSection.classList.add("hidden");
    customerSection.classList.remove("hidden");
    renderCustomerMode();
  } else {
    ownerTopbar.classList.remove("hidden");
    customerTopbar.classList.add("hidden");
    ownerSection.classList.remove("hidden");
    customerSection.classList.add("hidden");
    renderShopSelector();
    renderOwnerDashboard();
    checkPinGate();
  }
}

function checkPinGate() {
  const shop = getActiveShop();
  const pinModal = document.getElementById("pinLockModal");
  const resetPanel = document.getElementById("resetPinPanel");

  if (!shop) {
    pinModal.classList.add("hidden");
    return;
  }

  if (!isOwnerUnlocked) {
    document.getElementById("pinShopLabel").textContent =
      `"${shop.name}" ka dashboard kholne ke liye PIN dalein.`;
    document.getElementById("pinInput").value = "";
    resetPanel.classList.add("hidden");
    pinModal.classList.remove("hidden");
  } else {
    pinModal.classList.add("hidden");
  }
}

function renderShopSelector() {
  const sel = document.getElementById("shopSelector");
  sel.innerHTML = "";

  if (!shops.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Koi dukaan nahi — '+ Nayi Dukaan' dabayein";
    sel.appendChild(opt);
    return;
  }

  shops.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = `${s.name} (${s.category})`;
    if (s.id === activeShopId) opt.selected = true;
    sel.appendChild(opt);
  });
}

function renderOwnerDashboard() {
  const shop = getActiveShop();

  if (!shop) {
    document.getElementById("shopCategoryBadge").textContent = "Shuruat";
    document.getElementById("activeShopName").textContent = "Abhi koi dukaan nahi jodi gayi";
    document.getElementById("activeShopUpi").textContent = "-";
    document.getElementById("activeShopPin").textContent = "-";
    document.getElementById("customerShareUrl").textContent = "-";
    document.getElementById("statItems").textContent = "0";
    document.getElementById("statSales").textContent = "₹0";
    document.getElementById("statUdhar").textContent = "₹0";
    document.getElementById("ownerItemsBody").innerHTML =
      `<tr><td colspan="4" class="muted">Pehle '+ Nayi Dukaan' par click karke apni dukaan banayein.</td></tr>`;
    document.getElementById("ordersBody").innerHTML =
      `<tr><td colspan="5" class="muted">Koi order nahi hai.</td></tr>`;
    document.getElementById("khataBody").innerHTML =
      `<tr><td colspan="5" class="muted">Khata book khali hai.</td></tr>`;
    return;
  }

  document.getElementById("shopCategoryBadge").textContent = shop.category;
  document.getElementById("activeShopName").textContent = shop.name;
  document.getElementById("activeShopUpi").textContent = shop.upi;
  document.getElementById("activeShopPin").textContent = shop.pin || "1234";
  document.getElementById("customerShareUrl").textContent = getCustomerMenuUrl(shop.id);

  const sales = shop.orders.reduce((sum, o) => sum + o.total, 0);
  const udhar = shop.khata.reduce(
    (sum, k) => (k.type === "udhar" ? sum + k.amount : sum - k.amount),
    0
  );

  document.getElementById("statItems").textContent = shop.items.length;
  document.getElementById("statSales").textContent = `₹${sales}`;
  document.getElementById("statUdhar").textContent = `₹${Math.max(0, udhar)}`;

  renderOwnerItems();
  renderOrders();
  renderKhata();
}

function renderOwnerItems() {
  const shop = getActiveShop();
  if (!shop) return;
  const q = (document.getElementById("ownerSearchItem").value || "").toLowerCase();
  const body = document.getElementById("ownerItemsBody");
  const list = shop.items.filter((i) => i.name.toLowerCase().includes(q));

  body.innerHTML = list.length
    ? list
        .map(
          (item) => `
      <tr>
        <td>${item.name}</td>
        <td>${item.unit}</td>
        <td>₹${item.price}</td>
        <td>
          <button class="btn btn-edit" onclick="editPrice(${item.id})">Rate Badlein</button>
          <button class="btn btn-danger" onclick="deleteItem(${item.id})">Hatayein</button>
        </td>
      </tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="muted">Koi item nahi mila.</td></tr>`;
}

function renderOrders() {
  const shop = getActiveShop();
  if (!shop) return;
  const body = document.getElementById("ordersBody");
  body.innerHTML = shop.orders.length
    ? shop.orders
        .map(
          (o) => `
      <tr>
        <td>${o.id}</td>
        <td>${o.customer}</td>
        <td>${o.summary}</td>
        <td><strong>₹${o.total}</strong></td>
        <td>${o.mode}</td>
      </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted">Abhi koi order nahi aaya hai.</td></tr>`;
}

function renderKhata() {
  const shop = getActiveShop();
  if (!shop) return;
  const body = document.getElementById("khataBody");
  body.innerHTML = shop.khata.length
    ? shop.khata
        .map(
          (k, idx) => `
      <tr>
        <td>${k.customer}</td>
        <td>${k.note}</td>
        <td>${k.type === "udhar" ? "🔴 Udhar" : "🟢 Jama"}</td>
        <td><strong>₹${k.amount}</strong></td>
        <td>
          <button class="btn btn-whatsapp btn-sm" onclick="sendKhataReminder(${idx})">
            💬 Reminder
          </button>
        </td>
      </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted">Khata book mein koi entry nahi hai.</td></tr>`;
}

function renderCustomerMode() {
  const shop = getActiveShop();
  const grid = document.getElementById("customerMenuGrid");

  if (!shop) {
    document.getElementById("custHeaderShopName").textContent = "Menu nahi mila";
    grid.innerHTML = `<p class="muted">Is QR link ke liye koi dukaan data nahi mila.</p>`;
    renderCart();
    return;
  }

  document.getElementById("custHeaderShopName").textContent = shop.name;
  document.getElementById("custHeaderShopCat").textContent = `${shop.category} • UPI: ${shop.upi}`;

  const q = (document.getElementById("customerSearchItem").value || "").toLowerCase();
  const list = shop.items.filter((i) => i.name.toLowerCase().includes(q));

  grid.innerHTML = list.length
    ? list
        .map(
          (item) => `
      <div class="menu-item">
        <div>
          <h4>${item.name}</h4>
          <p class="muted">₹${item.price} / ${item.unit}</p>
        </div>
        <button class="btn btn-primary" onclick="addToCart(${item.id})">+ Add</button>
      </div>`
        )
        .join("")
    : `<p class="muted">Abhi koi item uplabdh nahi hai.</p>`;

  renderCart();
}

function editPrice(itemId) {
  const shop = getActiveShop();
  const item = shop?.items.find((i) => i.id === itemId);
  if (!item) return;
  const val = prompt(`${item.name} ka naya rate (₹) likhein:`, item.price);
  if (val !== null && !isNaN(val) && Number(val) > 0) {
    item.price = Number(val);
    saveShops();
    renderOwnerDashboard();
  }
}

function deleteItem(itemId) {
  const shop = getActiveShop();
  if (!shop) return;
  shop.items = shop.items.filter((i) => i.id !== itemId);
  saveShops();
  renderOwnerDashboard();
}

function addToCart(itemId) {
  const shop = getActiveShop();
  const item = shop?.items.find((i) => i.id === itemId);
  if (!item) return;
  const existing = cart.find((c) => c.id === itemId);
  if (existing) existing.qty += 1;
  else cart.push({ ...item, qty: 1 });
  renderCart();
}

function renderCart() {
  const shop = getActiveShop();
  const cartDiv = document.getElementById("cartItems");
  const totalEl = document.getElementById("cartTotal");
  const qrBox = document.getElementById("cartQrBox");
  const qrImg = document.getElementById("cartQrImg");
  const upiLink = document.getElementById("upiIntentLink");
  const upiText = document.getElementById("cartUpiText");

  if (!shop || !cart.length) {
    cartDiv.innerHTML = `<p class="muted">Cart khali hai. Left side se item chunein.</p>`;
    totalEl.textContent = "₹0";
    qrBox.classList.add("hidden");
    return;
  }

  let total = 0;
  cartDiv.innerHTML = cart
    .map((c) => {
      const sub = c.price * c.qty;
      total += sub;
      return `<div class="cart-row">
        <span>${c.name} × ${c.qty}</span>
        <strong>₹${sub}</strong>
      </div>`;
    })
    .join("");

  totalEl.textContent = `₹${total}`;

  const mode = document.getElementById("paymentMode").value;
  if (mode === "UPI") {
    const upiUri = getUpiPayUrl(shop.upi, shop.name, total);
    qrImg.src = getQrImageUrl(upiUri, 180);
    upiLink.href = upiUri;
    upiText.textContent = `Pay to ${shop.upi} • Amount: ₹${total}`;
    qrBox.classList.remove("hidden");
  } else {
    qrBox.classList.add("hidden");
  }
}

function sendKhataReminder(index) {
  const shop = getActiveShop();
  const entry = shop?.khata[index];
  if (!entry) return;
  const label = entry.type === "udhar" ? "Baaki Udhar" : "Jama Rashi";
  const msg = `Namaste ${entry.customer} ji,\n${shop.name} se khata update:\n• Vivran: ${entry.note}\n• ${label}: ₹${entry.amount}\n• UPI: ${shop.upi}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
}

// PIN Login & Secret Recovery Reset
document.getElementById("pinLoginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const shop = getActiveShop();
  if (!shop) return;
  const entered = document.getElementById("pinInput").value.trim();
  const savedPin = shop.pin || "1234";

  if (entered === savedPin) {
    isOwnerUnlocked = true;
    document.getElementById("pinLockModal").classList.add("hidden");
  } else {
    alert("Galat PIN! Dobara koshish karein ya Recovery Code se reset karein.");
  }
});

document.getElementById("openResetPinBtn").addEventListener("click", () => {
  document.getElementById("resetPinPanel").classList.toggle("hidden");
});

document.getElementById("confirmResetPinBtn").addEventListener("click", () => {
  const shop = getActiveShop();
  if (!shop) return;
  const recoveryCheck = document.getElementById("verifyRecoveryInput").value.trim();
  const newPin = document.getElementById("newResetPinInput").value.trim();

  if (!shop.recoveryCode) {
    alert("Is dukaan ke liye Recovery Code set nahi tha.");
    return;
  }
  if (!recoveryCheck || recoveryCheck !== shop.recoveryCode) {
    alert("Galat Secret Recovery Code! Sirf dukaan ka private Recovery Code sahi hone par PIN reset hoga.");
    return;
  }
  if (!/^\d{4,6}$/.test(newPin)) {
    alert("Naya PIN 4 se 6 ank (digits) ka hona chahiye.");
    return;
  }

  shop.pin = newPin;
  saveShops();
  isOwnerUnlocked = true;
  document.getElementById("verifyRecoveryInput").value = "";
  document.getElementById("newResetPinInput").value = "";
  document.getElementById("pinLockModal").classList.add("hidden");
  renderOwnerDashboard();
  alert("✅ Recovery Code verify ho gaya aur naya PIN set ho gaya hai!");
});

document.getElementById("changePinBtn").addEventListener("click", () => {
  const shop = getActiveShop();
  if (!shop) return;
  const nextPin = prompt("Naya 4-6 digit PIN likhein:", shop.pin || "1234");
  if (nextPin && /^\d{4,6}$/.test(nextPin.trim())) {
    shop.pin = nextPin.trim();
    saveShops();
    renderOwnerDashboard();
    alert("✅ PIN update ho gaya!");
  } else if (nextPin !== null) {
    alert("Kripya sirf 4 se 6 digits dalein.");
  }
});

document.getElementById("lockOwnerBtn").addEventListener("click", () => {
  isOwnerUnlocked = false;
  checkPinGate();
});

document.getElementById("previewCustomerBtn").addEventListener("click", () => {
  const shop = getActiveShop();
  if (!shop) {
    alert("Pehle ek dukaan banayein.");
    return;
  }
  window.open(getCustomerMenuUrl(shop.id), "_blank");
});

document.getElementById("showCustomerQrBtn").addEventListener("click", () => {
  const shop = getActiveShop();
  if (!shop) {
    alert("Pehle ek dukaan banayein.");
    return;
  }
  const url = getCustomerMenuUrl(shop.id);
  document.getElementById("qrModalTitle").textContent = `${shop.name} — Grahak QR`;
  document.getElementById("customerQrImage").src = getQrImageUrl(url, 220);
  document.getElementById("customerQrUrlText").textContent = url;
  document.getElementById("customerQrModal").classList.remove("hidden");
});

document.getElementById("closeQrModalBtn").addEventListener("click", () => {
  document.getElementById("customerQrModal").classList.add("hidden");
});

const addShopModal = document.getElementById("addShopModal");
document.getElementById("openAddShopBtn").addEventListener("click", () => {
  addShopModal.classList.remove("hidden");
});
document.getElementById("closeAddShopBtn").addEventListener("click", () => {
  addShopModal.classList.add("hidden");
});

document.getElementById("newShopForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("newShopName").value.trim();
  const category = document.getElementById("newShopCategory").value;
  const upi = document.getElementById("newShopUpi").value.trim();
  const phone = document.getElementById("newShopPhone").value.trim();
  const pinRaw = document.getElementById("newShopPin").value.trim();
  const recoveryCode = document.getElementById("newShopRecovery").value.trim();

  if (!recoveryCode) {
    alert("Kripya PIN reset ke liye ek Secret Recovery Code zaroor set karein.");
    return;
  }

  const pin = /^\d{4,6}$/.test(pinRaw) ? pinRaw : "1234";
  const id =
    name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Math.floor(10 + Math.random() * 90);

  shops.push({ id, name, category, upi, phone, pin, recoveryCode, items: [], orders: [], khata: [] });
  activeShopId = id;
  isOwnerUnlocked = true;
  cart = [];
  saveShops();
  e.target.reset();
  document.getElementById("newShopPin").value = "1234";
  addShopModal.classList.add("hidden");
  renderShopSelector();
  renderOwnerDashboard();
});

document.getElementById("shopSelector").addEventListener("change", (e) => {
  if (!e.target.value) return;
  activeShopId = e.target.value;
  isOwnerUnlocked = false;
  cart = [];
  renderOwnerDashboard();
  checkPinGate();
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
  });
});

document.getElementById("ownerSearchItem").addEventListener("input", renderOwnerItems);
document.getElementById("customerSearchItem").addEventListener("input", renderCustomerMode);
document.getElementById("paymentMode").addEventListener("change", renderCart);

document.getElementById("addItemForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const shop = getActiveShop();
  if (!shop) return;
  const name = document.getElementById("itemName").value.trim();
  const price = Number(document.getElementById("itemPrice").value);
  const unit = document.getElementById("itemUnit").value.trim();
  shop.items.push({ id: Date.now(), name, price, unit });
  saveShops();
  e.target.reset();
  renderOwnerDashboard();
});

document.getElementById("addKhataForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const shop = getActiveShop();
  if (!shop) return;
  const customer = document.getElementById("khataCustomer").value.trim();
  const note = document.getElementById("khataNote").value.trim();
  const amount = Number(document.getElementById("khataAmount").value);
  const type = document.getElementById("khataType").value;
  shop.khata.unshift({ customer, note, amount, type });
  saveShops();
  e.target.reset();
  renderOwnerDashboard();
});

document.getElementById("placeOrderForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const shop = getActiveShop();
  if (!shop || !cart.length) {
    alert("Pehle cart mein item jodein!");
    return;
  }
  const customer = document.getElementById("custName").value.trim();
  const mode = document.getElementById("paymentMode").value;
  const total = cart.reduce((sum, c) => sum + c.price * c.qty, 0);
  const summary = cart.map((c) => `${c.name} x${c.qty}`).join(", ");

  shop.orders.unshift({
    id: `ORD-${Math.floor(100 + Math.random() * 900)}`,
    customer,
    summary,
    total,
    mode
  });

  if (mode === "Udhar") {
    shop.khata.unshift({ customer, note: `Order: ${summary}`, amount: total, type: "udhar" });
  }

  saveShops();
  cart = [];
  e.target.reset();
  renderCart();
  alert(`✅ Order place ho gaya! Kul rashi: ₹${total} (${mode}).`);
});

document.getElementById("whatsappOrderBtn").addEventListener("click", () => {
  const shop = getActiveShop();
  if (!shop || !cart.length) {
    alert("Pehle cart mein item jodein!");
    return;
  }
  const customer = document.getElementById("custName").value.trim() || "Grahak";
  const total = cart.reduce((sum, c) => sum + c.price * c.qty, 0);
  const lines = cart.map((c) => `• ${c.name} × ${c.qty} = ₹${c.price * c.qty}`).join("\n");
  const msg = `Naya Order — ${shop.name}\nGrahak: ${customer}\n\n${lines}\n\nKul Rashi: ₹${total}`;
  const phone = shop.phone ? shop.phone.replace(/[^0-9]/g, "") : "";
  window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, "_blank");
});

document.getElementById("exportDataBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(shops, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "apnidukan-backup.json";
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("clearAllDataBtn").addEventListener("click", () => {
  if (confirm("Kya aap waqai saara data delete karna chahte hain?")) {
    localStorage.removeItem(STORAGE_KEY);
    shops = [];
    activeShopId = null;
    isOwnerUnlocked = false;
    cart = [];
    setModeUI();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

setModeUI();