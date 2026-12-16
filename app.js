const STORAGE_KEY = "apnidukan_v2_data";
let state = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"shops":[]}');
let activeShopId = null;
let isOwnerUnlocked = false;
let cart = [];
let selectedCategory = "सभी";
let pendingPhotoDataUrl = "";
let currentBillOrder = null;

const $ = (id) => document.getElementById(id);
const saveState = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
const getActiveShop = () => state.shops.find((s) => s.id === activeShopId) || null;

// फ़ोटो को ऑटो-कंप्रेस करें ताकि पेज तेज़ खुले और स्टोरेज न भरे
function compressImage(file, maxWidth = 640, quality = 0.72) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function init() {
  const params = new URLSearchParams(window.location.search);
  const urlShopId = params.get("shop");

  if (urlShopId && state.shops.some((s) => s.id === urlShopId)) {
    activeShopId = urlShopId;
    isOwnerUnlocked = false;
  } else if (state.shops.length > 0) {
    activeShopId = state.shops[0].id;
  }
  renderAll();
}

function renderAll() {
  const shop = getActiveShop();
  renderExistingShops();

  if (!shop) {
    $("setupSection").classList.remove("hidden");
    $("pinUnlockSection").classList.add("hidden");
    $("ownerDashboard").classList.add("hidden");
    $("customerView").classList.add("hidden");
    $("stickyCartBar").classList.add("hidden");
    $("headerShopName").textContent = "ApniDukan";
    $("modeSwitchBtn").classList.add("hidden");
    return;
  }

  $("headerShopName").textContent = shop.name;
  $("modeSwitchBtn").classList.remove("hidden");

  if (isOwnerUnlocked) {
    $("setupSection").classList.add("hidden");
    $("pinUnlockSection").classList.add("hidden");
    $("customerView").classList.add("hidden");
    $("stickyCartBar").classList.add("hidden");
    $("ownerDashboard").classList.remove("hidden");
    $("modeSwitchBtn").textContent = "👀 ग्राहक व्यू";
    renderOwnerDashboard(shop);
  } else {
    $("setupSection").classList.add("hidden");
    $("ownerDashboard").classList.add("hidden");
    $("customerView").classList.remove("hidden");
    $("modeSwitchBtn").textContent = "🔒 दुकानदार लॉगिन";
    renderCustomerView(shop);
  }
}

function renderExistingShops() {
  const wrap = $("existingShopsWrap");
  wrap.innerHTML = "";
  state.shops.forEach((s) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (s.id === activeShopId ? " active" : "");
    btn.textContent = "🏪 " + s.name;
    btn.onclick = () => {
      activeShopId = s.id;
      isOwnerUnlocked = false;
      cart = [];
      renderAll();
    };
    wrap.appendChild(btn);
  });
}

// नई दुकान बनाना
$("createShopForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const newShop = {
    id: "shop_" + Date.now().toString(36),
    name: $("shopNameInput").value.trim(),
    upi: $("shopUpiInput").value.trim(),
    phone: $("shopPhoneInput").value.trim(),
    pin: $("shopPinInput").value.trim(),
    recoveryCode: $("shopRecoveryInput").value.trim(),
    items: [],
    orders: []
  };
  state.shops.push(newShop);
  activeShopId = newShop.id;
  isOwnerUnlocked = true;
  saveState();
  e.target.reset();
  renderAll();
});

// मोड स्विच और PIN लॉगिन
$("modeSwitchBtn").addEventListener("click", () => {
  if (isOwnerUnlocked) {
    isOwnerUnlocked = false;
    renderAll();
  } else {
    $("pinUnlockSection").classList.toggle("hidden");
    $("unlockPinInput").focus();
  }
});

$("unlockBtn").addEventListener("click", () => {
  const shop = getActiveShop();
  if (!shop) return;
  if ($("unlockPinInput").value.trim() === shop.pin) {
    isOwnerUnlocked = true;
    $("unlockPinInput").value = "";
    renderAll();
  } else {
    alert("गलत PIN! कृपया सही PIN डालें या Secret Recovery Code से रीसेट करें।");
  }
});

$("resetPinBtn").addEventListener("click", () => {
  const shop = getActiveShop();
  if (!shop) return;
  const code = $("verifyRecoveryInput").value.trim();
  const newPin = $("newPinInput").value.trim();
  if (code === shop.recoveryCode && newPin.length === 4) {
    shop.pin = newPin;
    saveState();
    isOwnerUnlocked = true;
    alert("नया PIN सेव हो गया!");
    renderAll();
  } else {
    alert("Secret Recovery Code गलत है या नया PIN 4 अंकों का नहीं है।");
  }
});

