// Backend base URL
const API_BASE_URL = "http://localhost:5000"; // change if needed

function apiUrl(path) {
  return `${API_BASE_URL}${path}`;
}

// --- Simple user storage (client-side) ---
function saveUser(user) {
  localStorage.setItem("user", JSON.stringify(user));
}

function loadUser() {
  const raw = localStorage.getItem("user");
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function clearUser() {
  localStorage.removeItem("user");
}

// --- Account widget (top-right round icon) ---
function mountAccountWidget() {
  const mount = document.getElementById("accountArea");
  if (!mount) return;

  const user = loadUser();
  mount.innerHTML = "";

  if (!user) return; // no widget when logged out

  const btn = document.createElement("button");
  btn.className = "account-btn";
  btn.title = user.username || "Account";
  btn.textContent = (user.username || "?").slice(0, 1).toUpperCase();

  const menu = document.createElement("div");
  menu.className = "account-menu hidden";
  menu.innerHTML = `
    <div class="account-line"><strong>${user.username || "User"}</strong></div>
    <div class="account-line small">ID: ${user.id || ""}</div>
    <hr>
    <a class="account-link" href="/dashboard.html">Dashboard</a>
    <a class="account-link" href="/history.html">History</a>
    <button id="logoutButton" class="account-link danger">Logout</button>
  `;

  btn.addEventListener("click", () => {
    menu.classList.toggle("hidden");
  });

  document.addEventListener("click", (e) => {
    if (!mount.contains(e.target)) menu.classList.add("hidden");
  });

  mount.appendChild(btn);
  mount.appendChild(menu);

  const logoutButton = menu.querySelector("#logoutButton");
  logoutButton.addEventListener("click", onLogoutClick);
}

// --- Auth guard: call on protected pages to enforce login ---
async function requireAuth() {
  const user = loadUser();
  if (!user) {
    // quick client-side check; also do a server check to be safe
    window.location.href = "/welcome.html";
    return;
  }
  // Optional server validation (lightweight): if unauthorized, redirect
  try {
    const res = await fetch(apiUrl("/api/history"), { credentials: "include" });
    if (res.status === 401) {
      clearUser();
      window.location.href = "/welcome.html";
    }
  } catch {
    // ignore network errors here
  }
}

// --- Hide/show links based on auth ---
function updateAuthLinksVisibility() {
  const isAuthed = !!loadUser();
  document.querySelectorAll("[data-auth='required']").forEach(el => {
    el.style.display = isAuthed ? "" : "none";
  });
}

// --- Page bootstrapping ---
document.addEventListener("DOMContentLoaded", () => {
  // Register page listeners
  const registerForm = document.getElementById("registerForm");
  const loginForm = document.getElementById("loginForm");
  const shortenForm = document.getElementById("shortenForm");
  const refreshHistoryButton = document.getElementById("refreshHistory");

  if (registerForm) registerForm.addEventListener("submit", onRegisterSubmit);
  if (loginForm) loginForm.addEventListener("submit", onLoginSubmit);
  if (shortenForm) shortenForm.addEventListener("submit", onShortenSubmit);
  if (refreshHistoryButton) refreshHistoryButton.addEventListener("click", loadHistory);

  // If a history list exists on the page, load it (page likely protected)
  if (document.getElementById("historyList")) {
    loadHistory();
  }

  mountAccountWidget();
  updateAuthLinksVisibility();
});

// --- API actions ---
async function onRegisterSubmit(event) {
  event.preventDefault();
  const messageBox = document.getElementById("registerMessage");
  const username = document.getElementById("regUsername").value.trim();
  const email = document.getElementById("regEmail").value.trim();
  const password = document.getElementById("regPassword").value;

  if (messageBox) messageBox.textContent = "";
  try {
    const res = await fetch(apiUrl("/api/register"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ username, email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      if (messageBox) { messageBox.textContent = data.error || "Registration failed"; messageBox.className = "message error"; }
      return;
    }
    if (messageBox) { messageBox.textContent = "Registered. You can now login."; messageBox.className = "message success"; }
  } catch {
    if (messageBox) { messageBox.textContent = "Network error"; messageBox.className = "message error"; }
  }
}

async function onLoginSubmit(event) {
  event.preventDefault();
  const messageBox = document.getElementById("loginMessage");
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  if (messageBox) messageBox.textContent = "";
  try {
    const res = await fetch(apiUrl("/api/login"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      if (messageBox) { messageBox.textContent = data.error || "Login failed"; messageBox.className = "message error"; }
      return;
    }
    // Save minimal user info from backend response
    if (data && data.user) {
      saveUser(data.user);
    }
    window.location.href = "/dashboard.html";
  } catch {
    if (messageBox) { messageBox.textContent = "Network error"; messageBox.className = "message error"; }
  }
}

async function onLogoutClick() {
  try {
    await fetch(apiUrl("/api/logout"), { method: "POST", credentials: "include" });
  } finally {
    clearUser();
    window.location.href = "/welcome.html";
  }
}

async function onShortenSubmit(event) {
  event.preventDefault();
  const urlInput = document.getElementById("originalUrl");
  const messageBox = document.getElementById("shortenMessage");
  if (messageBox) messageBox.textContent = "";

  const original_url = urlInput.value.trim();
  if (!original_url) {
    if (messageBox) { messageBox.textContent = "Please enter a URL."; messageBox.className = "message error"; }
    return;
  }

  try {
    const res = await fetch(apiUrl("/api/shorten"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ original_url })
    });
    const data = await res.json();
    if (!res.ok) {
      if (messageBox) { messageBox.textContent = data.error || "Could not shorten URL"; messageBox.className = "message error"; }
      return;
    }
    const fullShort = `${API_BASE_URL}/${data.short_code}`;
    if (messageBox) { messageBox.innerHTML = `Short URL: <a href="${fullShort}" target="_blank">${fullShort}</a>`; messageBox.className = "message success"; }
  } catch {
    if (messageBox) { messageBox.textContent = "Network error"; messageBox.className = "message error"; }
  }
}

async function loadHistory() {
  const historyList = document.getElementById("historyList");
  if (!historyList) return;

  historyList.textContent = "Loading...";
  try {
    const res = await fetch(apiUrl("/api/history"), { credentials: "include" });
    if (res.status === 401) {
      clearUser();
      window.location.href = "/welcome.html";
      return;
    }
    const data = await res.json();
    renderHistory(data);
  } catch {
    historyList.textContent = "Network error";
  }
}

function renderHistory(items) {
  const historyList = document.getElementById("historyList");
  if (!Array.isArray(items) || items.length === 0) {
    historyList.textContent = "No items yet.";
    return;
  }
  const container = document.createElement("div");
  items.forEach(item => {
    const row = document.createElement("div");
    row.className = "row";

    const originalLink = document.createElement("a");
    originalLink.href = item.original_url;
    originalLink.target = "_blank";
    originalLink.textContent = item.original_url;

    const shortLink = document.createElement("a");
    shortLink.href = `${API_BASE_URL}/${item.short_code}`;
    shortLink.target = "_blank";
    shortLink.textContent = `${API_BASE_URL}/${item.short_code}`;

    const createdSpan = document.createElement("span");
    createdSpan.className = "small";
    createdSpan.textContent = item.created_at;

    const statusSpan = document.createElement("span");
    statusSpan.className = "small";
    statusSpan.textContent = item.is_deleted ? "(deleted)" : "(active)";

    const deleteButton = document.createElement("button");
    deleteButton.textContent = "Delete";
    deleteButton.disabled = item.is_deleted === true;
    deleteButton.addEventListener("click", async () => {
      await deleteUrl(item.id);
      await loadHistory();
    });

    row.appendChild(originalLink);
    row.appendChild(shortLink);
    row.appendChild(createdSpan);
    row.appendChild(statusSpan);
    row.appendChild(deleteButton);
    container.appendChild(row);
  });
  historyList.innerHTML = "";
  historyList.appendChild(container);
}

async function deleteUrl(urlId) {
  try {
    await fetch(apiUrl(`/api/delete/${urlId}`), {
      method: "POST",
      credentials: "include"
    });
  } catch {
    // ignore errors
  }
}