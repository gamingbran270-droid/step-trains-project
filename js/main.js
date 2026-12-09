const API_BASE = "https://railway.stepprojects.ge";
const CART_KEY = "railway-cart-v1";

document.addEventListener("DOMContentLoaded", () => {
  setupMenu();
  updateCartBadges();
  setupSearch();
  setupCartPage();
  setupLogin();
  setupSampleCard();
  setMinDate();
});

function setupMenu() {
  const burger = document.querySelector(".burger");
  const nav = document.querySelector(".nav");
  const close = document.querySelector(".nav-close");
  const overlay = document.querySelector(".overlay");
  if (!burger || !nav || !close || !overlay) return;

  const openMenu = (open) => {
    nav.classList.toggle("open", open);
    overlay.classList.toggle("show", open);
    burger.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("menu-open", open);
  };
  burger.addEventListener("click", () =>
    openMenu(!nav.classList.contains("open")),
  );
  close.addEventListener("click", () => openMenu(false));
  overlay.addEventListener("click", () => openMenu(false));
  nav
    .querySelectorAll("a")
    .forEach((link) => link.addEventListener("click", () => openMenu(false)));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") openMenu(false);
  });
}

function getCart() {
  try {
    const value = JSON.parse(localStorage.getItem(CART_KEY));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartBadges();
}

function updateCartBadges() {
  const count = getCart().length;
  document.querySelectorAll(".cart-count").forEach((badge) => {
    badge.textContent = count;
  });
}

function addToCart(train) {
  const cart = getCart();
  const id = String(
    train.id ??
      train.trainId ??
      `${train.number}-${train.date}-${train.from}-${train.to}`,
  );
  if (cart.some((item) => String(item.id) === id)) {
    showMessage("ეს რეისი კალათაში უკვე დამატებულია.");
    return;
  }
  cart.push({
    id,
    number: train.number ?? train.id ?? "—",
    name: train.name ?? "მატარებელი",
    from: train.from ?? train.source ?? "უცნობი",
    to: train.to ?? train.destination ?? "უცნობი",
    departure: train.departure ?? "—",
    arrive: train.arrive ?? "—",
    date: train.date ?? "",
    price: Number(train.price ?? train.ticketPrice ?? 0),
  });
  saveCart(cart);
  showMessage("რეისი წარმატებით დაემატა კალათაში.");
}

function showMessage(message) {
  const target = document.getElementById("search-message");
  if (target) target.textContent = message;
}

function setMinDate() {
  const dateInput = document.getElementById("travel-date");
  if (!dateInput) return;
  const today = new Date();
  const localDate = new Date(
    today.getTime() - today.getTimezoneOffset() * 60000,
  )
    .toISOString()
    .slice(0, 10);
  dateInput.min = localDate;
  if (!dateInput.value) dateInput.value = localDate;
}

async function apiGet(path) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`API შეცდომა: ${response.status}`);
  return response.json();
}

function setupSearch() {
  const form = document.getElementById("search-form");
  if (!form) return;

  // რეისების მონაცემებიდან ვავსებთ სადგურების datalist-ს.
  loadStations();
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const from = document.getElementById("from-station").value.trim();
    const to = document.getElementById("to-station").value.trim();
    const date = document.getElementById("travel-date").value;
    if (!from || !to || !date) return;
    if (from.toLocaleLowerCase() === to.toLocaleLowerCase()) {
      showMessage(
        "გამგზავრებისა და დანიშნულების სადგურები განსხვავებული უნდა იყოს.",
      );
      return;
    }
    await searchTrains(from, to, date);
  });
}

async function loadStations() {
  const list = document.getElementById("station-list");
  if (!list) return;
  try {
    const trains = await apiGet("/api/trains");
    const stations = new Set();
    (Array.isArray(trains) ? trains : []).forEach((train) => {
      if (train.from) stations.add(train.from);
      if (train.to) stations.add(train.to);
    });
    list.innerHTML = [...stations]
      .map((station) => `<option value="${escapeHTML(station)}"></option>`)
      .join("");
  } catch (error) {
    console.info("სადგურების სიის ჩატვირთვა ვერ მოხერხდა:", error.message);
  }
}

async function searchTrains(from, to, date) {
  const container = document.getElementById("train-list");
  const empty = document.getElementById("empty-state");
  const title = document.getElementById("results-title");
  if (!container) return;
  if (empty) empty.remove();
  container.innerHTML =
    '<div class="empty-state"><div class="empty-icon">⌛</div><h3>ვეძებთ რეისებს...</h3><p>მოიცადე რამდენიმე წამი.</p></div>';
  showMessage("მიმდინარეობს API-სთან დაკავშირება...");
  try {
    const params = new URLSearchParams({ from, to, date });
    const data = await apiGet(`/api/getdeparture?${params.toString()}`);
    let trains = [];
    if (Array.isArray(data)) {
      data.forEach((departure) => {
        if (Array.isArray(departure.trains)) trains.push(...departure.trains);
        else if (departure && (departure.id || departure.number))
          trains.push(departure);
      });
    } else if (data && Array.isArray(data.trains)) {
      trains = data.trains;
    }
    // თუ API აბრუნებს რეისს პირდაპირ, ასევე ვამუშავებთ მას.
    trains = trains.filter((train) => {
      const matchesFrom =
        !train.from ||
        train.from.toLocaleLowerCase().includes(from.toLocaleLowerCase());
      const matchesTo =
        !train.to ||
        train.to.toLocaleLowerCase().includes(to.toLocaleLowerCase());
      return matchesFrom && matchesTo;
    });
    if (title) title.textContent = `${from} — ${to}`;
    renderTrains(trains, date);
    showMessage(
      trains.length
        ? `ნაპოვნია ${trains.length} რეისი.`
        : "ამ თარიღისთვის შესაბამისი რეისი ვერ მოიძებნა.",
    );
  } catch (error) {
    container.innerHTML = `<div class="api-error">რეისების ჩატვირთვა ვერ მოხერხდა. შეამოწმე ინტერნეტთან კავშირი ან API სერვერის ხელმისაწვდომობა.<br><small>${escapeHTML(error.message)}</small></div>`;
    showMessage("API-სთან დაკავშირება ვერ მოხერხდა.");
  }
}