// टैब बदलना
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    $(btn.dataset.tab).classList.remove("hidden");
  });
});

// फ़ोटो प्रीव्यू और कंप्रेस
$("itemPhotoInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  pendingPhotoDataUrl = await compressImage(file);
  $("photoPreviewImg").src = pendingPhotoDataUrl;
  $("photoPreviewWrap").classList.remove("hidden");
});

$("clearPhotoBtn").addEventListener("click", () => {
  pendingPhotoDataUrl = "";
  $("itemPhotoInput").value = "";
  $("photoPreviewWrap").classList.add("hidden");
});

// आइटम जोड़ना
$("addItemForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const shop = getActiveShop();
  if (!shop) return;
  shop.items.push({
    id: "item_" + Date.now().toString(36),
    name: $("itemNameInput").value.trim(),
    price: Number($("itemPriceInput").value),
    category: $("itemCategoryInput").value,
    photo: pendingPhotoDataUrl,
    inStock: true
  });
  saveState();
  pendingPhotoDataUrl = "";
  $("photoPreviewWrap").classList.add("hidden");
  e.target.reset();
  renderOwnerDashboard(shop);
});

function renderOwnerDashboard(shop) {
  const totalSales = shop.orders.reduce((sum, o) => sum + o.total, 0);
  const pendingSales = shop.orders
    .filter((o) => o.status !== "Paid")
    .reduce((sum, o) => sum + o.total, 0);

  $("kpiOrders").textContent = shop.orders.length;
  $("kpiSales").textContent = "₹" + totalSales;
  $("kpiPending").textContent = "₹" + pendingSales;

  // दुकानदार मेनू ग्रिड
  const menuGrid = $("ownerMenuGrid");
  menuGrid.innerHTML = shop.items.length ? "" : "<p class='muted'>अभी कोई आइटम नहीं जुड़ा है। ऊपर से जोड़ें।</p>";
  shop.items.forEach((item) => {
    const card = document.createElement("div");
    card.className = "item-card";
    card.innerHTML = `
      <div class="item-media">
        ${item.photo ? `<img src="${item.photo}" alt="${item.name}">` : `<span class="item-fallback">${item.name.slice(0, 2).toUpperCase()}</span>`}
        <span class="price-pill">₹${item.price}</span>
        ${!item.inStock ? `<span class="stock-badge">Out of Stock</span>` : ""}
      </div>
      <div class="item-body">
        <div>
          <div class="item-title">${item.name}</div>
          <div class="item-cat">${item.category}</div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-sm btn-secondary" data-toggle="${item.id}">${item.inStock ? "Stock बंद" : "Stock चालू"}</button>
          <button type="button" class="btn btn-sm btn-danger" data-del="${item.id}">हटाएं</button>
        </div>
      </div>
    `;
    menuGrid.appendChild(card);
  });

  menuGrid.querySelectorAll("[data-toggle]").forEach((btn) => {
    btn.onclick = () => {
      const it = shop.items.find((i) => i.id === btn.dataset.toggle);
      if (it) { it.inStock = !it.inStock; saveState(); renderOwnerDashboard(shop); }
    };
  });

  menuGrid.querySelectorAll("[data-del]").forEach((btn) => {
    btn.onclick = () => {
      shop.items = shop.items.filter((i) => i.id !== btn.dataset.del);
      saveState();
      renderOwnerDashboard(shop);
    };
  });

  // ऑर्डर और बिल लिस्ट
  const ordersList = $("ordersList");
  ordersList.innerHTML = shop.orders.length ? "" : "<p class='muted'>अभी कोई ऑर्डर नहीं आया है।</p>";
  [...shop.orders].reverse().forEach((ord) => {
    const row = document.createElement("div");
    row.className = "order-row" + (ord.status === "Paid" ? " paid" : "");
    row.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong>#${ord.billNo} • ${ord.customerName || "ग्राहक"}</strong>
        <span class="badge ${ord.status === "Paid" ? "paid" : ""}">${ord.paymentMode} • ${ord.status}</span>
      </div>
      <div class="muted">${ord.items.map((i) => `${i.name} x${i.qty}`).join(", ")}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong>कुल: ₹${ord.total}</strong>
        <div class="btn-row" style="margin-top:0;">
          <button type="button" class="btn btn-sm btn-primary" data-bill="${ord.id}">🧾 बिल देखें</button>
          ${ord.status !== "Paid" ? `<button type="button" class="btn btn-sm btn-upi" data-paid="${ord.id}">✅ Paid करें</button>` : ""}
        </div>
      </div>
    `;
    ordersList.appendChild(row);
  });

  ordersList.querySelectorAll("[data-bill]").forEach((btn) => {
    btn.onclick = () => {
      const ord = shop.orders.find((o) => o.id === btn.dataset.bill);
      if (ord) openBillModal(shop, ord);
    };
  });

  ordersList.querySelectorAll("[data-paid]").forEach((btn) => {
    btn.onclick = () => {
      const ord = shop.orders.find((o) => o.id === btn.dataset.paid);
      if (ord) { ord.status = "Paid"; saveState(); renderOwnerDashboard(shop); }
    };
  });

  // QR कार्ड अपडेट
  const baseUrl = window.location.origin + window.location.pathname;
  const menuLink = `${baseUrl}?shop=${encodeURIComponent(shop.id)}`;
  const upiUri = `upi://pay?pa=${encodeURIComponent(shop.upi)}&pn=${encodeURIComponent(shop.name)}&cu=INR`;

  $("qrShopTitle").textContent = shop.name;
  $("upiQrShopTitle").textContent = shop.name;
  $("menuUrlText").textContent = menuLink;
  $("upiIdDisplay").textContent = "UPI: " + shop.upi;
  $("menuQrImg").src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(menuLink)}`;
  $("upiQrImg").src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiUri)}`;

  $("settingsInfoText").textContent = `दुकान: ${shop.name} | UPI: ${shop.upi} | कुल आइटम: ${shop.items.length}`;
}

$("copyMenuLinkBtn").addEventListener("click", () => {
  navigator.clipboard.writeText($("menuUrlText").textContent);
  alert("ग्राहक मेनू लिंक कॉपी हो गया!");
});

$("switchToCustomerBtn").addEventListener("click", () => { isOwnerUnlocked = false; renderAll(); });
$("lockShopBtn").addEventListener("click", () => { isOwnerUnlocked = false; renderAll(); });

// ग्राहक व्यू और कार्ट
function renderCustomerView(shop) {
  const categories = ["सभी", ...new Set(shop.items.map((i) => i.category))];
  const chipWrap = $("categoryChips");
  chipWrap.innerHTML = "";
  categories.forEach((cat) => {
    const c = document.createElement("button");
    c.type = "button";
    c.className = "chip" + (selectedCategory === cat ? " active" : "");
    c.textContent = cat;
    c.onclick = () => { selectedCategory = cat; renderCustomerView(shop); };
    chipWrap.appendChild(c);
  });

  const query = $("customerSearchInput").value.trim().toLowerCase();
  const filtered = shop.items.filter((item) => {
    const catOk = selectedCategory === "सभी" || item.category === selectedCategory;
    const textOk = !query || item.name.toLowerCase().includes(query);
    return catOk && textOk;
  });

  const grid = $("customerMenuGrid");
  grid.innerHTML = filtered.length ? "" : "<p class='muted'>कोई आइटम नहीं मिला।</p>";
  filtered.forEach((item) => {
    const inCart = cart.find((c) => c.id === item.id);
    const card = document.createElement("div");
    card.className = "item-card";
    card.innerHTML = `
      <div class="item-media">
        ${item.photo ? `<img src="${item.photo}" alt="${item.name}">` : `<span class="item-fallback">${item.name.slice(0, 2).toUpperCase()}</span>`}
        <span class="price-pill">₹${item.price}</span>
        ${!item.inStock ? `<span class="stock-badge">उपलब्ध नहीं</span>` : ""}
      </div>
      <div class="item-body">
        <div>
          <div class="item-title">${item.name}</div>
          <div class="item-cat">${item.category}</div>
        </div>
        ${
          !item.inStock
            ? `<button class="btn btn-secondary btn-sm" disabled>Out of Stock</button>`
            : inCart
            ? `<div class="qty-control">
                 <button type="button" data-dec="${item.id}">-</button>
                 <span>${inCart.qty}</span>
                 <button type="button" data-inc="${item.id}">+</button>
               </div>`
            : `<button type="button" class="btn btn-primary btn-sm" data-add="${item.id}">+ Add</button>`
        }
      </div>
    `;
    grid.appendChild(card);
  });

  grid.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => updateCart(shop, b.dataset.add, 1)));
  grid.querySelectorAll("[data-inc]").forEach((b) => (b.onclick = () => updateCart(shop, b.dataset.inc, 1)));
  grid.querySelectorAll("[data-dec]").forEach((b) => (b.onclick = () => updateCart(shop, b.dataset.dec, -1)));

  renderCart(shop);
}

