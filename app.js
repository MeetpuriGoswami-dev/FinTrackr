import { getData, setData, logActivity } from "./utils/storage.js";
import { formatINR, formatDate, formatRelative, isOverdue, todayISO, daysBetween, escapeHtml } from "./utils/format.js";
import { fireConfetti } from "./utils/confetti.js";

const FINANCE_CATEGORIES = ["Food","Travel","Bills","Shopping","Entertainment","Health","Education","Salary","Investment","Other"];

// ---------- Theme ----------
function applyTheme() {
  const s = getData("settings", { theme: "system", dailyAlertThreshold: 1000 });
  const dark = s.theme === "dark" || (s.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  if (window._charts) renderDashboard(); // refresh chart colors
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);

// ---------- Toast ----------
function toast(msg, kind = "success") {
  const root = document.getElementById("toast-root");
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity 0.2s"; }, 2200);
  setTimeout(() => el.remove(), 2500);
}

// ---------- Routing ----------
const TITLES = { dashboard: "Dashboard", finance: "Finance", tasks: "Tasks", goals: "Goals", notes: "Notes", settings: "Settings" };
const RENDERERS = {};
let currentSection = "dashboard";

function showSection(name) {
  currentSection = name;
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  document.getElementById(`section-${name}`).classList.add("active");
  document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.section === name));
  document.getElementById("page-title").textContent = TITLES[name];
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebar-backdrop").classList.remove("show");
  RENDERERS[name]?.();
  if (window.lucide) lucide.createIcons();
  window.scrollTo(0, 0);
}
window.showSection = showSection;

// ---------- Modal ----------
function openModal(html, onMount) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `<div class="modal-overlay" id="m-ovl"><div class="modal">${html}</div></div>`;
  const ovl = document.getElementById("m-ovl");
  ovl.addEventListener("click", e => { if (e.target === ovl) closeModal(); });
  if (window.lucide) lucide.createIcons();
  onMount?.(ovl);
}
function closeModal() { document.getElementById("modal-root").innerHTML = ""; }
window.closeModal = closeModal;