function renderTrains(trains, selectedDate) {
  const container = document.getElementById("train-list");
  if (!container) return;
  if (!trains.length) {
    container.innerHTML =
      '<div class="empty-state"><div class="empty-icon">🚆</div><h3>რეისები ვერ მოიძებნა</h3><p>სცადე სხვა მიმართულება ან თარიღი.</p></div>';
    return;
  }
  container.innerHTML = trains
    .map((train) => {
      const safeTrain = {
        id: train.id,
        number: train.number,
        name: train.name,
        from: train.from,
        to: train.to,
        departure: train.departure,
        arrive: train.arrive,
        date: train.date || selectedDate,
        price: train.price ?? train.ticketPrice ?? 0,
      };
      const encoded = encodeURIComponent(JSON.stringify(safeTrain));
      return `
      <article class="train-card">
        <div class="train-card-top">
          <span class="train-type">${escapeHTML(train.name || "მატარებელი")}</span>
          <span class="train-number">№ ${escapeHTML(train.number ?? train.id ?? "—")}</span>
        </div>
        <div class="train-route">
          <div><strong>${escapeHTML(train.from || "—")}</strong><span>გასვლა</span><b>${escapeHTML(train.departure || "—")}</b></div>
          <div class="route-line"><span>●</span><i></i><span>●</span></div>
          <div class="route-destination"><strong>${escapeHTML(train.to || "—")}</strong><span>ჩასვლა</span><b>${escapeHTML(train.arrive || "—")}</b></div>
        </div>
        <div class="train-card-bottom">
          <div><small>${escapeHTML(formatDate(train.date || selectedDate))}</small><strong>${safeTrain.price ? `${formatPrice(safeTrain.price)} ₾` : "ფასი API-ში არ არის"}</strong></div>
          <button class="btn btn-outline add-train" type="button" data-train="${encoded}">კალათაში</button>
        </div>
      </article>`;
    })
    .join("");

  container.querySelectorAll(".add-train").forEach((button) => {
    button.addEventListener("click", () => {
      try {
        addToCart(JSON.parse(decodeURIComponent(button.dataset.train)));
      } catch (error) {
        showMessage("რეისის დამატება ვერ მოხერხდა.");
      }
    });
  });
}

function setupSampleCard() {
  const button = document.querySelector(".sample-add");
  if (!button) return;
  button.addEventListener("click", () => {
    addToCart({
      id: "sample-801",
      number: 801,
      name: "სწრაფი მატარებელი",
      from: "თბილისი",
      to: "ბათუმი",
      departure: "08:00",
      arrive: "13:20",
      date: document.getElementById("travel-date")?.value || "",
      price: 35,
    });
  });
}

function setupCartPage() {
  const list = document.getElementById("cart-list");
  if (!list) return;

  renderCart();

  const continueButton = document.getElementById("continue-booking");

  continueButton?.addEventListener("click", () => {
    window.location.href = "login.html";
  });
}

function renderCart() {
  const list = document.getElementById("cart-list");
  if (!list) return;
  const cart = getCart();
  const empty = document.getElementById("empty-cart");
  const button = document.getElementById("continue-booking");
  const count = document.getElementById("cart-total-count");
  const total = document.getElementById("cart-total-price");
  if (empty) empty.hidden = cart.length > 0;
  if (button) button.disabled = cart.length === 0;
  if (count) count.textContent = cart.length;
  if (total)
    total.textContent = `${formatPrice(cart.reduce((sum, item) => sum + Number(item.price || 0), 0))} ₾`;
  list.innerHTML = cart
    .map(
      (item, index) => `
    <article class="cart-item">
      <div>
        <h3>${escapeHTML(item.from)} → ${escapeHTML(item.to)}</h3>
        <p>მატარებელი № ${escapeHTML(item.number)} · ${escapeHTML(item.departure)} — ${escapeHTML(item.arrive)} · ${escapeHTML(formatDate(item.date))}</p>
      </div>
      <div><strong>${Number(item.price) ? `${formatPrice(item.price)} ₾` : "ფასი უცნობია"}</strong><button class="remove-item" type="button" data-index="${index}">წაშლა</button></div>
    </article>`,
    )
    .join("");
  list.querySelectorAll(".remove-item").forEach((button) => {
    button.addEventListener("click", () => {
      const updated = getCart();
      updated.splice(Number(button.dataset.index), 1);
      saveCart(updated);
      renderCart();
    });
  });
}

function setupLogin() {
  const form = document.getElementById("login-form");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    const message = document.getElementById("login-message");
    if (!email || password.length < 6) {
      message.textContent = "შეამოწმე შეყვანილი მონაცემები.";
      message.style.color = "#c45d5d";
      return;
    }
    message.textContent =
      "სერვერთან დაკავშირება ვერ მოხერხდა. გთხოვთ, სცადოთ მოგვიანებით.";
    message.style.color = "#258260";
  });
}

function formatPrice(value) {
  return Number(value || 0).toFixed(2);
}

function formatDate(value) {
  if (!value) return "თარიღი მითითებული არ არის";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ka-GE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function escapeHTML(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[char],
  );
}
