import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  onSnapshot,
  arrayUnion
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAR9GGpmiRiUCJGwRYMvLq79HiagkDEcrg",
  authDomain: "apni-dukan-pro.firebaseapp.com",
  projectId: "apni-dukan-pro",
  storageBucket: "apni-dukan-pro.firebasestorage.app",
  messagingSenderId: "305181090278",
  appId: "1:305181090278:web:d0df712644f98203573627",
  measurementId: "G-FZL2CS7Y46"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const shopsCol = collection(db, "shops");
const appFeedbackCol = collection(db, "app_feedbacks");

const CACHE_KEY = "apnidukan_pro_cache_v4";
let state = { shops: [] };
try {
  const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || '{"shops":[]}');
  if (Array.isArray(saved.shops)) state.shops = saved.shops;
} catch (_) {
  state.shops = [];
}

let activeShopId = null;
let unlockedShopId = null;
let authScreenMode = "register";
let cart = [];
let selectedCategory = "सभी";
let pendingPhotoDataUrl = "";
let currentBillOrder = null;
let unsubscribeShops = null;

const $ = (id) => document.getElementById(id);

function saveCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(state));
  } catch (_) {}
}

function getActiveShop() {
  if (!activeShopId) return null;
  return state.shops.find((s) => s.id === activeShopId) || null;
}

function isCurrentShopUnlocked() {
  return Boolean(activeShopId && unlockedShopId === activeShopId);
}

function syncUrlShopId(shopId) {
  try {
    const url = new URL(window.location.href);
    if (shopId) {
      url.searchParams.set("shop", shopId);
    } else {
      url.searchParams.delete("shop");
    }
    window.history.replaceState({}, "", url.toString());
  } catch (_) {}
}

function setAuthScreenMode(mode) {
  authScreenMode = mode === "login" ? "login" : "register";
  if ($("registerPane")) $("registerPane").classList.toggle("hidden", authScreenMode !== "register");
  if ($("existingLoginPane")) $("existingLoginPane").classList.toggle("hidden", authScreenMode !== "login");
  if ($("showRegisterModeBtn")) {
    $("showRegisterModeBtn").classList.toggle("btn-primary", authScreenMode === "register");
    $("showRegisterModeBtn").classList.toggle("btn-secondary", authScreenMode !== "register");
  }
  if ($("showLoginModeBtn")) {
    $("showLoginModeBtn").classList.toggle("btn-primary", authScreenMode === "login");
    $("showLoginModeBtn").classList.toggle("btn-secondary", authScreenMode !== "login");
  }
}

function performOwnerLogout() {
  unlockedShopId = null;
  activeShopId = null;
  cart = [];
  selectedCategory = "सभी";
  authScreenMode = "login";
  syncUrlShopId(null);
  if ($("unlockPinInput")) $("unlockPinInput").value = "";
  if ($("gatewayPinInput")) $("gatewayPinInput").value = "";
  if ($("pinUnlockSection")) $("pinUnlockSection").classList.add("hidden");
  renderAll();
}

