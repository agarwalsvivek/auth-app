const form = document.getElementById("auth-form");
const guest = document.getElementById("guest");
const member = document.getElementById("member");
const who = document.getElementById("who");
const message = document.getElementById("message");

async function api(path, method = "GET", body) {
  const res = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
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
    form.reset();
    show(data.username);
  } catch (err) {
    message.textContent = err.message;
  }
});

document.getElementById("logout").addEventListener("click", async () => {
  await api("/api/logout", "POST");
  show(null);
});

// On load, check whether a session already exists.
api("/api/me")
  .then((d) => show(d.username))
  .catch(() => show(null));
