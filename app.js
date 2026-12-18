// Projeto "Vida financeira" do Luiz no Supabase.
// A chave publishable é pública por design: quem protege os dados são as
// regras de acesso (RLS) do banco, que só liberam para os membros da casa.
const DEFAULT_CONFIG = {
  url: "https://fopqbebjfhjrucmtexsb.supabase.co",
  key: "sb_publishable_jDMCHbFv41hKLzEdnvJLqA_t6POt41E",
};

const $ = (id) => document.getElementById(id);
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const today = () => new Date().toISOString().slice(0, 10);

const state = {
  mode: null, // "demo" | "supabase"
  supabase: null,
  user: null,
  displayName: localStorage.getItem("financas-display-name") || "",
  household: null,
  members: [],
  transactions: [],
  bills: [],
  channel: null,
  simItems: [],
  currentBalance: 0,
};

function setStatus(message = "", isError = false) {
  const el = $("status");
  el.textContent = message;
  el.className = "status" + (isError ? " error" : "");
}
function show(viewId) {
  for (const id of ["setupView", "authView", "householdView", "appView"]) {
    $(id).classList.toggle("hidden", id !== viewId);
  }
  $("logoutBtn").classList.toggle("hidden", viewId === "setupView");
  $("exportBtn").classList.toggle("hidden", viewId !== "appView");
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
function fail(error) {
  console.error(error);
  const message = error?.message || "Algo deu errado. Tente de novo.";
  if (/invalid login credentials/i.test(message)) {
    setStatus("Login inválido: essa conta ainda não existe ou a senha não confere. Na primeira vez, toque em Criar conta com uma senha nova.", true);
    return;
  }
  if (/email not confirmed/i.test(message)) {
    setStatus("Conta criada, mas falta confirmar o e-mail que o Supabase enviou. Depois toque em Já tenho conta: entrar.", true);
    return;
  }
  if (/user already registered/i.test(message)) {
    setStatus("Esse e-mail já tem conta. Toque em Já tenho conta: entrar.", true);
    return;
  }
  setStatus(message, true);
}

/* ---------- Modo demonstração (só neste aparelho) ---------- */
function loadDemo() {
  try {
    return JSON.parse(localStorage.getItem("financas-demo-v1")) || null;
  } catch { return null; }
}
function saveDemo() {
  localStorage.setItem("financas-demo-v1", JSON.stringify({
    household: state.household, members: state.members,
    transactions: state.transactions, bills: state.bills,
  }));
}
function startDemo() {
  state.mode = "demo";
  state.user = { id: "demo", email: "demo@local" };
  state.displayName = state.displayName || "Luiz";
  const saved = loadDemo();
  if (saved?.household) {
    Object.assign(state, saved);
  } else {
    state.household = { id: "demo-casa", name: "Nossa casa (demonstração)", invite_code: "DEMO1234" };
    state.members = [{ user_id: "demo", display_name: state.displayName }];
    state.transactions = [];
    state.bills = [];
    saveDemo();
  }
  $("subtitle").textContent = "Modo demonstração: os dados ficam só neste aparelho.";
  enterApp();
  setStatus("Demonstração aberta. Conecte o Supabase para compartilhar com sua esposa.");
}

/* ---------- Supabase ---------- */
async function connectSupabase(url, key) {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  state.supabase = createClient(url, key);
  state.mode = "supabase";
  const { data, error } = await state.supabase.auth.getSession();
  if (error) throw error;
  if (data.session?.user) {
    state.user = data.session.user;
    state.displayName = state.displayName || state.user.user_metadata?.display_name || "";
    await loadHousehold();
  } else {
    show("authView");
  }
}

async function loadHousehold() {
  const { data, error } = await state.supabase
    .from("household_members")
    .select("household_id, display_name, households(id, name, invite_code)")
    .eq("user_id", state.user.id)
    .limit(1);
  if (error) throw error;
  if (!data?.length) { show("householdView"); return; }
  state.household = data[0].households;
  if (!state.displayName) state.displayName = data[0].display_name || "";
  await loadMembersAndData();
  subscribeRealtime();
  enterApp();
}

async function loadMembersAndData() {
  const hid = state.household.id;
  const [members, tx, bills] = await Promise.all([
    state.supabase.from("household_members").select("user_id, display_name").eq("household_id", hid),
    state.supabase.from("transactions").select("*").eq("household_id", hid).order("date", { ascending: false }),
    state.supabase.from("bills").select("*").eq("household_id", hid).order("due_date", { ascending: true }),
  ]);
  for (const r of [members, tx, bills]) if (r.error) throw r.error;
  state.members = members.data || [];
  state.transactions = tx.data || [];
  state.bills = bills.data || [];
}

let reloadTimer = null;
function subscribeRealtime() {
  if (state.channel) state.supabase.removeChannel(state.channel);
  const reload = () => {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(async () => {
      try { await loadMembersAndData(); render(); } catch (e) { console.error(e); }
    }, 250);
  };
  state.channel = state.supabase
    .channel("financas-" + state.household.id)
    .on("postgres_changes", { event: "*", schema: "public", table: "transactions", filter: `household_id=eq.${state.household.id}` }, reload)
    .on("postgres_changes", { event: "*", schema: "public", table: "bills", filter: `household_id=eq.${state.household.id}` }, reload)
    .subscribe();
}

function enterApp() {
  $("householdTitle").textContent = state.household.name;
  $("inviteCodeText").textContent = state.household.invite_code || "—";
  show("appView");
  render();
}

/* ---------- Ícones, gráfico e simulador ---------- */
const CATEGORY_ICONS = {
  "Mercado": ["🛒", "#16a34a"], "Moradia": ["🏠", "#f97316"],
  "Contas da casa": ["💡", "#22c55e"], "Transporte": ["🚗", "#f97316"],
  "Saúde": ["❤️", "#ec4899"], "Lazer": ["🎮", "#8b5cf6"],
  "Compras": ["🛍️", "#06b6d4"], "Educação": ["🎓", "#22c55e"],
  "Salário": ["💰", "#14b8a6"], "Outros": ["•", "#64748b"],
};
function categoryIcon(category, type) {
  const [icon, color] = CATEGORY_ICONS[category] || CATEGORY_ICONS.Outros;
  return `<span class="cat-icon" style="background:${type === "income" ? "#0d9488" : color}" aria-hidden="true">${icon}</span>`;
}
function renderLineChart(monthTx, month) {
  const [year, mon] = month.split("-").map(Number);
  const days = new Date(year, mon, 0).getDate() || 30;
  const inc = Array(days).fill(0), exp = Array(days).fill(0);
  for (const t of monthTx) {
    const day = Math.min(days, Math.max(1, Number(String(t.date).slice(8, 10)) || 1)) - 1;
    (t.type === "income" ? inc : exp)[day] += Number(t.amount);
  }
  let ci = 0, ce = 0;
  const incCum = inc.map((v) => (ci += v)), expCum = exp.map((v) => (ce += v));
  const max = Math.max(1, ci, ce), W = 640, H = 150, pad = 12;
  const pts = (arr) => arr.map((v, i) => `${(pad + i * (W - 2 * pad) / Math.max(1, days - 1)).toFixed(1)},${(H - pad - v / max * (H - 2 * pad)).toFixed(1)}`).join(" ");
  $("lineChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img">
    <polyline points="${pts(incCum)}" fill="none" stroke="#2dd4bf" stroke-width="3" stroke-linejoin="round"/>
    <polyline points="${pts(expCum)}" fill="none" stroke="#fb7185" stroke-width="3" stroke-linejoin="round"/></svg>`;
}
function renderSimulator() {
  const inc = state.simItems.filter((i) => i.type === "income").reduce((s, i) => s + i.amount, 0);
  const exp = state.simItems.filter((i) => i.type === "expense").reduce((s, i) => s + i.amount, 0);
  $("simIncome").textContent = money.format(inc);
  $("simExpense").textContent = money.format(exp);
  $("simSum").textContent = money.format(inc - exp);
  $("simSum").className = inc - exp >= 0 ? "income" : "expense";
  const simulated = state.currentBalance + inc - exp;
  $("simBalance").textContent = money.format(simulated);
  $("simBalance").className = simulated >= 0 ? "income" : "expense";
  $("simList").innerHTML = state.simItems.length ? state.simItems.map((i) => `
    <li>${categoryIcon("Outros", i.type)}
      <div class="tx-main"><strong>${escapeHtml(i.description || "Simulação")}</strong>
      <span class="tx-meta">${i.type === "income" ? "Receita simulada" : "Despesa simulada"}</span></div>
      <span class="amount ${i.type === "income" ? "income" : "expense"}">${i.type === "income" ? "+" : "−"} ${money.format(i.amount)}</span>
      <button class="delete" data-delete-sim="${i.id}" type="button" aria-label="Remover item da simulação">✕</button></li>`).join("")
    : '<li class="muted">Nenhum item simulado ainda.</li>';
}

/* ---------- Renderização ---------- */
function render() {
  const month = $("monthInput").value;
  const monthTx = state.transactions.filter((t) => String(t.date).startsWith(month));
  const income = monthTx.filter((t) => t.type === "income").reduce((s, t) => s + Number(t.amount), 0);
  const expense = monthTx.filter((t) => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0);
  $("sumIncome").textContent = money.format(income);
  $("sumExpense").textContent = money.format(expense);
  $("sumBalance").textContent = money.format(income - expense);
  $("sumBalance").className = income - expense >= 0 ? "income" : "expense";
  state.currentBalance = income - expense;
  renderLineChart(monthTx, month);
  renderSimulator();
  $("membersLine").textContent = state.members.length
    ? "Quem participa: " + state.members.map((m) => m.display_name).join(", ")
    : "";

  const byCategory = {};
  for (const t of monthTx.filter((t) => t.type === "expense")) {
    byCategory[t.category] = (byCategory[t.category] || 0) + Number(t.amount);
  }
  const categories = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  const max = categories[0]?.[1] || 1;
  $("categoryChart").innerHTML = categories.length ? categories.map(([name, value]) => `
    <div class="chart-row"><span>${escapeHtml(name)}</span>
      <div class="bar"><i style="width:${Math.round(value / max * 100)}%"></i></div>
      <strong>${money.format(value)}</strong></div>`).join("")
    : '<p class="muted">Nenhuma despesa neste mês ainda.</p>';

  $("txList").innerHTML = monthTx.length ? monthTx.map((t) => `
    <li>${categoryIcon(t.category, t.type)}
      <div class="tx-main"><strong>${escapeHtml(t.description)}</strong>
        <span class="tx-meta">${escapeHtml(t.category)} • ${formatDate(t.date)} • lançado por ${escapeHtml(t.created_by_name || "—")}</span></div>
      <span class="amount ${t.type === "income" ? "income" : "expense"}">${t.type === "income" ? "+" : "−"} ${money.format(Number(t.amount))}</span>
      <button class="delete" data-delete-tx="${t.id}" type="button" aria-label="Excluir lançamento">✕</button>
    </li>`).join("")
    : '<li class="muted">Nenhum lançamento neste mês. Adicione o primeiro acima.</li>';

  const bills = [...state.bills].sort((a, b) => Number(a.paid) - Number(b.paid) || String(a.due_date).localeCompare(String(b.due_date)));
  $("billList").innerHTML = bills.length ? bills.map((b) => `
    <li>
      <div class="tx-main ${b.paid ? "paid" : ""}"><strong>${escapeHtml(b.description)}</strong>
        <span class="tx-meta">vence em ${formatDate(b.due_date)}${b.paid ? " • paga" : ""}</span></div>
      <span class="amount">${money.format(Number(b.amount))}</span>
      <button class="ghost small-btn" data-toggle-bill="${b.id}" type="button">${b.paid ? "Reabrir" : "Paguei"}</button>
      <button class="delete" data-delete-bill="${b.id}" type="button" aria-label="Excluir conta">✕</button>
    </li>`).join("")
    : '<li class="muted">Nenhuma conta cadastrada.</li>';
}
function formatDate(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : String(iso);
}

/* ---------- Ações de dados ---------- */
async function addTransaction(tx) {
  if (state.mode === "demo") {
    state.transactions.unshift({ id: crypto.randomUUID(), ...tx });
    saveDemo(); render(); return;
  }
  const { error } = await state.supabase.from("transactions").insert({
    household_id: state.household.id, ...tx,
    created_by: state.user.id, created_by_name: state.displayName || state.user.email,
  });
  if (error) throw error;
  await loadMembersAndData(); render();
}
async function addBill(bill) {
  if (state.mode === "demo") {
    state.bills.push({ id: crypto.randomUUID(), paid: false, ...bill });
    saveDemo(); render(); return;
  }
  const { error } = await state.supabase.from("bills").insert({
    household_id: state.household.id, ...bill,
    created_by: state.user.id, created_by_name: state.displayName || state.user.email,
  });
  if (error) throw error;
  await loadMembersAndData(); render();
}
async function mutate(table, action) {
  if (state.mode === "demo") {
    if (table === "transactions") state.transactions = await action(state.transactions);
    else state.bills = await action(state.bills);
    saveDemo(); render(); return;
  }
  await action(null); // no modo Supabase, action executa a consulta
  await loadMembersAndData(); render();
}

/* ---------- Eventos ---------- */
$("demoBtn").addEventListener("click", startDemo);
$("saveCfgBtn").addEventListener("click", async () => {
  try {
    const url = $("cfgUrl").value.trim().replace(/\/$/, "");
    const key = $("cfgKey").value.trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) throw new Error("Confira a URL: ela deve ser parecida com https://xxxx.supabase.co");
    if (key.length < 20) throw new Error("Cole a chave pública (anon / publishable) do projeto.");
    localStorage.setItem("financas-supabase-config", JSON.stringify({ url, key }));
    setStatus("Conectando…");
    await connectSupabase(url, key);
    setStatus("");
  } catch (e) { fail(e); }
});
$("backSetupBtn").addEventListener("click", () => show("setupView"));

function readAuth() {
  const name = $("authName").value.trim();
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  if (!email || password.length < 6) throw new Error("Informe e-mail e uma senha com pelo menos 6 caracteres.");
  if (name) {
    state.displayName = name;
    localStorage.setItem("financas-display-name", name);
  }
  return { email, password };
}
$("signupBtn").addEventListener("click", async () => {
  try {
    const { email, password } = readAuth();
    const { data, error } = await state.supabase.auth.signUp({
      email, password,
      options: { data: { display_name: state.displayName } },
    });
    if (error) throw error;
    if (data.session?.user) {
      state.user = data.session.user;
      await loadHousehold();
    } else {
      setStatus("Conta criada. Confirme o e-mail que o Supabase enviou e depois toque em Entrar.");
    }
  } catch (e) { fail(e); }
});
$("loginBtn").addEventListener("click", async () => {
  try {
    const { email, password } = readAuth();
    const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    state.user = data.user;
    if (!state.displayName) state.displayName = data.user.user_metadata?.display_name || "";
    await loadHousehold();
    setStatus("");
  } catch (e) { fail(e); }
});

$("createHouseholdBtn").addEventListener("click", async () => {
  try {
    const name = $("householdName").value.trim() || "Nossa casa";
    const { error } = await state.supabase.rpc("create_household", {
      p_name: name, p_display_name: state.displayName || state.user.email,
    });
    if (error) throw error;
    await loadHousehold();
    setStatus("Casa criada! Passe o código de convite para sua esposa entrar.");
  } catch (e) { fail(e); }
});
$("joinHouseholdBtn").addEventListener("click", async () => {
  try {
    const code = $("inviteCode").value.trim().toUpperCase();
    if (!code) throw new Error("Digite o código de convite.");
    const { error } = await state.supabase.rpc("join_household", {
      p_invite_code: code, p_display_name: state.displayName || state.user.email,
    });
    if (error) throw error;
    await loadHousehold();
    setStatus("Você entrou na casa financeira. Agora os dados são os mesmos para os dois.");
  } catch (e) { fail(e); }
});

$("copyInviteBtn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(state.household.invite_code);
    setStatus("Código copiado.");
  } catch { setStatus("Código: " + state.household.invite_code); }
});

$("txForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await addTransaction({
      type: $("txType").value,
      description: $("txDesc").value.trim(),
      amount: Number($("txAmount").value),
      category: $("txCategory").value,
      date: $("txDate").value,
      created_by_name: state.displayName || "Você",
    });
    event.target.reset();
    $("txDate").value = today();
    setStatus("Lançamento adicionado.");
  } catch (e) { fail(e); }
});
$("billForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await addBill({
      description: $("billDesc").value.trim(),
      amount: Number($("billAmount").value),
      due_date: $("billDue").value,
      created_by_name: state.displayName || "Você",
    });
    event.target.reset();
    $("billDue").value = today();
    setStatus("Conta adicionada.");
  } catch (e) { fail(e); }
});

document.addEventListener("click", async (event) => {
  const txId = event.target.dataset?.deleteTx;
  const billId = event.target.dataset?.deleteBill;
  const toggleId = event.target.dataset?.toggleBill;
  const simId = event.target.dataset?.deleteSim;
  if (simId) { state.simItems = state.simItems.filter((i) => i.id !== simId); renderSimulator(); return; }
  try {
    if (txId) {
      if (!confirm("Excluir este lançamento?")) return;
      await mutate("transactions", async (rows) => {
        if (rows) return rows.filter((t) => String(t.id) !== txId);
        const { error } = await state.supabase.from("transactions").delete().eq("id", txId);
        if (error) throw error;
      });
    }
    if (billId) {
      if (!confirm("Excluir esta conta?")) return;
      await mutate("bills", async (rows) => {
        if (rows) return rows.filter((b) => String(b.id) !== billId);
        const { error } = await state.supabase.from("bills").delete().eq("id", billId);
        if (error) throw error;
      });
    }
    if (toggleId) {
      const bill = state.bills.find((b) => String(b.id) === toggleId);
      await mutate("bills", async (rows) => {
        if (rows) return rows.map((b) => String(b.id) === toggleId ? { ...b, paid: !b.paid } : b);
        const { error } = await state.supabase.from("bills").update({ paid: !bill.paid }).eq("id", toggleId);
        if (error) throw error;
      });
    }
  } catch (e) { fail(e); }
});

$("simForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number($("simAmount").value);
  if (!(amount > 0)) { setStatus("Informe um valor maior que zero para simular.", true); return; }
  state.simItems.push({ id: crypto.randomUUID(), description: $("simDesc").value.trim(), amount, type: $("simType").value });
  event.target.reset();
  renderSimulator();
  setStatus("Item adicionado à simulação (não foi salvo).");
});
$("simClearBtn").addEventListener("click", () => { state.simItems = []; renderSimulator(); });
$("seeAllBtn").addEventListener("click", () => $("txSection").scrollIntoView({ behavior: "smooth" }));
$("configSetupBtn").addEventListener("click", () => show("setupView"));
$("configLogoutBtn").addEventListener("click", () => $("logoutBtn").click());
document.querySelectorAll("[data-nav]").forEach((btn) => btn.addEventListener("click", () => {
  document.querySelectorAll("[data-nav]").forEach((b) => b.classList.toggle("active", b === btn));
  for (const id of ["configSection", "aboutSection"]) $(id).classList.toggle("hidden", id !== btn.dataset.nav);
  $(btn.dataset.nav).scrollIntoView({ behavior: "smooth", block: "start" });
}));
$("monthInput").addEventListener("change", render);
$("exportBtn").addEventListener("click", () => {
  const quote = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [["data", "tipo", "descricao", "categoria", "valor", "lancado_por"].join(";")];
  for (const t of state.transactions) {
    lines.push([t.date, t.type === "income" ? "receita" : "despesa", quote(t.description),
      quote(t.category), String(Number(t.amount)).replace(".", ","), quote(t.created_by_name)].join(";"));
  }
  const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "financas-do-casal-backup.csv";
  a.click();
  URL.revokeObjectURL(a.href);
});
$("logoutBtn").addEventListener("click", async () => {
  try {
    if (state.mode === "supabase" && state.supabase) await state.supabase.auth.signOut();
  } catch (e) { console.error(e); }
  state.user = null; state.household = null; state.mode = null;
  $("subtitle").textContent = "Controle suas finanças de forma fácil";
  show("setupView");
});

/* ---------- Início ---------- */
$("monthInput").value = today().slice(0, 7);
$("txDate").value = today();
$("billDue").value = today();
if (state.displayName) $("authName").value = state.displayName;
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
try {
  const saved = JSON.parse(localStorage.getItem("financas-supabase-config") || "null");
  const cfg = saved?.url && saved?.key ? saved : DEFAULT_CONFIG;
  $("cfgUrl").value = cfg.url;
  $("cfgKey").value = cfg.key;
  connectSupabase(cfg.url, cfg.key).catch(() => show("setupView"));
} catch {
  show("setupView");
}