function startRealtimeSync() {
  if (typeof unsubscribeShops === "function") unsubscribeShops();
  const urlShopId = new URLSearchParams(window.location.search).get("shop");
  if (urlShopId) activeShopId = urlShopId;

  unsubscribeShops = onSnapshot(
    shopsCol,
    (snapshot) => {
      state.shops = snapshot.docs.map((d) => {
        const data = d.data() || {};
        return {
          id: d.id,
          name: String(data.name || "दुकान"),
          upi: String(data.upi || ""),
          phone: String(data.phone || ""),
          pin: String(data.pin || ""),
          recoveryCode: String(data.recoveryCode || ""),
          items: Array.isArray(data.items) ? data.items : [],
          orders: Array.isArray(data.orders) ? data.orders : [],
          feedbacks: Array.isArray(data.feedbacks) ? data.feedbacks : []
        };
      });
      saveCache();
      if (activeShopId && !state.shops.some((s) => s.id === activeShopId)) {
        activeShopId = null;
        if (unlockedShopId && !state.shops.some((s) => s.id === unlockedShopId)) unlockedShopId = null;
      }
      renderAll();
    },
    (err) => console.error("Firestore sync error:", err)
  );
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
    if ($("topLogoutBtn")) $("topLogoutBtn").classList.add("hidden");
    setAuthScreenMode(authScreenMode);
    return;
  }

  $("headerShopName").textContent = shop.name;
  $("modeSwitchBtn").classList.remove("hidden");

  if (isCurrentShopUnlocked()) {
    $("setupSection").classList.add("hidden");
    $("pinUnlockSection").classList.add("hidden");
    $("customerView").classList.add("hidden");
    $("stickyCartBar").classList.add("hidden");
    $("ownerDashboard").classList.remove("hidden");
    $("modeSwitchBtn").textContent = "ग्राहक व्यू";
    if ($("topLogoutBtn")) $("topLogoutBtn").classList.remove("hidden");
    renderOwnerDashboard(shop);
  } else {
    $("setupSection").classList.add("hidden");
    $("ownerDashboard").classList.add("hidden");
    $("customerView").classList.remove("hidden");
    $("modeSwitchBtn").textContent = "दुकानदार लॉगिन";
    if ($("topLogoutBtn")) $("topLogoutBtn").classList.add("hidden");
    renderCustomerView(shop);
  }
}

function renderExistingShops() {
  const wrap = $("existingShopsWrap");
  if (!wrap) return;
  wrap.innerHTML = "";
  if (!state.shops.length) {
    wrap.innerHTML = "<p class='muted'>अभी कोई रजिस्टर्ड दुकान नहीं है। पहले नया स्टोर रजिस्टर करें।</p>";
    return;
  }
  state.shops.forEach((s) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (s.id === activeShopId ? " active" : "");
    btn.textContent = s.name;
    btn.onclick = () => {
      activeShopId = s.id;
      if (unlockedShopId !== s.id) unlockedShopId = null;
      renderExistingShops();
    };
    wrap.appendChild(btn);
  });
}

if ($("showRegisterModeBtn")) {
  $("showRegisterModeBtn").addEventListener("click", () => {
    activeShopId = null;
    unlockedShopId = null;
    syncUrlShopId(null);
    setAuthScreenMode("register");
    renderAll();
  });
}

if ($("showLoginModeBtn")) {
  $("showLoginModeBtn").addEventListener("click", () => {
    unlockedShopId = null;
    if (!activeShopId && state.shops.length > 0) activeShopId = state.shops[0].id;
    setAuthScreenMode("login");
    renderAll();
  });
}

if ($("gatewayUnlockBtn")) {
  $("gatewayUnlockBtn").addEventListener("click", () => {
    const shop = getActiveShop();
    if (!shop) return alert("पहले अपनी दुकान चुनें।");
    if ($("gatewayPinInput").value.trim() === String(shop.pin)) {
      unlockedShopId = shop.id;
      $("gatewayPinInput").value = "";
      syncUrlShopId(shop.id);
      renderAll();
    } else {
      alert("इस दुकान का PIN गलत है।");
    }
  });
}

if ($("gatewayResetPinBtn")) {
  $("gatewayResetPinBtn").addEventListener("click", async () => {
    const shop = getActiveShop();
    if (!shop) return;
    const code = $("gatewayRecoveryInput").value.trim();
    const newPin = $("gatewayNewPinInput").value.trim();
    if (code === String(shop.recoveryCode) && newPin.length === 4) {
      await updateDoc(doc(db, "shops", shop.id), { pin: newPin });
      unlockedShopId = shop.id;
      $("gatewayRecoveryInput").value = "";
      $("gatewayNewPinInput").value = "";
      syncUrlShopId(shop.id);
      alert("नया PIN सेव हो गया।");
      renderAll();
    } else {
      alert("Secret Recovery Code गलत है या PIN 4 अंकों का नहीं है।");
    }
  });
}

