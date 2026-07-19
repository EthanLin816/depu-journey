/* ============================================================
   我的德扑历程 · 个人流水（数据仅存本机 localStorage）
   ============================================================ */

const STORAGE_KEY = "depu_journey_standalone_v1";
const CUR_SYMBOL = { RMB: "¥", USD: "$" };

let entries = [];
let activeCur = "RMB";   // 走势图/统计当前查看的货币
let editingId = null;

/* ---------------- 存储 ---------------- */
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) entries = JSON.parse(raw) || [];
  } catch (e) { console.error(e); }
  if (!Array.isArray(entries)) entries = [];
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); }
  catch (e) { console.error(e); }
}

/* ---------------- 工具 ---------------- */
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function $(s, r = document) { return r.querySelector(s); }
function $all(s, r = document) { return [...r.querySelectorAll(s)]; }
function todayStr() {
  const d = new Date(), p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function fmtNum(n) {
  if (!isFinite(n)) n = 0;
  return (Math.round(n * 100) / 100).toLocaleString("zh-CN", { maximumFractionDigits: 2 });
}
function curSymbol(c) { return CUR_SYMBOL[c] || (c ? c + " " : ""); }
function signClass(n) { return n > 0 ? "up" : n < 0 ? "down" : "zero-c"; }
function money(cur, n) { return curSymbol(cur) + fmtNum(n); }
function signedMoney(cur, n) {
  const txt = (n > 0 ? "+" : n < 0 ? "-" : "") + curSymbol(cur) + fmtNum(Math.abs(n));
  return `<span class="${signClass(n)}">${txt}</span>`;
}
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function currencies() {
  const set = new Set();
  entries.forEach(e => set.add(e.currency || "RMB"));
  if (!set.has("RMB")) set.add("RMB");
  if (!set.has("USD")) set.add("USD");
  return [...set];
}
function sorted() {
  return [...entries].sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createdAt - a.createdAt);
}

/* ---------------- 渲染 ---------------- */
function renderAll() {
  renderCurToggle();
  renderStats();
  renderChart();
  renderList();
}

function renderCurToggle() {
  const curs = currencies();
  if (!curs.includes(activeCur)) activeCur = curs[0];
  $("#curToggle").innerHTML = curs.map(c =>
    `<button data-cur="${c}" class="${c === activeCur ? "active" : ""}">${c}</button>`).join("");
}

function renderStats() {
  const byCur = {};
  let total = 0, wins = 0;
  entries.forEach(e => {
    const cur = e.currency || "RMB";
    const p = Number(e.profit) || 0;
    const b = (byCur[cur] = byCur[cur] || { games: 0, profit: 0, hours: 0, wins: 0, best: -Infinity, worst: Infinity });
    b.games++; b.profit += p; b.hours += Number(e.hours) || 0;
    if (p > 0) { b.wins++; wins++; }
    b.best = Math.max(b.best, p); b.worst = Math.min(b.worst, p);
    total++;
  });
  const b = byCur[activeCur] || { games: 0, profit: 0, hours: 0, wins: 0, best: 0, worst: 0 };
  const winRate = b.games ? Math.round((b.wins / b.games) * 100) : 0;
  const hourly = b.hours > 0 ? `${signedMoney(activeCur, Math.round(b.profit / b.hours))}/小时` : "未填时长";

  const cards = [
    { label: `${activeCur} 净盈亏`, html: `<span style="font-size:26px">${signedMoney(activeCur, b.profit)}</span>`, sub: `${b.games} 场` },
    { label: "胜率", value: `${winRate}%`, sub: `赢 ${b.wins} / ${b.games} 场` },
    { label: "时薪", html: hourly, sub: b.hours > 0 ? `共 ${fmtNum(b.hours)} 小时` : "填时长后自动算" },
    { label: "单场最高 / 最低", html: `${signedMoney(activeCur, b.best === -Infinity ? 0 : b.best)} / ${signedMoney(activeCur, b.worst === Infinity ? 0 : b.worst)}`, sub: `全部 ${total} 场记录` },
  ];
  $("#statGrid").innerHTML = cards.map(c => `
    <div class="stat-card">
      <div class="stat-label">${c.label}</div>
      <div class="stat-value">${c.html || c.value}</div>
      <div class="stat-sub">${c.sub || ""}</div>
    </div>`).join("");
}