// ---------- DASHBOARD ----------
RENDERERS.dashboard = renderDashboard;
function renderDashboard() {
  const tx = getData("financeData", []);
  const tasks = getData("tasksData", []);
  const goals = getData("goalsData", []);
  const notes = getData("notesData", []);
  const activity = getData("activityLog", []);

  const income = tx.filter(t => t.type==="income").reduce((s,t)=>s+t.amount,0);
  const expense = tx.filter(t => t.type==="expense").reduce((s,t)=>s+t.amount,0);
  const now = new Date();
  const monthExpense = tx.filter(t => t.type==="expense" && new Date(t.date).getMonth()===now.getMonth() && new Date(t.date).getFullYear()===now.getFullYear()).reduce((s,t)=>s+t.amount,0);
  const pendingTasks = tasks.filter(t => t.status==="todo").length;
  const goalAvg = goals.length ? Math.round(goals.reduce((s,g)=>s+Math.min(100,(g.current/Math.max(g.target,1))*100),0)/goals.length) : 0;

  // category breakdown
  const catMap = new Map();
  tx.filter(t => t.type==="expense").forEach(t => catMap.set(t.category, (catMap.get(t.category)||0)+t.amount));
  const cats = [...catMap.entries()];

  // 6-month
  const months = [];
  for (let i=5;i>=0;i--) {
    const d = new Date(now.getFullYear(), now.getMonth()-i, 1);
    months.push({ label: d.toLocaleDateString("en-IN",{month:"short"}), income:0, expense:0, key: `${d.getFullYear()}-${d.getMonth()}` });
  }
  tx.forEach(t => {
    const d = new Date(t.date);
    const k = `${d.getFullYear()}-${d.getMonth()}`;
    const m = months.find(x => x.key===k);
    if (m) { if (t.type==="income") m.income += t.amount; else m.expense += t.amount; }
  });

  const sec = document.getElementById("section-dashboard");
  sec.innerHTML = `
    <div class="grid grid-4 mb-4">
      ${kpi("Balance", formatINR(income-expense), "wallet", "g-primary")}
      ${kpi("This Month Expense", formatINR(monthExpense), "trending-down", "g-destructive")}
      ${kpi("Pending Tasks", String(pendingTasks), "square-check-big", "g-info")}
      ${kpi("Avg Goal Progress", goalAvg+"%", "target", "g-goal")}
    </div>
    <div class="grid mb-4" style="grid-template-columns: 2fr 3fr;">
      <div class="card">
        <div class="font-semibold text-sm mb-3">Expense breakdown</div>
        ${cats.length===0 ? emptyChart("No expenses tracked yet") : `<div style="height:240px"><canvas id="chart-donut"></canvas></div>`}
      </div>
      <div class="card">
        <div class="font-semibold text-sm mb-3">Income vs Expense (6 months)</div>
        ${tx.length===0 ? emptyChart("Add transactions to see trends") : `<div style="height:240px"><canvas id="chart-bar"></canvas></div>`}
      </div>
    </div>
    <div class="grid mb-4" style="grid-template-columns: 2fr 1fr;">
      <div class="card">
        <div class="row" style="justify-content:space-between" >
          <div class="font-semibold text-sm">Recent transactions</div>
          <button class="btn btn-ghost btn-sm" onclick="showSection('finance')">View all →</button>
        </div>
        <div class="mt-3">
          ${tx.length===0 ? empty("Add your first expense","Transactions will appear here.") :
            `<div class="list">${tx.slice(0,5).map(t=>`
              <div class="list-item">
                <div class="dot ${t.type==="expense"?"dot-destructive":"dot-success"}"></div>
                <div style="flex:1;min-width:0">
                  <div class="text-sm font-semibold">${escapeHtml(t.category)}</div>
                  <div class="text-xs muted">${formatDate(t.date)}${t.note?" · "+escapeHtml(t.note):""}</div>
                </div>
                <div class="${t.type==="expense"?"amt-destructive":"amt-success"}">${t.type==="expense"?"−":"+"} ${formatINR(t.amount)}</div>
              </div>`).join("")}</div>`}
        </div>
      </div>
      <div class="card">
        <div class="row mb-3"><i data-lucide="activity" style="color:var(--primary)"></i><span class="font-semibold text-sm">Activity</span></div>
        ${activity.length===0 ? `<div class="text-xs muted" style="text-align:center;padding:24px 0">No activity yet.</div>` :
          `<div style="display:flex;flex-direction:column;gap:10px">${activity.slice(0,6).map(a=>`
            <div style="display:flex;gap:8px;align-items:flex-start">
              <div class="dot ${activityDot(a.kind)}" style="margin-top:6px"></div>
              <div style="flex:1;min-width:0">
                <div class="text-xs">${escapeHtml(a.message)}</div>
                <div class="text-xs muted" style="font-size:10px">${formatRelative(a.timestamp)}</div>
              </div>
            </div>`).join("")}</div>`}
      </div>
    </div>
    <div class="card">
      <div class="row" style="justify-content:space-between" >
        <div class="font-semibold text-sm">Recent notes</div>
        <button class="btn btn-ghost btn-sm" onclick="showSection('notes')">View all →</button>
      </div>
      <div class="mt-3">
        ${notes.length===0 ? empty("Create your first note","Quick thoughts will live here.") :
          `<div class="grid grid-3">${notes.slice(0,3).map(n=>`
            <div class="card card-hover" style="padding:14px">
              <div class="font-semibold text-sm">${escapeHtml(n.title)}</div>
              <div class="note-body mt-2">${escapeHtml(n.body)}</div>
              <div class="row mt-2">${n.tags.slice(0,3).map(t=>`<span class="badge">#${escapeHtml(t)}</span>`).join("")}</div>
            </div>`).join("")}</div>`}
      </div>
    </div>
  `;
  if (window.Chart) {
    if (window._charts) Object.values(window._charts).forEach(c=>c.destroy());
    window._charts = {};
    const dark = document.documentElement.classList.contains("dark");
    const tickColor = dark ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.65)";
    const gridColor = dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";
    const donut = document.getElementById("chart-donut");
    if (donut && cats.length) {
      window._charts.donut = new Chart(donut, {
        type: "doughnut",
        data: { labels: cats.map(c=>c[0]), datasets: [{ data: cats.map(c=>c[1]), backgroundColor: ["#a78bfa","#60a5fa","#34d399","#fbbf24","#f472b6","#fb7185","#22d3ee","#c084fc","#f59e0b","#94a3b8"], borderWidth: 0 }] },
        options: { maintainAspectRatio:false, cutout:"65%", plugins: { legend: { position:"bottom", labels:{ color: tickColor, boxWidth:10, font:{size:11} } } } }
      });
    }
    const bar = document.getElementById("chart-bar");
    if (bar && tx.length) {
      window._charts.bar = new Chart(bar, {
        type: "bar",
        data: { labels: months.map(m=>m.label), datasets: [
          { label:"Income", data: months.map(m=>m.income), backgroundColor:"#34d399", borderRadius: 6 },
          { label:"Expense", data: months.map(m=>m.expense), backgroundColor:"#fb7185", borderRadius: 6 }
        ]},
        options: { maintainAspectRatio:false, plugins: { legend:{ labels:{ color: tickColor, boxWidth:12, font:{size:11} } } }, scales: { x:{ ticks:{color:tickColor}, grid:{color:gridColor} }, y:{ ticks:{color:tickColor}, grid:{color:gridColor} } } }
      });
    }
  }
}
function kpi(label, value, icon, gradClass) {
  return `<div class="card kpi card-hover">
    <div class="kpi-orb ${gradClass}"></div>
    <div class="kpi-head"><span class="kpi-label">${label}</span><div class="kpi-icon ${gradClass}"><i data-lucide="${icon}"></i></div></div>
    <div class="kpi-value">${value}</div>
  </div>`;
}
function empty(title, desc) { return `<div class="empty"><div class="empty-title">${title}</div><div class="empty-desc">${desc}</div></div>`; }
function emptyChart(msg) { return `<div class="empty" style="height:240px;justify-content:center"><div class="empty-desc">${msg}</div></div>`; }
function activityDot(kind) { return ({finance:"dot-success",task:"dot-info",goal:"dot-goal",note:"dot-warning",settings:"dot-muted"})[kind]||"dot-muted"; }

// ---------- FINANCE ----------
RENDERERS.finance = renderFinance;
let financeFilter = { type:"all", cat:"all" };
function renderFinance() {
  const tx = getData("financeData", []);
  const settings = getData("settings", { dailyAlertThreshold: 1000 });
  const income = tx.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0);
  const expense = tx.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0);
  const today = todayISO();
  const todayExp = tx.filter(t=>t.type==="expense"&&t.date===today).reduce((s,t)=>s+t.amount,0);
  const filtered = tx.filter(t => (financeFilter.type==="all"||t.type===financeFilter.type) && (financeFilter.cat==="all"||t.category===financeFilter.cat));

  const sec = document.getElementById("section-finance");
  sec.innerHTML = `
    ${todayExp > settings.dailyAlertThreshold ? `<div class="alert alert-destructive mb-4"><i data-lucide="alert-triangle"></i><span>You've spent <strong>${formatINR(todayExp)}</strong> today, above your daily limit of ${formatINR(settings.dailyAlertThreshold)}.</span></div>` : ""}
    <div class="grid grid-3 mb-4">
      ${kpi("Balance", formatINR(income-expense), "wallet", "g-primary")}
      ${kpi("Total Income", formatINR(income), "trending-up", "g-success")}
      ${kpi("Total Expense", formatINR(expense), "trending-down", "g-destructive")}
    </div>
    <div class="card mb-4">
      <div class="font-semibold text-sm mb-3">Add transaction</div>
      <form id="fin-form" class="grid" style="grid-template-columns: repeat(6,1fr); gap:12px;">
        <div class="field"><label class="label">Type</label>
          <select class="select" name="type"><option value="expense">Expense</option><option value="income">Income</option></select></div>
        <div class="field"><label class="label">Amount (₹)</label><input class="input" name="amount" type="number" min="0" step="0.01" required placeholder="0" /></div>
        <div class="field"><label class="label">Category</label>
          <select class="select" name="category">${FINANCE_CATEGORIES.map(c=>`<option>${c}</option>`).join("")}</select></div>
        <div class="field"><label class="label">Date</label><input class="input" name="date" type="date" required value="${todayISO()}" /></div>
        <div class="field"><label class="label">Note</label><input class="input" name="note" placeholder="optional" /></div>
        <div class="field" style="justify-content:flex-end"><button class="btn btn-primary" type="submit"><i data-lucide="plus"></i>Add</button></div>
      </form>
    </div>
    <div class="card">
      <div class="row mb-3" style="justify-content:space-between">
        <div class="font-semibold text-sm">Transactions</div>
        <div class="row">
          <select class="select" id="fin-fil-type" style="width:auto"><option value="all">All types</option><option value="income">Income</option><option value="expense">Expense</option></select>
          <select class="select" id="fin-fil-cat" style="width:auto"><option value="all">All categories</option>${FINANCE_CATEGORIES.map(c=>`<option>${c}</option>`).join("")}</select>
        </div>
      </div>
      ${filtered.length===0 ? empty(tx.length===0?"Add your first expense":"No matches", tx.length===0?"Track income and expenses to see them here.":"Try removing a filter.") :
        `<div class="list">${filtered.map(t=>`
          <div class="list-item animate-fade-in">
            <div class="kpi-icon ${t.type==="expense"?"g-destructive":"g-success"}" style="width:32px;height:32px;box-shadow:none"><i data-lucide="${t.type==="expense"?"trending-down":"trending-up"}"></i></div>
            <div style="flex:1;min-width:0">
              <div class="row"><span class="text-sm font-semibold">${escapeHtml(t.category)}</span><span class="badge">${formatDate(t.date)}</span></div>
              ${t.note?`<div class="text-xs muted">${escapeHtml(t.note)}</div>`:""}
            </div>
            <div class="${t.type==="expense"?"amt-destructive":"amt-success"}">${t.type==="expense"?"−":"+"} ${formatINR(t.amount)}</div>
            <button class="icon-btn" data-del="${t.id}" aria-label="Delete"><i data-lucide="trash-2"></i></button>
          </div>`).join("")}</div>`}
    </div>
  `;
  document.getElementById("fin-fil-type").value = financeFilter.type;
  document.getElementById("fin-fil-cat").value = financeFilter.cat;
  document.getElementById("fin-fil-type").addEventListener("change", e => { financeFilter.type = e.target.value; renderFinance(); });
  document.getElementById("fin-fil-cat").addEventListener("change", e => { financeFilter.cat = e.target.value; renderFinance(); });
  document.getElementById("fin-form").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const num = Number(fd.get("amount"));
    if (!Number.isFinite(num) || num <= 0) return toast("Enter a valid amount", "error");
    const next = [{ id: crypto.randomUUID(), type: fd.get("type"), amount: num, category: fd.get("category"), date: fd.get("date"), note: (fd.get("note")||"").toString().trim() || undefined, createdAt: Date.now() }, ...tx];
    setData("financeData", next);
    logActivity("finance", `Added ${formatINR(num)} ${fd.get("type")} (${fd.get("category")})`);
    toast("Transaction added");
    renderFinance();
  });
  sec.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.del;
    const t = tx.find(x => x.id===id);
    setData("financeData", tx.filter(x => x.id !== id));
    if (t) logActivity("finance", `Removed ${formatINR(t.amount)} ${t.type}`);
    toast("Transaction deleted");
    renderFinance();
  }));
}

// ---------- TASKS ----------
RENDERERS.tasks = renderTasks;
let taskTab = "todo";
function renderTasks() {
  const tasks = getData("tasksData", []);
  const todo = tasks.filter(t=>t.status==="todo");
  const done = tasks.filter(t=>t.status==="done");
  const overdueCount = todo.filter(t=>isOverdue(t.dueDate)).length;
  const list = taskTab==="todo" ? todo : done;
  const sec = document.getElementById("section-tasks");
  sec.innerHTML = `
    <div class="card mb-4">
      <div class="font-semibold text-sm mb-3">Quick add task</div>
      <form id="task-form" class="row" style="gap:12px">
        <input class="input" name="title" placeholder="What needs to be done?" required style="flex:1;min-width:200px" />
        <select class="select" name="priority" style="width:auto"><option value="medium">Medium</option><option value="high">High</option><option value="low">Low</option></select>
        <input class="input" name="dueDate" type="date" style="width:auto" />
        <button class="btn btn-primary" type="submit"><i data-lucide="plus"></i>Add</button>
      </form>
    </div>
    ${overdueCount>0 ? `<div class="alert alert-destructive mb-4"><i data-lucide="alert-circle"></i><span>You have <strong>${overdueCount}</strong> overdue task${overdueCount===1?"":"s"}.</span></div>` : ""}
    <div class="tabs mb-4">
      <button class="tab ${taskTab==="todo"?"active":""}" data-tab="todo">To Do (${todo.length})</button>
      <button class="tab ${taskTab==="done"?"active":""}" data-tab="done">Done (${done.length})</button>
    </div>
    ${list.length===0 ? empty(taskTab==="todo"?"Create your first task":"Nothing completed yet", taskTab==="todo"?"Tasks you add will appear here.":"Finish a task to see it here.") :
      `<div class="grid" style="gap:8px">${list.map(t=>{
        const od = t.status==="todo" && isOverdue(t.dueDate);
        return `<div class="task ${t.status==="done"?"done":""} ${od?"overdue":""} animate-fade-in">
          <div class="checkbox ${t.status==="done"?"checked":""}" data-toggle="${t.id}"><i data-lucide="check"></i></div>
          <div style="flex:1;min-width:0">
            <div class="row">
              <span class="task-title">${escapeHtml(t.title)}</span>
              <span class="badge badge-priority-${t.priority}">${t.priority}</span>
              ${t.dueDate?`<span class="badge ${od?"badge-overdue":""}">${od?"Overdue · ":"Due "}${formatDate(t.dueDate)}</span>`:""}
            </div>
          </div>
          <button class="icon-btn" data-del="${t.id}" aria-label="Delete"><i data-lucide="trash-2"></i></button>
        </div>`;
      }).join("")}</div>`}
  `;
  sec.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => { taskTab = b.dataset.tab; renderTasks(); }));
  document.getElementById("task-form").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = (fd.get("title")||"").toString().trim();
    if (!title) return;
    const t = { id: crypto.randomUUID(), title, priority: fd.get("priority"), dueDate: fd.get("dueDate")||undefined, status: "todo", createdAt: Date.now() };
    setData("tasksData", [t, ...tasks]);
    logActivity("task", `Added task: ${title}`);
    renderTasks();
  });
  sec.querySelectorAll("[data-toggle]").forEach(c => c.addEventListener("click", () => {
    const id = c.dataset.toggle;
    const next = tasks.map(t => {
      if (t.id !== id) return t;
      const status = t.status==="done" ? "todo" : "done";
      logActivity("task", status==="done" ? `Completed task: ${t.title}` : `Reopened task: ${t.title}`);
      return { ...t, status, completedAt: status==="done"?Date.now():undefined };
    });
    setData("tasksData", next);
    renderTasks();
  }));
  sec.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.del;
    const t = tasks.find(x=>x.id===id);
    setData("tasksData", tasks.filter(x=>x.id!==id));
    if (t) logActivity("task", `Deleted task: ${t.title}`);
    toast("Task deleted");
    renderTasks();
  }));
}

// ---------- GOALS ----------
RENDERERS.goals = renderGoals;
function renderGoals() {
  const goals = getData("goalsData", []);
  const sec = document.getElementById("section-goals");
  sec.innerHTML = `
    <div class="card mb-4">
      <div class="font-semibold text-sm mb-3">Add goal</div>
      <form id="goal-form" class="grid" style="grid-template-columns:2fr 1fr 1fr 1fr auto;gap:12px">
        <div class="field"><label class="label">Title</label><input class="input" name="title" required placeholder="e.g. Save for trip" /></div>
        <div class="field"><label class="label">Target (₹)</label><input class="input" name="target" type="number" min="0" required /></div>
        <div class="field"><label class="label">Current</label><input class="input" name="current" type="number" min="0" placeholder="0" /></div>
        <div class="field"><label class="label">Deadline</label><input class="input" name="deadline" type="date" /></div>
        <div class="field" style="justify-content:flex-end"><button class="btn btn-primary" type="submit"><i data-lucide="plus"></i>Add</button></div>
      </form>
    </div>
    ${goals.length===0 ? empty("Set your first goal","Goals you create will appear here with progress bars.") :
      `<div class="grid grid-3">${goals.map(g => {
        const pct = Math.min(100, Math.round((g.current/Math.max(g.target,1))*100));
        const days = g.deadline ? daysBetween(new Date(), new Date(g.deadline)) : null;
        const step = Math.max(1, Math.round(g.target * 0.05));
        const completed = g.current >= g.target;
        return `<div class="card card-hover goal-card animate-fade-in">
          ${completed ? `<i data-lucide="trophy" style="position:absolute;right:14px;top:14px;color:var(--warning);width:20px;height:20px"></i>` : ""}
          <div class="row" style="justify-content:space-between">
            <div style="min-width:0">
              <div class="font-semibold">${escapeHtml(g.title)}</div>
              <div class="text-xs muted mt-2">${formatINR(g.current)} of ${formatINR(g.target)}</div>
            </div>
            <button class="icon-btn" data-gdel="${g.id}"><i data-lucide="trash-2"></i></button>
          </div>
          <div class="mt-3"><div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
            <div class="row mt-2" style="justify-content:space-between">
              <span class="text-xs font-semibold" style="color:var(--goal)">${pct}%</span>
              ${g.deadline ? `<span class="badge" style="${days<0?"color:var(--destructive)":(days<=7?"color:var(--warning)":"")}">${days<0?Math.abs(days)+"d overdue":days===0?"Due today":days+"d left"} · ${formatDate(g.deadline)}</span>` : ""}
            </div>
          </div>
          <div class="row mt-3">
            <button class="btn btn-outline btn-sm" data-gadj="${g.id}" data-d="-${step}" ${g.current===0?"disabled":""}><i data-lucide="minus"></i></button>
            <span class="text-xs muted" style="flex:1;text-align:center">±${formatINR(step)}</span>
            <button class="btn btn-outline btn-sm" data-gadj="${g.id}" data-d="${step}" ${completed?"disabled":""}><i data-lucide="plus"></i></button>
          </div>
        </div>`;
      }).join("")}</div>`}
  `;
  document.getElementById("goal-form").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const tgt = Number(fd.get("target")), cur = Number(fd.get("current")||"0");
    const title = (fd.get("title")||"").toString().trim();
    if (!title || !Number.isFinite(tgt) || tgt<=0) return toast("Enter title and a valid target","error");
    const g = { id: crypto.randomUUID(), title, target: tgt, current: Math.max(0,cur), deadline: fd.get("deadline")||undefined, createdAt: Date.now(), completed: cur>=tgt };
    setData("goalsData", [g, ...goals]);
    logActivity("goal", `Added goal: ${title}`);
    renderGoals();
  });
  sec.querySelectorAll("[data-gadj]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.gadj, delta = Number(b.dataset.d);
    const next = goals.map(g => {
      if (g.id !== id) return g;
      const cur = Math.max(0, Math.min(g.target, g.current + delta));
      const nowDone = cur >= g.target;
      if (nowDone && !g.completed) { fireConfetti(); toast(`🎉 Goal completed: ${g.title}`); logActivity("goal", `Completed goal: ${g.title}`); }
      return { ...g, current: cur, completed: nowDone };
    });
    setData("goalsData", next);
    renderGoals();
  }));
  sec.querySelectorAll("[data-gdel]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.gdel;
    const g = goals.find(x=>x.id===id);
    setData("goalsData", goals.filter(x=>x.id!==id));
    if (g) logActivity("goal", `Deleted goal: ${g.title}`);
    toast("Goal deleted"); renderGoals();
  }));
}

// ---------- NOTES ----------
RENDERERS.notes = renderNotes;
let noteState = { query: "", tag: null };
function renderNotes() {
  const notes = getData("notesData", []);
  const tags = [...new Set(notes.flatMap(n => n.tags))].sort();
  const q = noteState.query.toLowerCase();
  const filtered = notes.filter(n => {
    if (noteState.tag && !n.tags.includes(noteState.tag)) return false;
    if (!q) return true;
    return n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || n.tags.some(t=>t.toLowerCase().includes(q));
  });
  const sec = document.getElementById("section-notes");
  sec.innerHTML = `
    <div class="row mb-4" style="gap:12px">
      <input class="input" id="note-search" placeholder="Search notes…" value="${escapeHtml(noteState.query)}" style="flex:1;min-width:200px" />
      <button class="btn btn-primary" id="note-new"><i data-lucide="plus"></i>New note</button>
    </div>
    ${tags.length>0 ? `<div class="row mb-4">
      <span class="tag-pill ${!noteState.tag?"active":""}" data-tag="">All</span>
      ${tags.map(t=>`<span class="tag-pill ${noteState.tag===t?"active":""}" data-tag="${escapeHtml(t)}">#${escapeHtml(t)}</span>`).join("")}
    </div>` : ""}
    ${filtered.length===0 ? empty(notes.length===0?"Create your first note":"No notes match", notes.length===0?"Capture ideas, todos and references here.":"Try a different search.") :
      `<div class="grid grid-3">${filtered.map(n=>`
        <div class="card card-hover note-card animate-fade-in">
          <div class="row" style="justify-content:space-between">
            <div class="font-semibold text-sm">${escapeHtml(n.title)}</div>
            <div class="delete-row"><button class="icon-btn" data-nedit="${n.id}"><i data-lucide="pencil"></i></button><button class="icon-btn" data-ndel="${n.id}"><i data-lucide="trash-2"></i></button></div>
          </div>
          <div class="note-body">${escapeHtml(n.body)}</div>
          <div class="row mt-2">${n.tags.map(t=>`<span class="badge">#${escapeHtml(t)}</span>`).join("")}<span class="text-xs muted" style="margin-left:auto;font-size:10px">${formatRelative(n.updatedAt)}</span></div>
        </div>`).join("")}</div>`}
  `;
  document.getElementById("note-search").addEventListener("input", e => { noteState.query = e.target.value; renderNotes(); });
  sec.querySelectorAll("[data-tag]").forEach(p => p.addEventListener("click", () => { const t=p.dataset.tag; noteState.tag = t === noteState.tag || t==="" ? (t===""?null:null) : t; renderNotes(); }));
  document.getElementById("note-new").addEventListener("click", () => openNoteEditor(null));
  sec.querySelectorAll("[data-nedit]").forEach(b => b.addEventListener("click", () => openNoteEditor(notes.find(n=>n.id===b.dataset.nedit))));
  sec.querySelectorAll("[data-ndel]").forEach(b => b.addEventListener("click", () => {
    const n = notes.find(x=>x.id===b.dataset.ndel);
    setData("notesData", notes.filter(x=>x.id!==b.dataset.ndel));
    if (n) logActivity("note", `Deleted note: ${n.title}`);
    toast("Note deleted"); renderNotes();
  }));
}
function openNoteEditor(existing) {
  const n = existing || { id: "", title: "", body: "", tags: [] };
  openModal(`
    <h3 class="modal-title">${n.id?"Edit note":"New note"}</h3>
    <p class="modal-desc">Stored locally on your device.</p>
    <form id="ne-form" class="grid" style="gap:12px">
      <div class="field"><label class="label">Title</label><input class="input" name="title" value="${escapeHtml(n.title)}" autofocus /></div>
      <div class="field"><label class="label">Body</label><textarea class="textarea" name="body" rows="8">${escapeHtml(n.body)}</textarea></div>
      <div class="field"><label class="label">Tags (comma separated)</label><input class="input" name="tags" value="${escapeHtml(n.tags.join(", "))}" placeholder="ideas, work" /></div>
      <div class="modal-footer"><button type="button" class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" type="submit">Save</button></div>
    </form>
  `, () => {
    document.getElementById("ne-form").addEventListener("submit", e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const title = (fd.get("title")||"").toString().trim();
      const body = (fd.get("body")||"").toString().trim();
      const tags = (fd.get("tags")||"").toString().split(",").map(t=>t.trim()).filter(Boolean);
      if (!title && !body) return toast("Add a title or body","error");
      const notes = getData("notesData", []);
      const now = Date.now();
      if (!n.id) {
        const note = { id: crypto.randomUUID(), title: title||"Untitled", body, tags, createdAt: now, updatedAt: now };
        setData("notesData", [note, ...notes]);
        logActivity("note", `Added note: ${note.title}`);
      } else {
        setData("notesData", notes.map(x => x.id===n.id ? { ...x, title: title||"Untitled", body, tags, updatedAt: now } : x));
        logActivity("note", `Updated note: ${title||"Untitled"}`);
      }
      toast("Saved");
      closeModal(); renderNotes();
    });
  });
}

// ---------- SETTINGS ----------
RENDERERS.settings = renderSettings;
function renderSettings() {
  const s = getData("settings", { theme:"system", dailyAlertThreshold: 1000 });
  const sec = document.getElementById("section-settings");
  sec.innerHTML = `
    <div class="grid" style="gap:16px;max-width:720px">
      <div class="card">
        <div class="font-semibold mb-2">Appearance</div>
        <div class="muted text-sm mb-3">Choose how the dashboard looks.</div>
        <div class="grid grid-3">
          ${["system","light","dark"].map(m => `<button class="card card-hover" style="padding:16px;text-align:center;border:${s.theme===m?"1px solid var(--primary);box-shadow:0 0 14px -2px rgba(139,92,246,0.3)":""}" data-theme-set="${m}"><i data-lucide="${m==="dark"?"moon":m==="light"?"sun":"monitor"}"></i><div class="text-sm font-semibold mt-2" style="text-transform:capitalize">${m}</div></button>`).join("")}
        </div>
      </div>
      <div class="card">
        <div class="font-semibold mb-2">Daily spend alert</div>
        <div class="muted text-sm mb-3">Show a warning on Finance when today's expenses exceed this.</div>
        <form id="thr-form" class="row" style="gap:12px;align-items:flex-end">
          <div class="field"><label class="label">Threshold (₹ / day)</label><input class="input" name="threshold" type="number" min="0" value="${s.dailyAlertThreshold}" style="width:160px" /></div>
          <button class="btn btn-primary" type="submit">Save</button>
        </form>
      </div>
      <div class="card">
        <div class="font-semibold mb-2">Data</div>
        <div class="muted text-sm mb-3">Backup, restore or wipe your local data.</div>
        <div class="row">
          <button class="btn btn-outline" id="export-btn"><i data-lucide="download"></i>Export JSON</button>
          <button class="btn btn-outline" id="import-btn"><i data-lucide="upload"></i>Import JSON</button>
          <input type="file" id="import-file" accept="application/json" style="display:none" />
          <button class="btn btn-destructive" id="clear-btn"><i data-lucide="trash-2"></i>Clear all data</button>
        </div>
      </div>
      <div class="card">
        <div class="font-semibold mb-2">Privacy</div>
        <div class="muted text-sm">All data lives in your browser's localStorage. Nothing is uploaded.</div>
      </div>
    </div>
  `;
  sec.querySelectorAll("[data-theme-set]").forEach(b => b.addEventListener("click", () => {
    setData("settings", { ...s, theme: b.dataset.themeSet }); applyTheme(); renderSettings();
  }));
  document.getElementById("thr-form").addEventListener("submit", e => {
    e.preventDefault();
    const v = Number(new FormData(e.target).get("threshold"));
    if (!Number.isFinite(v) || v < 0) return toast("Enter a valid amount","error");
    setData("settings", { ...s, dailyAlertThreshold: v });
    toast("Threshold saved");
  });
  document.getElementById("export-btn").addEventListener("click", () => {
    const data = {};
    ["financeData","tasksData","goalsData","notesData","settings","activityLog"].forEach(k => data[k] = getData(k, null));
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), data }, null, 2)], { type:"application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `dashboard-backup-${todayISO()}.json`; a.click();
    URL.revokeObjectURL(url);
    toast("Backup downloaded");
  });
  document.getElementById("import-btn").addEventListener("click", () => document.getElementById("import-file").click());
  document.getElementById("import-file").addEventListener("change", e => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const parsed = JSON.parse(String(r.result));
        const data = parsed?.data ?? parsed;
        if (!data || typeof data !== "object") throw new Error("Invalid file");
        const known = ["financeData","tasksData","goalsData","notesData","settings","activityLog"].filter(k => k in data);
        if (!known.length) throw new Error("No recognizable data");
        if (!confirm("This will overwrite existing data. Continue?")) return;
        known.forEach(k => { if (data[k] != null) setData(k, data[k]); });
        toast("Data imported"); applyTheme(); renderSettings();
      } catch (err) { toast(`Import failed: ${err.message}`, "error"); }
    };
    r.readAsText(f);
    e.target.value = "";
  });
  document.getElementById("clear-btn").addEventListener("click", () => {
    const v = prompt('Type DELETE to confirm wiping all data');
    if (v !== "DELETE") return;
    ["financeData","tasksData","goalsData","notesData","settings","activityLog"].forEach(k => localStorage.removeItem(k));
    toast("All data cleared"); applyTheme(); renderSettings();
  });
}

// ---------- Quick add modals ----------
function openQuickAdd(kind) {
  if (kind === "expense") {
    openModal(`<h3 class="modal-title">Add transaction</h3><p class="modal-desc">Track an income or expense in INR.</p>
      <form id="qa-form" class="grid" style="gap:12px">
        <div class="seg"><button type="button" class="active-expense" data-qt="expense">Expense</button><button type="button" data-qt="income">Income</button></div>
        <input type="hidden" name="type" value="expense" />
        <div class="field"><label class="label">Amount (₹)</label><input class="input" name="amount" type="number" min="0" step="0.01" required autofocus /></div>
        <div class="row" style="gap:12px"><div class="field" style="flex:1"><label class="label">Category</label><select class="select" name="category">${FINANCE_CATEGORIES.map(c=>`<option>${c}</option>`).join("")}</select></div>
          <div class="field" style="flex:1"><label class="label">Date</label><input class="input" name="date" type="date" value="${todayISO()}" required /></div></div>
        <div class="field"><label class="label">Note</label><input class="input" name="note" placeholder="optional" /></div>
        <div class="modal-footer"><button type="button" class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" type="submit">Save</button></div>
      </form>`, () => {
        const form = document.getElementById("qa-form");
        form.querySelectorAll("[data-qt]").forEach(b => b.addEventListener("click", () => {
          form.querySelectorAll("[data-qt]").forEach(x => { x.classList.remove("active-expense","active-income"); });
          b.classList.add(b.dataset.qt==="expense"?"active-expense":"active-income");
          form.querySelector("[name=type]").value = b.dataset.qt;
        }));
        form.addEventListener("submit", e => {
          e.preventDefault();
          const fd = new FormData(form);
          const num = Number(fd.get("amount"));
          if (!Number.isFinite(num) || num <= 0) return toast("Enter a valid amount","error");
          const tx = getData("financeData", []);
          setData("financeData", [{ id: crypto.randomUUID(), type: fd.get("type"), amount: num, category: fd.get("category"), date: fd.get("date"), note: (fd.get("note")||"").toString().trim()||undefined, createdAt: Date.now() }, ...tx]);
          logActivity("finance", `Added ${formatINR(num)} ${fd.get("type")} (${fd.get("category")})`);
          toast("Transaction added"); closeModal();
          if (currentSection==="dashboard"||currentSection==="finance") RENDERERS[currentSection]();
        });
      });
  } else if (kind === "task") {
    openModal(`<h3 class="modal-title">Add task</h3><p class="modal-desc">What needs to get done?</p>
      <form id="qa-form" class="grid" style="gap:12px">
        <div class="field"><label class="label">Title</label><input class="input" name="title" required autofocus /></div>
        <div class="row" style="gap:12px"><div class="field" style="flex:1"><label class="label">Priority</label><select class="select" name="priority"><option value="medium">Medium</option><option value="high">High</option><option value="low">Low</option></select></div>
          <div class="field" style="flex:1"><label class="label">Due date</label><input class="input" name="dueDate" type="date" /></div></div>
        <div class="modal-footer"><button type="button" class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" type="submit">Save</button></div>
      </form>`, () => {
        document.getElementById("qa-form").addEventListener("submit", e => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const title = (fd.get("title")||"").toString().trim();
          if (!title) return toast("Enter a title","error");
          const tasks = getData("tasksData", []);
          setData("tasksData", [{ id: crypto.randomUUID(), title, priority: fd.get("priority"), dueDate: fd.get("dueDate")||undefined, status:"todo", createdAt: Date.now() }, ...tasks]);
          logActivity("task", `Added task: ${title}`);
          toast("Task added"); closeModal();
          if (currentSection==="dashboard"||currentSection==="tasks") RENDERERS[currentSection]();
        });
      });
  } else if (kind === "note") {
    openNoteEditor(null);
  }
}

// ---------- Global Search ----------
function openSearch() {
  document.getElementById("search-modal").classList.remove("hidden");
  const input = document.getElementById("search-input");
  input.value = ""; input.focus();
  renderSearchResults("");
  if (window.lucide) lucide.createIcons();
}
function closeSearch() { document.getElementById("search-modal").classList.add("hidden"); }
function renderSearchResults(q) {
  const root = document.getElementById("search-results");
  q = q.trim().toLowerCase();
  if (!q) { root.innerHTML = `<div class="text-sm muted" style="text-align:center;padding:24px">Start typing to search across your data.</div>`; return; }
  const tx = getData("financeData",[]).filter(t => t.category.toLowerCase().includes(q) || (t.note||"").toLowerCase().includes(q) || String(t.amount).includes(q)).slice(0,5);
  const tasks = getData("tasksData",[]).filter(t => t.title.toLowerCase().includes(q)).slice(0,5);
  const notes = getData("notesData",[]).filter(n => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || n.tags.some(t=>t.toLowerCase().includes(q))).slice(0,5);
  const goals = getData("goalsData",[]).filter(g => g.title.toLowerCase().includes(q)).slice(0,5);
  const total = tx.length+tasks.length+notes.length+goals.length;
  if (!total) { root.innerHTML = `<div class="text-sm muted" style="text-align:center;padding:24px">No results for "${escapeHtml(q)}".</div>`; return; }
  root.innerHTML = [
    tx.length ? `<div class="group-label">Transactions</div>${tx.map(t=>`<div class="search-result" data-go="finance"><div class="${t.type==="expense"?"amt-destructive":"amt-success"}">${t.type==="expense"?"−":"+"} ${formatINR(t.amount)}</div><div style="flex:1;min-width:0"><div class="text-sm font-semibold">${escapeHtml(t.category)}</div><div class="text-xs muted">${formatDate(t.date)}${t.note?" · "+escapeHtml(t.note):""}</div></div></div>`).join("")}` : "",
    tasks.length ? `<div class="group-label">Tasks</div>${tasks.map(t=>`<div class="search-result" data-go="tasks"><i data-lucide="square-check-big" style="color:var(--info)"></i><div style="flex:1;min-width:0"><div class="text-sm font-semibold">${escapeHtml(t.title)}</div><div class="text-xs muted">${t.priority} priority${t.dueDate?" · due "+formatDate(t.dueDate):""}</div></div></div>`).join("")}` : "",
    notes.length ? `<div class="group-label">Notes</div>${notes.map(n=>`<div class="search-result" data-go="notes"><i data-lucide="sticky-note" style="color:var(--goal)"></i><div style="flex:1;min-width:0"><div class="text-sm font-semibold">${escapeHtml(n.title||"Untitled")}</div><div class="text-xs muted">${escapeHtml(n.body.slice(0,80))}</div></div></div>`).join("")}` : "",
    goals.length ? `<div class="group-label">Goals</div>${goals.map(g=>`<div class="search-result" data-go="goals"><span class="text-xs font-semibold" style="color:var(--goal)">${Math.round((g.current/Math.max(g.target,1))*100)}%</span><div style="flex:1;min-width:0"><div class="text-sm font-semibold">${escapeHtml(g.title)}</div><div class="text-xs muted">${formatINR(g.current)} of ${formatINR(g.target)}</div></div></div>`).join("")}` : "",
  ].join("");
  root.querySelectorAll("[data-go]").forEach(r => r.addEventListener("click", () => { closeSearch(); showSection(r.dataset.go); }));
  if (window.lucide) lucide.createIcons();
}

// ---------- Wire up ----------
function setupTopbar() {
  document.querySelectorAll(".nav-item[data-section]").forEach(b => b.addEventListener("click", () => showSection(b.dataset.section)));
  document.getElementById("menu-toggle").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
    document.getElementById("sidebar-backdrop").classList.toggle("show");
  });
  document.getElementById("sidebar-backdrop").addEventListener("click", () => {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebar-backdrop").classList.remove("show");
  });
  // dropdowns
  function setupDD(btnId, menuId) {
    const btn = document.getElementById(btnId), menu = document.getElementById(menuId);
    btn.addEventListener("click", e => { e.stopPropagation(); document.querySelectorAll(".dropdown.show").forEach(d => { if (d!==menu) d.classList.remove("show"); }); menu.classList.toggle("show"); });
  }
  setupDD("quickadd-btn","quickadd-menu");
  setupDD("theme-btn","theme-menu");
  document.addEventListener("click", () => document.querySelectorAll(".dropdown.show").forEach(d => d.classList.remove("show")));
  document.querySelectorAll("[data-quickadd]").forEach(b => b.addEventListener("click", () => { document.getElementById("quickadd-menu").classList.remove("show"); openQuickAdd(b.dataset.quickadd); }));
  document.querySelectorAll("[data-theme]").forEach(b => b.addEventListener("click", () => {
    document.getElementById("theme-menu").classList.remove("show");
    setData("settings", { ...getData("settings",{theme:"system",dailyAlertThreshold:1000}), theme: b.dataset.theme });
    applyTheme();
    if (currentSection === "settings") renderSettings();
  }));
  document.getElementById("search-btn").addEventListener("click", openSearch);
  document.getElementById("search-close").addEventListener("click", closeSearch);
  document.getElementById("search-modal").addEventListener("click", e => { if (e.target.id==="search-modal") closeSearch(); });
  document.getElementById("search-input").addEventListener("input", e => renderSearchResults(e.target.value));
  document.addEventListener("keydown", e => { if (e.key === "Escape") { closeSearch(); closeModal(); } });
}

// ---------- Init ----------
window.addEventListener("DOMContentLoaded", () => {
  applyTheme();
  setupTopbar();
  showSection("dashboard");
  // Render lucide icons after DOM populated; done inside showSection too
  setTimeout(() => window.lucide && lucide.createIcons(), 50);
});