$("createShopForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const shopId = "shop_" + Date.now().toString(36);
    const newShop = {
      name: $("shopNameInput").value.trim(),
      upi: $("shopUpiInput").value.trim(),
      phone: $("shopPhoneInput").value.trim(),
      pin: $("shopPinInput").value.trim(),
      recoveryCode: $("shopRecoveryInput").value.trim(),
      items: [],
      orders: [],
      feedbacks: []
    };
    await setDoc(doc(db, "shops", shopId), newShop);
    activeShopId = shopId;
    unlockedShopId = shopId;
    cart = [];
    syncUrlShopId(shopId);
    e.target.reset();
    renderAll();
  } catch (err) {
    alert("दुकान सेव नहीं हो सकी: " + err.message);
  }
});

$("modeSwitchBtn").addEventListener("click", () => {
  if (isCurrentShopUnlocked()) {
    unlockedShopId = null;
    renderAll();
  } else {
    $("pinUnlockSection").classList.toggle("hidden");
    $("unlockPinInput").value = "";
    $("unlockPinInput").focus();
  }
});

if ($("topLogoutBtn")) $("topLogoutBtn").addEventListener("click", performOwnerLogout);
if ($("logoutOwnerBtn")) $("logoutOwnerBtn").addEventListener("click", performOwnerLogout);
if ($("switchToCustomerBtn")) {
  $("switchToCustomerBtn").addEventListener("click", () => {
    unlockedShopId = null;
    renderAll();
  });
}
if ($("newShopBtn")) {
  $("newShopBtn").addEventListener("click", () => {
    activeShopId = null;
    unlockedShopId = null;
    cart = [];
    authScreenMode = "register";
    syncUrlShopId(null);
    renderAll();
  });
}

$("unlockBtn").addEventListener("click", () => {
  const shop = getActiveShop();
  if (!shop) return;
  if ($("unlockPinInput").value.trim() === String(shop.pin)) {
    unlockedShopId = shop.id;
    $("unlockPinInput").value = "";
    $("pinUnlockSection").classList.add("hidden");
    renderAll();
  } else {
    alert("PIN गलत है।");
  }
});

$("resetPinBtn").addEventListener("click", async () => {
  const shop = getActiveShop();
  if (!shop) return;
  const code = $("verifyRecoveryInput").value.trim();
  const newPin = $("newPinInput").value.trim();
  if (code === String(shop.recoveryCode) && newPin.length === 4) {
    await updateDoc(doc(db, "shops", shop.id), { pin: newPin });
    unlockedShopId = shop.id;
    $("pinUnlockSection").classList.add("hidden");
    alert("नया PIN सेव हो गया।");
    renderAll();
  } else {
    alert("Recovery Code या 4 अंकों का PIN जांचें।");
  }
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    $(btn.dataset.tab).classList.remove("hidden");
  });
});

function compressImage(file, maxWidth = 640, quality = 0.72) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / (img.width || maxWidth));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round((img.width || maxWidth) * scale));
        canvas.height = Math.max(1, Math.round((img.height || maxWidth) * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => resolve("");
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

$("itemPhotoInput").addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  pendingPhotoDataUrl = await compressImage(file);
  if (pendingPhotoDataUrl) {
    $("photoPreviewImg").src = pendingPhotoDataUrl;
    $("photoPreviewWrap").classList.remove("hidden");
  }
});

$("clearPhotoBtn").addEventListener("click", () => {
  pendingPhotoDataUrl = "";
  $("itemPhotoInput").value = "";
  $("photoPreviewWrap").classList.add("hidden");
});

$("addItemForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const shop = getActiveShop();
  if (!shop) return;
  const newItem = {
    id: "item_" + Date.now().toString(36),
    name: $("itemNameInput").value.trim(),
    price: Number($("itemPriceInput").value),
    category: $("itemCategoryInput").value,
    photo: pendingPhotoDataUrl,
    inStock: true
  };
  await updateDoc(doc(db, "shops", shop.id), { items: arrayUnion(newItem) });
  pendingPhotoDataUrl = "";
  $("photoPreviewWrap").classList.add("hidden");
  e.target.reset();
});

function getAverageRating(feedbacks) {
  if (!Array.isArray(feedbacks) || !feedbacks.length) return "0.0 ★";
  const avg = feedbacks.reduce((sum, f) => sum + (Number(f.rating) || 0), 0) / feedbacks.length;
  return `${avg.toFixed(1)} ★ (${feedbacks.length})`;
}