function renderChart() {
  const rows = entries
    .filter(e => (e.currency || "RMB") === activeCur)
    .sort((a, b) => (a.date || "").localeCompare(b.date || "") || a.createdAt - b.createdAt);
  const box = $("#chart");
  $("#chartMeta").textContent = rows.length ? `${activeCur} · ${rows.length} 场` : "";
  if (rows.length < 2) {
    box.innerHTML = `<div class="chart-empty">${rows.length === 0 ? `还没有 ${activeCur} 记录` : "至少 2 场才能画走势"}</div>`;
    return;
  }
  let cum = 0;
  const pts = rows.map(e => { cum += Number(e.profit) || 0; return { date: e.date, cum }; });

  const W = 860, H = 260, padX = 56, padY = 28;
  const xs = i => padX + (W - padX * 2) * (i / (pts.length - 1));
  const vals = pts.map(p => p.cum).concat(0);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min -= 1; max += 1; }
  const ys = v => padY + (H - padY * 2) * (1 - (v - min) / (max - min));

  const line = pts.map((p, i) => `${i ? "L" : "M"}${xs(i).toFixed(1)},${ys(p.cum).toFixed(1)}`).join(" ");
  const area = `${line} L${xs(pts.length - 1).toFixed(1)},${ys(min).toFixed(1)} L${xs(0).toFixed(1)},${ys(min).toFixed(1)} Z`;
  const last = pts[pts.length - 1];

  box.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="累计盈亏走势">
      <defs><linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e9c46a"/><stop offset="100%" stop-color="#e9c46a" stop-opacity="0"/>
      </linearGradient></defs>
      <line class="zero" x1="${padX}" y1="${ys(0).toFixed(1)}" x2="${W - padX}" y2="${ys(0).toFixed(1)}" />
      <path class="area" d="${area}" />
      <path class="line" d="${line}" />
      <circle class="dot" cx="${xs(pts.length - 1).toFixed(1)}" cy="${ys(last.cum).toFixed(1)}" r="4.5" />
      <text class="lbl" x="6" y="${(ys(max) + 4).toFixed(1)}">${money(activeCur, max)}</text>
      <text class="lbl" x="6" y="${(ys(min) + 4).toFixed(1)}">${money(activeCur, min)}</text>
      <text class="lbl" x="${(W - padX).toFixed(1)}" y="${Math.max(padY, ys(last.cum) - 10).toFixed(1)}" text-anchor="end" style="fill:var(--gold);font-weight:700">累计 ${money(activeCur, last.cum)}</text>
      <text class="lbl" x="${xs(0).toFixed(1)}" y="${H - 6}" text-anchor="start">${pts[0].date || ""}</text>
      <text class="lbl" x="${(W - padX).toFixed(1)}" y="${H - 6}" text-anchor="end">${last.date || ""}</text>
    </svg>`;
}

function renderList() {
  const q = ($("#search").value || "").trim().toLowerCase();
  const cf = $("#filterCur").value;
  let rows = sorted();
  if (cf) rows = rows.filter(e => (e.currency || "RMB") === cf);
  if (q) rows = rows.filter(e =>
    (e.type || "").toLowerCase().includes(q) ||
    (e.note || "").toLowerCase().includes(q) ||
    (e.stakes || "").toLowerCase().includes(q));

  const list = $("#list");
  if (!rows.length) {
    list.innerHTML = `<div class="empty"><div class="empty-emoji">📈</div>${entries.length ? "没有匹配的记录" : "还没有记录，在上面添加第一场吧"}</div>`;
    return;
  }
  list.innerHTML = rows.map(e => {
    const cur = e.currency || "RMB";
    const meta = [
      e.stakes ? `级别 ${escapeHtml(e.stakes)}` : "",
      Number(e.hours) > 0 ? `${fmtNum(e.hours)} 小时` : "",
      e.note ? escapeHtml(e.note) : "",
    ].filter(Boolean).join(" · ");
    return `
    <div class="row" data-id="${e.id}">
      <div class="date">${e.date || "—"}</div>
      <div class="mid">
        <div class="tags"><span class="pill">${escapeHtml(e.type || "其他")}</span><span class="pill">${cur}</span></div>
        ${meta ? `<div class="meta">${meta}</div>` : ""}
      </div>
      <div class="profit">${signedMoney(cur, Number(e.profit) || 0)}</div>
      <div class="acts">
        <button class="icon-btn" data-edit="${e.id}" title="编辑">✏️</button>
        <button class="icon-btn" data-del="${e.id}" title="删除">🗑️</button>
      </div>
    </div>`;
  }).join("");
}

/* ---------------- 表单 ---------------- */
function readForm() {
  return {
    date: $("#fDate").value || todayStr(),
    type: $("#fType").value,
    currency: $("#fCurrency").value,
    profit: Number($("#fProfit").value) || 0,
    stakes: $("#fStakes").value.trim(),
    hours: $("#fHours").value === "" ? null : Number($("#fHours").value),
    note: $("#fNote").value.trim(),
  };
}
function resetForm() {
  editingId = null;
  $("#formTitle").textContent = "记录一场";
  $("#addBtn").textContent = "添加记录";
  $("#cancelBtn").style.display = "none";
  $("#fDate").value = todayStr();
  $("#fProfit").value = ""; $("#fStakes").value = ""; $("#fHours").value = ""; $("#fNote").value = "";
}
function submitForm() {
  if ($("#fProfit").value === "") { toast("请填写盈亏金额", "err"); return; }
  const data = readForm();
  if (editingId) {
    const e = entries.find(x => x.id === editingId);
    if (e) Object.assign(e, data);
    toast("已更新", "ok");
  } else {
    entries.push({ id: uid(), createdAt: Date.now(), ...data });
    toast("已记录", "ok");
  }
  save();
  activeCur = data.currency;
  resetForm();
  renderAll();
}
function startEdit(id) {
  const e = entries.find(x => x.id === id);
  if (!e) return;
  editingId = id;
  $("#formTitle").textContent = "编辑记录";
  $("#addBtn").textContent = "保存修改";
  $("#cancelBtn").style.display = "";
  $("#fDate").value = e.date || todayStr();
  $("#fType").value = e.type || "其他";
  $("#fCurrency").value = e.currency || "RMB";
  $("#fProfit").value = e.profit ?? "";
  $("#fStakes").value = e.stakes || "";
  $("#fHours").value = e.hours ?? "";
  $("#fNote").value = e.note || "";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------------- 备份 ---------------- */
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
function csvCell(v) { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
function exportJson() {
  downloadBlob(new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" }), `我的德扑历程_${todayStr()}.json`);
  toast("已导出", "ok");
}
function exportCsv() {
  const rows = [["日期", "类型", "货币", "盈亏", "级别", "小时", "地点/备注"]];
  sorted().forEach(e => rows.push([e.date, e.type, e.currency, e.profit, e.stakes || "", e.hours ?? "", e.note || ""]));
  const csv = "\ufeff" + rows.map(r => r.map(csvCell).join(",")).join("\r\n");
  downloadBlob(new Blob([csv], { type: "text/csv" }), `我的德扑历程_${todayStr()}.csv`);
  toast("已导出 CSV", "ok");
}
function importJson(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data)) throw new Error("bad");
      const ids = new Set(entries.map(e => e.id));
      let added = 0;
      data.forEach(e => { if (e && e.id && !ids.has(e.id)) { entries.push(e); added++; } });
      save(); renderAll();
      toast(`已导入 ${added} 条`, "ok");
    } catch (e) { toast("导入失败：格式不正确", "err"); }
  };
  reader.readAsText(file);
}

/* ---------------- 弹窗 & toast ---------------- */
function toast(msg, type = "") {
  const el = document.createElement("div");
  el.className = "toast " + type; el.textContent = msg;
  $("#toastWrap").appendChild(el);
  setTimeout(() => { el.style.opacity = "0"; el.style.transition = ".3s"; }, 1800);
  setTimeout(() => el.remove(), 2200);
}
function confirmModal(title, message, onOk, okText = "确定") {
  $("#modalTitle").textContent = title;
  $("#modalBody").innerHTML = `<p>${message}</p>`;
  $("#modalActions").innerHTML = `<button class="btn btn-ghost" data-cancel>取消</button><button class="btn btn-danger" data-ok>${okText}</button>`;
  $("#modalBackdrop").classList.remove("hidden");
  $("[data-ok]").onclick = () => { $("#modalBackdrop").classList.add("hidden"); onOk(); };
}

/* ---------------- 事件 ---------------- */
function bind() {
  $("#curToggle").addEventListener("click", ev => {
    const b = ev.target.closest("[data-cur]");
    if (!b) return;
    activeCur = b.dataset.cur;
    renderCurToggle(); renderStats(); renderChart();
  });
  $("#addBtn").addEventListener("click", submitForm);
  $("#cancelBtn").addEventListener("click", resetForm);
  $("#fProfit").addEventListener("keydown", ev => { if (ev.key === "Enter") submitForm(); });
  $("#filterCur").addEventListener("change", renderList);
  $("#search").addEventListener("input", renderList);
  $("#list").addEventListener("click", ev => {
    const edit = ev.target.closest("[data-edit]");
    const del = ev.target.closest("[data-del]");
    if (edit) { startEdit(edit.dataset.edit); return; }
    if (del) {
      const e = entries.find(x => x.id === del.dataset.del);
      confirmModal("删除记录", `确定删除 ${e?.date || ""} 这条记录吗？`, () => {
        entries = entries.filter(x => x.id !== del.dataset.del);
        if (editingId === del.dataset.del) resetForm();
        save(); renderAll(); toast("已删除", "ok");
      }, "删除");
    }
  });
  $("#exportBtn").addEventListener("click", exportJson);
  $("#csvBtn").addEventListener("click", exportCsv);
  $("#importBtn").addEventListener("click", () => $("#importFile").click());
  $("#importFile").addEventListener("change", ev => { if (ev.target.files[0]) importJson(ev.target.files[0]); ev.target.value = ""; });
  $("#modalBackdrop").addEventListener("click", ev => {
    if (ev.target.id === "modalBackdrop" || ev.target.hasAttribute("data-cancel")) $("#modalBackdrop").classList.add("hidden");
  });
}

/* ---------------- 启动 ---------------- */
function init() {
  load();
  bind();
  $("#fDate").value = todayStr();
  renderAll();
}
document.addEventListener("DOMContentLoaded", init);
