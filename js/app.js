import { SUPABASE_URL, isSupabaseConfigured } from "./config.js";
import { signInWithPassword, getCurrentUser, signOut, selectRows, hasSavedSession } from "./supabase.js";
import { loadSnapshot, api, money, toFils, jordanToday, paidFor } from "./data.js";
import { sections, esc, icon, renderSection, renderProfile } from "./views.js";

const root = document.querySelector("#app");
const state = { user: null, data: null, section: "dashboard", modal: null, error: "", search: "", purchaseSearch: "", showArchived: false, loading: false };
const sectionInfo = id => sections.find(item => item.id === id) || sections[0];

function toast(message, kind = "success") {
  const host = document.querySelector("#toast-root");
  const item = document.createElement("div");
  item.className = `toast toast-${kind}`;
  item.textContent = message;
  host.append(item);
  window.setTimeout(() => item.remove(), 3400);
}
function loading(message = "جارٍ تحميل بيانات النادي…") {
  root.innerHTML = `<main class="loading-state"><div><div class="spinner"></div>${esc(message)}</div></main>`;
}
function loginView() {
  const configured = isSupabaseConfigured();
  root.innerHTML = `<main class="login-shell"><section class="center-card login-card"><div class="login-logo">${icon("dumbbell", 30)}</div><div class="eyebrow">Stars of Power Gym</div><h1>تسجيل دخول الأدمن</h1><p>إدارة النادي متاحة لحساب الأدمن فقط.</p>${!configured ? `<div class="notice notice-warning login-notice">أكمل إعداد Supabase أولًا في <code>client/public/vanilla/js/config.js</code>. راجع دليل الإعداد من جذر المشروع.</div>` : ""}<form id="login-form" class="login-form"><label class="form-field">البريد الإلكتروني (Gmail)<input name="email" type="email" autocomplete="username" placeholder="admin@gmail.com" required ${configured ? "" : "disabled"}></label><label class="form-field">كلمة مرور حساب التطبيق<input name="password" type="password" autocomplete="current-password" minlength="6" required ${configured ? "" : "disabled"}></label><div class="login-note">أدخل كلمة مرور حساب Supabase المرتبط بعنوان Gmail؛ لا تدخل كلمة مرور Gmail نفسها.</div>${state.error ? `<p class="inline-error">${esc(state.error)}</p>` : ""}<button class="button button-primary login-submit" type="submit" ${configured ? "" : "disabled"}>تسجيل الدخول</button></form><p class="login-footnote">لا يوجد تسجيل ذاتي أو حسابات للعملاء. يُنشأ حساب الأدمن من لوحة Supabase.</p></section></main>`;
}
function navHtml() {
  const groups = [...new Set(sections.map(item => item.group))];
  return groups.map(group => `<div><div class="side-label">${esc(group)}</div><nav class="nav-list">${sections.filter(item => item.group === group).map(item => `<button class="nav-button ${state.section === item.id ? "active" : ""}" data-action="section" data-section="${item.id}"><span class="nav-icon">${icon(item.icon)}</span><span class="nav-label">${item.label}</span></button>`).join("")}</nav></div>`).join("");
}
function shellView() {
  const info = sectionInfo(state.section);
  const userLabel = state.user?.email || "الأدمن";
  root.innerHTML = `<div class="app-shell"><div class="mobile-scrim" data-action="mobile-close"></div><aside class="sidebar" id="sidebar"><div class="brand"><div class="brand-mark">${icon("dumbbell", 22)}</div><div><div class="brand-name">Stars of Power</div><div class="brand-sub">نادي ستارز أوف باور</div></div></div>${navHtml()}<div class="sidebar-bottom"><div class="admin-chip"><div class="admin-avatar">${esc(userLabel.slice(0, 1).toUpperCase())}</div><div class="admin-meta"><div class="admin-name">${esc(userLabel)}</div><div class="admin-role">مدير النظام</div></div><button class="logout-button" data-action="logout" title="تسجيل الخروج" aria-label="تسجيل الخروج">${icon("logout", 18)}</button></div></div></aside><main class="main-area"><header class="topbar"><div class="topbar-right"><button class="icon-button mobile-menu" data-action="mobile-open" aria-label="فتح القائمة">${icon("menu", 20)}</button><span class="topbar-title">${info.title}</span><span class="topbar-date">${info.hint}</span></div><div class="topbar-status"><span class="sync-label"><i class="online-dot"></i> متصل</span><button class="button button-small button-quiet" data-action="refresh">${icon("refresh", 15)} تحديث</button></div></header><div class="content-wrap" id="content">${renderSection(state.section, state.data, state)}</div></main>${state.modal ? modalView() : ""}</div>`;
}
function formField(label, name, type = "text", value = "", attrs = "") {
  return `<label class="form-field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
}
function modalFrame(title, content, wide = false) {
  return `<div class="modal-backdrop" data-close-backdrop><section class="modal ${wide ? "modal-wide" : ""}" role="dialog" aria-modal="true"><header class="modal-header"><h2>${title}</h2><button class="icon-button" data-action="close-modal" aria-label="إغلاق">${icon("close", 18)}</button></header><div class="modal-body">${content}</div></section></div>`;
}
function modalView() {
  const modal = state.modal;
  if (!modal) return "";
  if (modal.type === "profile") return renderProfile(state.data, modal.id);
  if (modal.type === "customer") {
    const row = modal.id ? state.data.customers.find(item => item.id === modal.id) : null;
    return modalFrame(row ? "تعديل بيانات العميل" : "إضافة عميل جديد", `<form data-form="customer"><div class="form-grid">${formField("اسم العميل", "name", "text", row?.name || "", 'required minlength="2" maxlength="160" placeholder="الاسم الكامل"')}${formField("رقم الهاتف", "phone", "tel", row?.phone || "", 'maxlength="40" placeholder="07xxxxxxxx"')}${formField("تاريخ التسجيل", "registration_date", "date", row?.registration_date || jordanToday(), "required")}</div><div class="form-actions"><button class="button button-primary" type="submit">${row ? "حفظ التعديلات" : "إضافة العميل"}</button>${cancelButton()}</div></form>`);
  }
  if (modal.type === "renew") {
    const customers = state.data.customers.filter(row => !row.is_archived);
    const plans = state.data.plans.filter(row => row.is_active);
    const customerOptions = customers.map(row => `<option value="${row.id}" ${row.id === modal.customerId ? "selected" : ""}>${esc(row.name)}${row.phone ? ` · ${esc(row.phone)}` : ""}</option>`).join("");
    const planOptions = plans.map(row => `<option value="${row.id}">${esc(row.name)} — ${money(row.price_fils)}</option>`).join("");
    return modalFrame("تجديد اشتراك عميل", `<form data-form="renew"><div class="form-grid"><label class="form-field">العميل<select name="customer_id" required><option value="">اختر العميل</option>${customerOptions}</select></label><label class="form-field">مدة الاشتراك<select name="plan_id" required><option value="">اختر الخطة</option>${planOptions}</select></label>${formField("المبلغ المدفوع الآن (JD)", "paid_jd", "number", "0", 'required min="0" step="0.001"')}</div><div class="notice" style="margin-top:14px">يُسجل التجديد كسجل جديد. يبدأ اليوم إن كان الاشتراك منتهيًا، أو في اليوم التالي لنهاية المدة الحالية.</div><div class="form-actions"><button class="button button-primary" type="submit">تأكيد التجديد</button>${cancelButton()}</div></form>`);
  }
  if (modal.type === "plans") {
    const rows = state.data.plans.map(row => `<tr><td class="cell-main">${esc(row.name)}</td><td>${row.months} ${row.months === 1 ? "شهر" : "أشهر"}</td><td>${money(row.price_fils)}</td><td>${row.is_active ? "متاحة" : "معطلة"}</td><td><button class="button button-small button-quiet" data-action="plan-edit" data-id="${row.id}">تعديل</button></td></tr>`).join("");
    return modalFrame("خطط وأسعار الاشتراك", `<p class="panel-subtitle">الافتراضي: شهر 10 JD وثلاثة أشهر 25 JD. السعر التاريخي للاشتراك لا يتغير عند تحديث الخطة.</p><div class="table-wrap"><table><thead><tr><th>الخطة</th><th>المدة</th><th>السعر</th><th>الحالة</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>${cancelButton()}`, true);
  }
  if (modal.type === "plan") {
    const row = state.data.plans.find(item => item.id === modal.id);
    if (!row) return "";
    return modalFrame("تعديل خطة الاشتراك", `<form data-form="plan"><input type="hidden" name="id" value="${row.id}"><div class="form-grid">${formField("اسم الخطة", "name", "text", row.name, 'required minlength="2" maxlength="100"')}<label class="form-field">المدة<input value="${row.months} ${row.months === 1 ? "شهر" : "أشهر"}" disabled></label>${formField("السعر (JD)", "price_jd", "number", Number(row.price_fils) / 1000, 'required min="0.001" step="0.001"')}<label class="form-field">الحالة<select name="is_active"><option value="true" ${row.is_active ? "selected" : ""}>متاحة</option><option value="false" ${!row.is_active ? "selected" : ""}>معطلة</option></select></label></div><div class="form-actions"><button class="button button-primary" type="submit">حفظ الخطة</button>${cancelButton()}</div></form>`);
  }
  if (modal.type === "product") {
    const row = modal.id ? state.data.products.find(item => item.id === modal.id) : null;
    return modalFrame(row ? "تعديل المنتج" : "إضافة منتج جديد", `<form data-form="product"><div class="form-grid">${formField("اسم المنتج", "name", "text", row?.name || "", 'required minlength="2" maxlength="120" placeholder="مثال: منشفة رياضية"')}${formField("سعر البيع (JD)", "price_jd", "number", row ? Number(row.price_fils) / 1000 : "", 'required min="0.001" step="0.001"')}${!row ? "" : `<label class="form-field">الحالة<select name="is_active"><option value="true" ${row.is_active ? "selected" : ""}>متاح</option><option value="false" ${!row.is_active ? "selected" : ""}>معطل</option></select></label>`}</div><div class="form-actions"><button class="button button-primary" type="submit">${row ? "حفظ التغييرات" : "إضافة المنتج"}</button>${cancelButton()}</div></form>`);
  }
  if (modal.type === "purchase") {
    const customers = state.data.customers.filter(row => !row.is_archived);
    const products = state.data.products.filter(row => row.is_active);
    const customerOptions = customers.map(row => `<option value="${row.id}" ${row.id === modal.customerId ? "selected" : ""}>${esc(row.name)}</option>`).join("");
    const productOptions = products.map(row => `<option value="${row.id}">${esc(row.name)} — ${money(row.price_fils)}</option>`).join("");
    return modalFrame("تسجيل عملية بيع", `<form data-form="purchase"><div class="form-grid"><label class="form-field">العميل<select name="customer_id" required><option value="">اختر العميل</option>${customerOptions}</select></label><label class="form-field">المنتج<select name="product_id" required><option value="">اختر المنتج</option>${productOptions}</select></label>${formField("الكمية", "quantity", "number", "1", 'required min="1" max="1000" step="1"')}${formField("المبلغ المدفوع الآن (JD)", "paid_jd", "number", "0", 'required min="0" step="0.001"')}</div><div class="finance-highlight" style="margin-top:15px"><div><span>إجمالي العملية</span><div><strong id="purchase-total">—</strong></div></div><div><span>المتبقي بعد الدفعة</span><div><strong id="purchase-balance">—</strong></div></div></div><div class="form-actions"><button class="button button-primary" type="submit">حفظ عملية البيع</button>${cancelButton()}</div></form>`);
  }
  if (modal.type === "payment") {
    const { kind, id } = modal;
    const row = kind === "subscription" ? state.data.subscriptions.find(item => item.id === id) : state.data.purchases.find(item => item.id === id);
    const customer = row && state.data.customers.find(item => item.id === row.customer_id);
    const total = row ? Number(kind === "subscription" ? row.price_fils : row.total_price_fils) : 0;
    const remaining = Math.max(0, total - paidFor(state.data, kind, id));
    const title = kind === "subscription" ? "اشتراك" : row?.product_name || "شراء منتج";
    return modalFrame("تسجيل دفعة", `<form data-form="payment"><input type="hidden" name="kind" value="${kind}"><input type="hidden" name="id" value="${id}"><div class="notice"><strong>${esc(customer?.name || "عميل")} · ${esc(title)}</strong><br>المتبقي على هذا الالتزام: <strong>${money(remaining)}</strong>. لا يمكن تجاوز الرصيد.</div><div style="margin-top:14px">${formField("قيمة الدفعة (JD)", "amount_jd", "number", "", `required min="0.001" step="0.001" max="${remaining / 1000}"`)}</div><div class="form-actions"><button class="button button-primary" type="submit">تأكيد الدفعة</button>${cancelButton()}</div></form>`);
  }
  return "";
}
function cancelButton() { return `<button type="button" class="button button-quiet" data-action="close-modal">إلغاء</button>`; }
function render() {
  if (!state.user) return loginView();
  if (!state.data) return loading();
  shellView();
}
async function adminCheck(user) {
  const rows = await selectRows("gym_admins", { select: "user_id", user_id: `eq.${user.id}`, limit: "1" });
  return rows.length > 0;
}
async function loadAfterAuth(user) {
  if (!await adminCheck(user)) {
    await signOut();
    state.user = null; state.data = null;
    throw new Error("تم رفض الدخول: هذا البريد غير موجود في قائمة أدمن النادي.");
  }
  state.user = user;
  state.data = await loadSnapshot();
  state.error = "";
  render();
}
async function boot() {
  if (!isSupabaseConfigured()) { loginView(); return; }
  if (!hasSavedSession()) { loginView(); return; }
  loading();
  try { const user = await getCurrentUser(); await loadAfterAuth(user); }
  catch (error) { state.user = null; state.data = null; state.error = error.message; render(); }
}
async function refresh() {
  state.data = await loadSnapshot();
  render();
}
function openModal(type, attrs = {}) { state.modal = { type, ...attrs }; render(); }
function closeModal() { state.modal = null; render(); }
function formValues(form) { return Object.fromEntries(new FormData(form).entries()); }
function validateJd(value, allowZero = false) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || (!allowZero && number === 0)) throw new Error("أدخل مبلغًا صحيحًا.");
  return toFils(number);
}

root.addEventListener("submit", async event => {
  if (event.target.id === "login-form") {
    event.preventDefault();
    const fd = new FormData(event.target);
    try {
      state.error = ""; const user = await signInWithPassword(String(fd.get("email")), String(fd.get("password")));
      await loadAfterAuth(user); toast("تم تسجيل الدخول.");
    } catch (error) { state.error = error.message; loginView(); }
    return;
  }
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault(); const values = formValues(form); const type = form.dataset.form;
  const submit = form.querySelector('button[type="submit"]'); if (submit) { submit.disabled = true; submit.textContent = "جارٍ الحفظ…"; }
  try {
    if (type === "customer") {
      const id = state.modal.id;
      const payload = { name: String(values.name).trim(), phone: String(values.phone).trim() || null, registration_date: String(values.registration_date) };
      await api.saveCustomer(payload, id);
      toast(id ? "تم تحديث بيانات العميل." : "تمت إضافة العميل.");
    } else if (type === "product") {
      const id = state.modal.id; const payload = { name: String(values.name).trim(), price_fils: validateJd(values.price_jd), is_active: values.is_active === undefined ? true : values.is_active === "true" };
      await api.saveProduct(payload, id); toast(id ? "تم تحديث المنتج." : "تمت إضافة المنتج.");
    } else if (type === "plan") {
      await api.savePlan(values.id, { name: String(values.name).trim(), price_fils: validateJd(values.price_jd), is_active: values.is_active === "true" });
      toast("تم تحديث خطة الاشتراك.");
    } else if (type === "renew") {
      if (validateJd(values.paid_jd, true) > Number(state.data.plans.find(item => item.id === values.plan_id)?.price_fils || 0)) throw new Error("الدفعة أكبر من قيمة الخطة.");
      await api.renewSubscription(values.customer_id, values.plan_id, values.paid_jd); toast("تم تسجيل تجديد الاشتراك.");
    } else if (type === "purchase") {
      const quantity = Number(values.quantity); if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw new Error("الكمية يجب أن تكون عددًا صحيحًا من 1 إلى 1000.");
      const product = state.data.products.find(item => item.id === values.product_id); const total = Number(product?.price_fils || 0) * quantity;
      if (validateJd(values.paid_jd, true) > total) throw new Error("الدفعة أكبر من إجمالي الشراء.");
      await api.createPurchase(values.customer_id, values.product_id, quantity, values.paid_jd); toast("تم تسجيل عملية الشراء.");
    } else if (type === "payment") {
      await api.recordPayment(values.kind, values.id, values.amount_jd); toast("تم تسجيل الدفعة.");
    }
    state.modal = null; await refresh();
  } catch (error) { toast(error.message || "تعذر حفظ البيانات.", "error"); if (submit) { submit.disabled = false; submit.textContent = "إعادة المحاولة"; } }
});

root.addEventListener("click", async event => {
  const actionElement = event.target.closest("[data-action]");
  if (!actionElement) {
    if (event.target.matches("[data-close-backdrop]")) closeModal();
    return;
  }
  const action = actionElement.dataset.action;
  try {
    if (action === "section") { state.section = actionElement.dataset.section; state.modal = null; render(); }
    else if (action === "close-modal" || action === "mobile-close") { closeModal(); document.querySelector("#sidebar")?.classList.remove("mobile-open"); document.querySelector(".mobile-scrim")?.classList.remove("visible"); }
    else if (action === "mobile-open") { document.querySelector("#sidebar")?.classList.add("mobile-open"); document.querySelector(".mobile-scrim")?.classList.add("visible"); }
    else if (action === "refresh") { loading(); await refresh(); toast("تم تحديث البيانات."); }
    else if (action === "logout") { await signOut(); state.user = null; state.data = null; state.modal = null; loginView(); }
    else if (action === "customer-new") openModal("customer");
    else if (action === "customer-edit") openModal("customer", { id: actionElement.dataset.id });
    else if (action === "profile") openModal("profile", { id: actionElement.dataset.id });
    else if (action === "customer-remove") {
      const id = actionElement.dataset.id;
      if (window.confirm("إزالة هذا العميل؟ إذا كانت لديه سجلات مالية سيُؤرشف بدل حذفها.")) {
        const archived = await api.removeCustomer(id); state.modal = null; await refresh(); toast(archived ? "أُرشف العميل للحفاظ على سجلاته المالية." : "تم حذف العميل.");
      }
    }
    else if (action === "renew") openModal("renew", { customerId: actionElement.dataset.customer || "" });
    else if (action === "plans") openModal("plans");
    else if (action === "plan-edit") openModal("plan", { id: actionElement.dataset.id });
    else if (action === "product-new") openModal("product");
    else if (action === "product-edit") openModal("product", { id: actionElement.dataset.id });
    else if (action === "product-toggle") { await api.toggleProduct(actionElement.dataset.id, actionElement.dataset.active === "true"); await refresh(); toast("تم تحديث حالة المنتج."); }
    else if (action === "purchase-new") openModal("purchase", { customerId: actionElement.dataset.customer || "" });
    else if (action === "payment") openModal("payment", { kind: actionElement.dataset.kind, id: actionElement.dataset.id });
  } catch (error) { toast(error.message || "تعذر تنفيذ العملية.", "error"); }
});

root.addEventListener("input", event => {
  if (event.target.dataset.filter === "customers") state.search = event.target.value;
  else if (event.target.dataset.filter === "purchases") state.purchaseSearch = event.target.value;
  else if (event.target.name === "quantity" || event.target.name === "paid_jd" || event.target.name === "product_id") { updatePurchasePreview(event.target.form); return; }
  else return;
  const cursor = event.target.selectionStart;
  render();
  const next = root.querySelector(`[data-filter="${event.target.dataset.filter}"]`);
  next?.focus(); if (cursor !== null && next?.setSelectionRange) next.setSelectionRange(cursor, cursor);
});
root.addEventListener("change", event => {
  if (event.target.dataset.filter === "archived") { state.showArchived = event.target.checked; render(); }
  if (event.target.name === "quantity" || event.target.name === "paid_jd" || event.target.name === "product_id") updatePurchasePreview(event.target.form);
});
function updatePurchasePreview(form) {
  if (!form || form.dataset.form !== "purchase") return;
  const fd = new FormData(form); const product = state.data.products.find(row => row.id === fd.get("product_id"));
  const quantity = Math.max(1, Number(fd.get("quantity")) || 1); const total = Number(product?.price_fils || 0) * quantity;
  const paid = Math.max(0, Math.round((Number(fd.get("paid_jd")) || 0) * 1000));
  const totalEl = form.querySelector("#purchase-total"); const balanceEl = form.querySelector("#purchase-balance");
  if (totalEl) totalEl.textContent = money(total); if (balanceEl) balanceEl.textContent = money(Math.max(0, total - paid));
}

boot();