function renderOwnerDashboard(shop) {
  const orders = shop.orders || [];
  const items = shop.items || [];
  const feedbacks = shop.feedbacks || [];
  const totalSales = orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  $("kpiOrders").textContent = orders.length;
  $("kpiSales").textContent = "₹" + totalSales.toLocaleString("en-IN");
  $("kpiRating").textContent = getAverageRating(feedbacks);

  const menuGrid = $("ownerMenuGrid");
  menuGrid.innerHTML = items.length ? "" : "<p class='muted'>अभी कोई आइटम नहीं जुड़ा है।</p>";
  items.forEach((item) => {
    const card = document.createElement("div");
    card.className = "item-card";
    card.innerHTML = `
      <div class="item-media">
        ${item.photo ? `<img src="${item.photo}" alt="${item.name}">` : `<span class="item-fallback">${String(item.name || "AD").slice(0, 2).toUpperCase()}</span>`}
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
      </div>`;
    menuGrid.appendChild(card);
  });

  menuGrid.querySelectorAll("[data-toggle]").forEach((btn) => {
    btn.onclick = async () => {
      const updated = items.map((i) => (i.id === btn.dataset.toggle ? { ...i, inStock: !i.inStock } : i));
      await updateDoc(doc(db, "shops", shop.id), { items: updated });
    };
  });

  menuGrid.querySelectorAll("[data-del]").forEach((btn) => {
    btn.onclick = async () => {
      const updated = items.filter((i) => i.id !== btn.dataset.del);
      await updateDoc(doc(db, "shops", shop.id), { items: updated });
    };
  });

  const ordersList = $("ordersList");
  ordersList.innerHTML = orders.length ? "" : "<p class='muted'>अभी कोई ऑर्डर नहीं आया है।</p>";
  [...orders].reverse().forEach((ord) => {
    const row = document.createElement("div");
    row.className = "order-row" + (ord.status === "Paid" ? " paid" : "");
    row.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong>#${ord.billNo} • ${ord.customerName || "ग्राहक"}</strong>
        <span class="badge ${ord.status === "Paid" ? "paid" : ""}">${ord.paymentMode} • ${ord.status}</span>
      </div>
      <div class="muted">${(ord.items || []).map((i) => `${i.name} × ${i.qty}`).join(", ")}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong>₹${(Number(ord.total) || 0).toLocaleString("en-IN")}</strong>
        <div class="btn-row" style="margin-top:0;">
          <button type="button" class="btn btn-sm btn-primary" data-bill="${ord.id}">बिल देखें</button>
          ${ord.status !== "Paid" ? `<button type="button" class="btn btn-sm btn-upi" data-paid="${ord.id}">Paid मार्क करें</button>` : ""}
        </div>
      </div>`;
    ordersList.appendChild(row);
  });

  ordersList.querySelectorAll("[data-bill]").forEach((btn) => {
    btn.onclick = () => {
      const ord = orders.find((o) => o.id === btn.dataset.bill);
      if (ord) openBillModal(shop, ord);
    };
  });

  ordersList.querySelectorAll("[data-paid]").forEach((btn) => {
    btn.onclick = async () => {
      const updated = orders.map((o) => (o.id === btn.dataset.paid ? { ...o, status: "Paid" } : o));
      await updateDoc(doc(db, "shops", shop.id), { orders: updated });
    };
  });

  const fbWrap = $("ownerFeedbackList");
  fbWrap.innerHTML = feedbacks.length ? "" : "<p class='muted'>अभी कोई ग्राहक फीडबैक नहीं आया है।</p>";
  [...feedbacks].reverse().forEach((f) => {
    const div = document.createElement("div");
    div.className = "order-row";
    div.innerHTML = `<strong>${f.name || "ग्राहक"} • ${"★".repeat(Number(f.rating) || 5)}</strong><p class='muted' style='margin:4px 0 0;'>${f.comment}</p>`;
    fbWrap.appendChild(div);
  });

  const baseUrl = window.location.origin + window.location.pathname;
  const menuLink = `${baseUrl}?shop=${encodeURIComponent(shop.id)}`;
  const upiUri = `upi://pay?pa=${encodeURIComponent(shop.upi)}&pn=${encodeURIComponent(shop.name)}&cu=INR`;

  $("qrShopTitle").textContent = shop.name;
  $("upiQrShopTitle").textContent = shop.name;
  $("menuUrlText").textContent = menuLink;
  $("upiIdDisplay").textContent = "UPI: " + shop.upi;
  $("menuQrImg").src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(menuLink)}`;
  $("upiQrImg").src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiUri)}`;
  $("settingsInfoText").textContent = `दुकान: ${shop.name} | Shop ID: ${shop.id} | UPI: ${shop.upi}`;
}

$("copyMenuLinkBtn").addEventListener("click", () => {
  navigator.clipboard.writeText($("menuUrlText").textContent);
  alert("इस दुकान का लिंक कॉपी हो गया।");
});

function renderCustomerView(shop) {
  const items = shop.items || [];
  const feedbacks = shop.feedbacks || [];
  $("heroShopName").textContent = shop.name;
  $("heroShopMeta").textContent = `UPI: ${shop.upi} • रेटिंग: ${getAverageRating(feedbacks)}`;

  const categories = ["सभी", ...new Set(items.map((i) => i.category).filter(Boolean))];
  if (!categories.includes(selectedCategory)) selectedCategory = "सभी";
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
  const filtered = items.filter((item) => {
    const catOk = selectedCategory === "सभी" || item.category === selectedCategory;
    const textOk = !query || String(item.name || "").toLowerCase().includes(query);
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
        ${item.photo ? `<img src="${item.photo}" alt="${item.name}">` : `<span class="item-fallback">${String(item.name || "AD").slice(0, 2).toUpperCase()}</span>`}
        <span class="price-pill">₹${item.price}</span>
        ${!item.inStock ? `<span class="stock-badge">Sold Out</span>` : ""}
      </div>
      <div class="item-body">
        <div>
          <div class="item-title">${item.name}</div>
          <div class="item-cat">${item.category}</div>
        </div>
        ${
          !item.inStock
            ? `<button class="btn btn-secondary btn-sm" disabled>उपलब्ध नहीं</button>`
            : inCart
            ? `<div class="qty-control"><button type="button" data-dec="${item.id}">-</button><span>${inCart.qty}</span><button type="button" data-inc="${item.id}">+</button></div>`
            : `<button type="button" class="btn btn-primary btn-sm" data-add="${item.id}">+ जोड़ें</button>`
        }
      </div>`;
    grid.appendChild(card);
  });

  grid.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => updateCart(shop, b.dataset.add, 1)));
  grid.querySelectorAll("[data-inc]").forEach((b) => (b.onclick = () => updateCart(shop, b.dataset.inc, 1)));
  grid.querySelectorAll("[data-dec]").forEach((b) => (b.onclick = () => updateCart(shop, b.dataset.dec, -1)));

  const revWrap = $("customerReviewsList");
  revWrap.innerHTML = feedbacks.length ? "" : "<p class='muted'>इस दुकान के लिए पहली रेटिंग दें।</p>";
  [...feedbacks].slice(-5).reverse().forEach((f) => {
    const r = document.createElement("div");
    r.className = "order-row";
    r.innerHTML = `<strong>${f.name || "ग्राहक"} • ${"★".repeat(Number(f.rating) || 5)}</strong><p class='muted' style='margin:4px 0 0;'>${f.comment}</p>`;
    revWrap.appendChild(r);
  });

  renderCart(shop);
}

$("feedbackForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const shop = getActiveShop();
  if (!shop) return;
  const entry = {
    id: "fb_" + Date.now().toString(36),
    name: $("feedbackNameInput").value.trim() || "ग्राहक",
    rating: Number($("feedbackRatingSelect").value) || 5,
    target: $("feedbackTargetSelect").value,
    comment: $("feedbackCommentInput").value.trim(),
    createdAt: new Date().toLocaleString("hi-IN")
  };
  try {
    if (entry.target === "app") {
      await addDoc(appFeedbackCol, { ...entry, shopId: shop.id, shopName: shop.name });
    } else {
      await updateDoc(doc(db, "shops", shop.id), { feedbacks: arrayUnion(entry) });
    }
    e.target.reset();
    alert("आपका फीडबैक सेव हो गया, धन्यवाद!");
  } catch (err) {
    alert("फीडबैक सेव नहीं हो सका: " + err.message);
  }
});

$("customerSearchInput").addEventListener("input", () => {
  const shop = getActiveShop();
  if (shop) renderCustomerView(shop);
});

function updateCart(shop, itemId, delta) {
  const item = (shop.items || []).find((i) => i.id === itemId);
  if (!item) return;
  const existing = cart.find((c) => c.id === itemId);
  if (existing) {
    existing.qty += delta;
    if (existing.qty <= 0) cart = cart.filter((c) => c.id !== itemId);
  } else if (delta > 0) {
    cart.push({ id: item.id, name: item.name, price: Number(item.price) || 0, qty: 1 });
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
  $("stickyCartSummary").textContent = `${count} आइटम • ₹${total.toLocaleString("en-IN")}`;
  $("cartTotalAmount").textContent = "₹" + total.toLocaleString("en-IN");
  $("cartItemsList").innerHTML = cart
    .map((c) => `<div class="bill-line"><span>${c.name} × ${c.qty}</span><strong>₹${(c.price * c.qty).toLocaleString("en-IN")}</strong></div>`)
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

$("placeOrderBtn").addEventListener("click", async () => {
  const shop = getActiveShop();
  if (!shop || cart.length === 0) return;
  const orders = shop.orders || [];
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const mode = $("paymentModeSelect").value;
  const newOrder = {
    id: "ord_" + Date.now().toString(36),
    billNo: "AD-" + String(orders.length + 101),
    customerName: $("customerNameInput").value.trim() || "ग्राहक",
    items: [...cart],
    total,
    paymentMode: mode,
    status: mode === "Cash" ? "Paid" : "Pending",
    createdAt: new Date().toLocaleString("hi-IN")
  };
  await updateDoc(doc(db, "shops", shop.id), { orders: arrayUnion(newOrder) });
  cart = [];
  $("customerNameInput").value = "";
  renderCustomerView(shop);
  openBillModal(shop, newOrder);
});

function openBillModal(shop, order) {
  currentBillOrder = { shop, order };
  $("billShopName").textContent = shop.name;
  $("billMeta").textContent = `रसीद #${order.billNo} • ${order.createdAt} • ${order.customerName}`;
  $("billBody").innerHTML = (order.items || [])
    .map((i) => `<div class="bill-line"><span>${i.name} × ${i.qty}</span><span>₹${(i.price * i.qty).toLocaleString("en-IN")}</span></div>`)
    .join("");
  $("billTotal").textContent = `कुल: ₹${(Number(order.total) || 0).toLocaleString("en-IN")}`;
  $("billPaymentStatus").textContent = `${order.paymentMode} • ${order.status}`;
  $("billModal").classList.remove("hidden");
}

$("whatsappBillBtn").addEventListener("click", () => {
  if (!currentBillOrder) return;
  const { shop, order } = currentBillOrder;
  const lines = [
    `*${shop.name} — डिजिटल रसीद*`,
    `रसीद #${order.billNo}`,
    `समय: ${order.createdAt}`,
    `ग्राहक: ${order.customerName}`,
    `--------------------`,
    ...(order.items || []).map((i) => `${i.name} × ${i.qty} = ₹${i.price * i.qty}`),
    `--------------------`,
    `*कुल राशि: ₹${order.total}*`,
    `भुगतान: ${order.paymentMode} (${order.status})`,
    `धन्यवाद!`
  ].join("\n");
  const phone = shop.phone ? `91${shop.phone}` : "";
  window.open(phone ? `https://wa.me/${phone}?text=${encodeURIComponent(lines)}` : `https://wa.me/?text=${encodeURIComponent(lines)}`, "_blank");
});

$("closeBillBtn").addEventListener("click", () => $("billModal").classList.add("hidden"));

renderAll();
startRealtimeSync();