$("customerSearchInput").addEventListener("input", () => {
  const shop = getActiveShop();
  if (shop) renderCustomerView(shop);
});

function updateCart(shop, itemId, delta) {
  const item = shop.items.find((i) => i.id === itemId);
  if (!item) return;
  const existing = cart.find((c) => c.id === itemId);
  if (existing) {
    existing.qty += delta;
    if (existing.qty <= 0) cart = cart.filter((c) => c.id !== itemId);
  } else if (delta > 0) {
    cart.push({ id: item.id, name: item.name, price: item.price, qty: 1 });
  }
  renderCustomerView(shop);
}

function renderCart(shop) {
  const count = cart.reduce((s, i) => s + i.qty, 0);
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);

  if (count === 0) {
    $("checkoutCard").classList.add("hidden");
    $("stickyCartBar").classList.add("hidden");
    return;
  }

  $("checkoutCard").classList.remove("hidden");
  $("stickyCartBar").classList.remove("hidden");
  $("stickyCartSummary").textContent = `${count} आइटम | ₹${total}`;
  $("cartTotalAmount").textContent = "₹" + total;

  $("cartItemsList").innerHTML = cart
    .map((c) => `<div class="bill-line"><span>${c.name} × ${c.qty}</span><strong>₹${c.price * c.qty}</strong></div>`)
    .join("");

  const mode = $("paymentModeSelect").value;
  if (mode === "UPI") {
    $("upiPayBox").classList.remove("hidden");
    $("checkoutUpiId").textContent = shop.upi;
    $("upiDeepLink").href = `upi://pay?pa=${encodeURIComponent(shop.upi)}&pn=${encodeURIComponent(shop.name)}&am=${total}&cu=INR`;
  } else {
    $("upiPayBox").classList.add("hidden");
  }
}

