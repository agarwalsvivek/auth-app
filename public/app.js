const form = document.getElementById("auth-form");
const guest = document.getElementById("guest");
const member = document.getElementById("member");
const who = document.getElementById("who");
const message = document.getElementById("message");

// Access token lives only in memory (not localStorage), so XSS can't read it
// from storage. It's restored on page load via the httpOnly refresh cookie.
let accessToken = null;

async function request(path, method, body) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
}

async function refresh() {
  const res = await fetch("/api/refresh", { method: "POST" });
  if (!res.ok) {
    accessToken = null;
    return false;
  }
  accessToken = (await res.json()).accessToken;
  return true;
}

async function api(path, method = "GET", body) {
  let res = await request(path, method, body);
  // Access token expired? Get a new one once and retry.
  if (res.status === 401 && accessToken && (await refresh())) {
    res = await request(path, method, body);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function show(username) {
  message.textContent = "";
  guest.hidden = !!username;
  member.hidden = !username;
  if (username) who.textContent = username; // textContent avoids XSS
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const action = e.submitter.dataset.action; // 'login' or 'register'
  const { username, password } = Object.fromEntries(new FormData(form));
  try {
    const data = await api(`/api/${action}`, "POST", { username, password });
    accessToken = data.accessToken;
    form.reset();
    show(data.username);
  } catch (err) {
    message.textContent = err.message;
  }
});

document.getElementById("logout").addEventListener("click", async () => {
  await api("/api/logout", "POST");
  accessToken = null;
  show(null);
});

// On load, use the refresh cookie (if any) to get an access token.
refresh()
  .then((ok) => (ok ? api("/api/me") : null))
  .then((d) => show(d?.username ?? null))
  .catch(() => show(null));