$("paymentModeSelect").addEventListener("change", () => {
  const shop = getActiveShop();
  if (shop) renderCart(shop);
});

// ऑर्डर प्लेस करें और तुरंत बिल दिखाएं
$("placeOrderBtn").addEventListener("click", () => {
  const shop = getActiveShop();
  if (!shop || cart.length === 0) return;

  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const mode = $("paymentModeSelect").value;
  const newOrder = {
    id: "ord_" + Date.now().toString(36),
    billNo: "AD-" + String(shop.orders.length + 101),
    customerName: $("customerNameInput").value.trim() || "ग्राहक",
    items: [...cart],
    total,
    paymentMode: mode,
    status: mode === "Cash" ? "Paid" : "Pending",
    createdAt: new Date().toLocaleString("hi-IN")
  };

  shop.orders.push(newOrder);
  saveState();
  cart = [];
  $("customerNameInput").value = "";
  renderCustomerView(shop);
  openBillModal(shop, newOrder);
});

// डिजिटल बिल मोडल और WhatsApp शेयर
function openBillModal(shop, order) {
  currentBillOrder = { shop, order };
  $("billShopName").textContent = shop.name;
  $("billMeta").textContent = `बिल नं: ${order.billNo} | ${order.createdAt} | ग्राहक: ${order.customerName}`;
  $("billBody").innerHTML = order.items
    .map((i) => `<div class="bill-line"><span>${i.name} × ${i.qty}</span><span>₹${i.price * i.qty}</span></div>`)
    .join("");
  $("billTotal").textContent = `कुल राशि: ₹${order.total}`;
  $("billPaymentStatus").textContent = `${order.paymentMode} (${order.status})`;
  $("billModal").classList.remove("hidden");
}

$("whatsappBillBtn").addEventListener("click", () => {
  if (!currentBillOrder) return;
  const { shop, order } = currentBillOrder;
  const lines = [
    `*${shop.name} - डिजिटल बिल*`,
    `बिल नं: ${order.billNo}`,
    `तारीख: ${order.createdAt}`,
    `ग्राहक: ${order.customerName}`,
    `----------------------`,
    ...order.items.map((i) => `${i.name} x${i.qty} = ₹${i.price * i.qty}`),
    `----------------------`,
    `*कुल राशि: ₹${order.total}*`,
    `पेमेंट: ${order.paymentMode} (${order.status})`,
    `धन्यवाद!`
  ].join("\n");

  const phone = shop.phone ? `91${shop.phone}` : "";
  const url = phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(lines)}`
    : `https://wa.me/?text=${encodeURIComponent(lines)}`;
  window.open(url, "_blank");
});

$("closeBillBtn").addEventListener("click", () => $("billModal").classList.add("hidden"));

init();