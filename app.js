const STORAGE_KEY = "al_quds_academy_v3";

const MONTHS_AR = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
];

const OFFICIAL_FORM_LETTER = `السلام عليكم ورحمة الله وبركاته 🌷

برجاء من الجميع إرسال البيانات التالية لاستكمال إنشاء وتحديث الحسابات على سيستم الأكاديمية، حتى لو سبق لكم إرسالها من قبل.

1. الاسم الثلاثي:
2. تاريخ الميلاد:
3. المؤهل الدراسي:
4. المؤهلات الخاصة بالقرآن الكريم والخبرات: 
5. البريد الإلكتروني (Email): للدخول إلى السيستم: 
6. كلمة مرور (Password): من اختياركم، لا تقل عن 8 أحرف أو أرقام 
توضيح: كلمة المرور المطلوبة خاصة بسيستم الأكاديمية، وليست كلمة مرور البريد الإلكتروني.
7. رقم الهاتف: شامل مفتاح الدولة باللغة الإنجليزية (مثال: +20)
8. وسيلة استلام المستحقات: كاش أم إنستا باي (InstaPay)، مع إرسال الرقم باللغة الإنجليزية:(كاش) 
9. رابط التدريس الثابت:`;

const emptyState = () => ({
  activeFolder: "management",
  year: 2026,
  month: 12,
  directors: [],
  supervisors: [],
  teachers: [],
  femaleTeachers: [],
  adSpends: [],
  revenues: [],
  expenses: [],
  selectedRecord: { folder: "directors", id: null }
});

let db = loadDb();
let historyStack = [];
let subpageOpen = false;
let zoomScale = 1;

function toast(msg) {
  const box = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...emptyState(), ...JSON.parse(raw) } : emptyState();
  } catch {
    return emptyState();
  }
}

function saveDb() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function periodKey() {
  return `${db.year}-${String(db.month).padStart(2, "0")}`;
}

function periodLabel() {
  return `${MONTHS_AR[db.month - 1]} ${db.year}`;
}

function snapshotNav() {
  return JSON.stringify({
    activeFolder: db.activeFolder,
    year: db.year,
    month: db.month,
    selectedRecord: db.selectedRecord,
    subpageOpen
  });
}

function pushHistory() {
  const snap = snapshotNav();
  if (historyStack[historyStack.length - 1] !== snap) {
    historyStack.push(snap);
  }
  updateBackButton();
}

function goBack() {
  if (subpageOpen) {
    closeSubpage(false);
    return;
  }
  if (historyStack.length > 1) {
    historyStack.pop();
    const prev = JSON.parse(historyStack[historyStack.length - 1]);
    db.activeFolder = prev.activeFolder;
    db.year = prev.year;
    db.month = prev.month;
    db.selectedRecord = prev.selectedRecord;
    render(false);
  }
  updateBackButton();
}

function updateBackButton() {
  const disabled = !subpageOpen && historyStack.length <= 1;
  document.getElementById("backBtn").disabled = disabled;
  document.getElementById("subpageBackBtn").disabled = historyStack.length <= 1;
}

function initPeriodSelectors() {
  const monthSel = document.getElementById("monthSelect");
  const yearSel = document.getElementById("yearSelect");

  monthSel.innerHTML = MONTHS_AR.map(
    (name, idx) => `<option value="${idx + 1}" ${db.month === idx + 1 ? "selected" : ""}>${name}</option>`
  ).join("");

  const years = [];
  for (let y = 2020; y <= 2099; y++) years.push(y);
  if (!years.includes(db.year)) years.push(db.year);
  years.sort((a, b) => b - a);

  yearSel.innerHTML = years
    .map((y) => `<option value="${y}" ${db.year === y ? "selected" : ""}>${y}</option>`)
    .join("");
}

function uid(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function getList(folder) {
  if (folder === "directors") return db.directors;
  if (folder === "femaleTeachers") return db.femaleTeachers;
  if (folder === "teachers") return db.teachers;
  return db.supervisors;
}

function calcInstructorTotal(person, pKey) {
  const sessions = (person.sessions || []).filter((s) => s.periodId === pKey);
  const count = sessions.reduce((sum, s) => sum + Number(s.count || 0), 0);
  const fromSessions = sessions.reduce(
    (sum, s) => sum + Number(s.count || 0) * Number(s.rate || person.sessionRate || 0),
    0
  );
  const extra = (person.adjustments || [])
    .filter((a) => a.periodId === pKey)
    .reduce((sum, a) => sum + Number(a.amount || 0), 0);
  return { count, salary: fromSessions + extra };
}

function calcTotals(pKey) {
  const ads = db.adSpends.filter((x) => x.periodId === pKey).reduce((a, b) => a + Number(b.amount || 0), 0);
  const revenue = db.revenues.filter((x) => x.periodId === pKey).reduce((a, b) => a + Number(b.amount || 0), 0);
  const expenses = db.expenses.filter((x) => x.periodId === pKey).reduce((a, b) => a + Number(b.amount || 0), 0);
  const supervisorsSalary = db.supervisors.reduce((a, s) => {
    const raises = (s.raises || []).filter((r) => r.periodId === pKey).reduce((x, y) => x + Number(y.amount || 0), 0);
    return a + Number(s.baseSalary || 0) + raises;
  }, 0);
  const teachersSalary = [...db.teachers, ...db.femaleTeachers].reduce(
    (sum, t) => sum + calcInstructorTotal(t, pKey).salary,
    0
  );
  const netProfit = revenue - ads - expenses - supervisorsSalary - teachersSalary;
  return { ads, revenue, expenses, supervisorsSalary, teachersSalary, netProfit };
}

function render(recordHist = true) {
  saveDb();
  initPeriodSelectors();

  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.folder === db.activeFolder);
  });

  const stage = document.getElementById("folderContainer");
  if (db.activeFolder === "management") renderManagement(stage);
  if (db.activeFolder === "supervisors") renderSupervisors(stage);
  if (db.activeFolder === "teachers") renderInstructors(stage, "teachers", "فولدر المعلمين");
  if (db.activeFolder === "female_teachers") renderInstructors(stage, "femaleTeachers", "فولدر المعلمات");

  if (recordHist) pushHistory();
  updateBackButton();
}

function renderManagement(stage) {
  const pKey = periodKey();
  const m = calcTotals(pKey);

  stage.innerHTML = `
    <div class="grid-kpis">
      <div class="kpi"><small>الفترة</small><strong>${periodLabel()}</strong></div>
      <div class="kpi"><small>المديرون</small><strong>${db.directors.length}</strong></div>
      <div class="kpi"><small>إعلانات الشهر</small><strong>${m.ads.toLocaleString()}</strong></div>
      <div class="kpi"><small>العائد الشهري</small><strong>${m.revenue.toLocaleString()}</strong></div>
      <div class="kpi"><small>مصاريف الأكاديمية</small><strong>${m.expenses.toLocaleString()}</strong></div>
      <div class="kpi"><small>صافي المكسب</small><strong>${m.netProfit.toLocaleString()}</strong></div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2 style="margin:0;">فولدر الإدارة والمديرين</h2>
        <button class="primary" type="button" onclick="openSubpageForm('directors')">+ إضافة مدير (صفحة داخل صفحة)</button>
      </div>
      <table>
        <thead><tr><th>الاسم الثلاثي</th><th>البريد</th><th>الهاتف</th><th>صورة الهوية</th><th>ملف CV</th></tr></thead>
        <tbody>
          ${db.directors.length ? db.directors.map((d) => `
            <tr>
              <td>${esc(d.fullName)}</td>
              <td>${esc(d.email)}</td>
              <td>${esc(d.phone)}</td>
              <td>${d.idImage ? `<button type="button" onclick="openLightbox('${d.id}','directors')">عرض الهوية</button>` : "غير مرفقة"}</td>
              <td><button type="button" onclick="selectRecord('directors','${d.id}')">فتح CV</button></td>
            </tr>
          `).join("") : `<tr><td colspan="5">لم يتم إضافة مديرين بعد.</td></tr>`}
        </tbody>
      </table>
      ${renderCvPanel("directors")}
    </div>

    <div class="card">
      <h3 style="margin-top:0;">الإعلانات الشهرية — العائد — مصاريف الأكاديمية</h3>
      <div class="form-grid">
        <form onsubmit="addFinance(event,'adSpends')" class="nested-box">
          <strong>إعلان شهري</strong>
          <label>البيان <input name="label" required></label>
          <label>المبلغ <input name="amount" type="number" step="0.01" required></label>
          <button class="primary" type="submit">حفظ</button>
        </form>
        <form onsubmit="addFinance(event,'revenues')" class="nested-box">
          <strong>عائد شهري</strong>
          <label>البيان <input name="label" required></label>
          <label>المبلغ <input name="amount" type="number" step="0.01" required></label>
          <button class="primary" type="submit">حفظ</button>
        </form>
        <form onsubmit="addFinance(event,'expenses')" class="nested-box">
          <strong>مصروف أكاديمية</strong>
          <label>البند <input name="label" required></label>
          <label>المبلغ <input name="amount" type="number" step="0.01" required></label>
          <button class="primary" type="submit">حفظ</button>
        </form>
      </div>
    </div>
  `;
}

function renderSupervisors(stage) {
  const pKey = periodKey();
  stage.innerHTML = `
    <div class="card">
      <div class="card-head">
        <h2 style="margin:0;">فولدر المشرفين والمشرفات</h2>
        <button class="primary" type="button" onclick="openSupervisorSubpage()">+ إضافة مشرف (صفحة داخل صفحة)</button>
      </div>
      <table>
        <thead><tr><th>الاسم</th><th>الراتب الأساسي</th><th>زيادات الشهر</th><th>المسؤوليات</th><th>إجراء</th></tr></thead>
        <tbody>
          ${db.supervisors.length ? db.supervisors.map((s) => {
            const raises = (s.raises || []).filter((r) => r.periodId === pKey).reduce((a, b) => a + Number(b.amount || 0), 0);
            return `
              <tr>
                <td>${esc(s.name)}</td>
                <td>${Number(s.baseSalary || 0).toLocaleString()}</td>
                <td>${raises.toLocaleString()}</td>
                <td>${esc(s.responsibilities)}</td>
                <td><button type="button" onclick="selectRecord('supervisors','${s.id}')">الزيادات</button></td>
              </tr>
            `;
          }).join("") : `<tr><td colspan="5">لم يتم إضافة مشرفين بعد.</td></tr>`}
        </tbody>
      </table>
      ${renderSupervisorNestedBox()}
    </div>
  `;
}

function renderSupervisorNestedBox() {
  const s = db.supervisors.find((x) => x.id === db.selectedRecord.id && db.selectedRecord.folder === "supervisors");
  if (!s) return "";
  return `
    <div class="nested-box">
      <h3 style="margin-top:0;">زيادات المشرف: ${esc(s.name)}</h3>
      <form onsubmit="addSupervisorRaise(event,'${s.id}')" class="form-grid">
        <label>قيمة الزيادة <input name="amount" type="number" step="0.01" required></label>
        <label>السبب <input name="reason" required></label>
        <button class="primary" type="submit">إضافة زيادة</button>
      </form>
      <ul>
        ${(s.raises || []).map((r) => `<li>${esc(r.periodId)}: ${Number(r.amount).toLocaleString()} — ${esc(r.reason)}</li>`).join("")}
      </ul>
    </div>
  `;
}

function renderInstructors(stage, folderKey, title) {
  const pKey = periodKey();
  const list = getList(folderKey);
  const label = folderKey === "femaleTeachers" ? "معلمة" : "معلم";
  stage.innerHTML = `
    <div class="card">
      <div class="card-head">
        <h2 style="margin:0;">${title}</h2>
        <button class="primary" type="button" onclick="openSubpageForm('${folderKey}')">+ إضافة ${label} (صفحة داخل صفحة)</button>
      </div>
      <table>
        <thead>
          <tr><th>الاسم الثلاثي</th><th>سعر الحصة</th><th>إجمالي الحصص</th><th>راتب الشهر</th><th>الهوية</th><th>ملف CV</th></tr>
        </thead>
        <tbody>
          ${list.length ? list.map((t) => {
            const c = calcInstructorTotal(t, pKey);
            return `
              <tr>
                <td>${esc(t.fullName)}</td>
                <td>${Number(t.sessionRate || 0).toLocaleString()}</td>
                <td>${c.count}</td>
                <td><strong>${c.salary.toLocaleString()}</strong></td>
                <td>${t.idImage ? `<button type="button" onclick="openLightbox('${t.id}','${folderKey}')">عرض</button>` : "غير مرفقة"}</td>
                <td><button type="button" onclick="selectRecord('${folderKey}','${t.id}')">فتح CV</button></td>
              </tr>
            `;
          }).join("") : `<tr><td colspan="6">لا توجد ملفات مسجلة بعد.</td></tr>`}
        </tbody>
      </table>
      ${renderCvPanel(folderKey)}
    </div>
  `;
}

function renderCvPanel(folderKey) {
  const list = getList(folderKey);
  const rec = list.find((x) => x.id === db.selectedRecord.id && db.selectedRecord.folder === folderKey);
  if (!rec) return "";

  const isInstructor = folderKey !== "directors";
  const calc = isInstructor ? calcInstructorTotal(rec, periodKey()) : null;

  return `
    <div class="nested-box">
      <div class="card-head">
        <h3 style="margin:0;">ملف CV: ${esc(rec.fullName)}</h3>
        <div class="row">
          <label class="file-btn">
            إضافة صورة هوية
            <input type="file" accept="image/*" hidden onchange="uploadIdImage(event,'${folderKey}','${rec.id}')">
          </label>
          <button class="danger" type="button" onclick="deleteRecord('${folderKey}','${rec.id}')">حذف الملف</button>
        </div>
      </div>

      <div class="form-grid">
        <div><strong>تاريخ الميلاد:</strong> ${esc(rec.birthDate)}</div>
        <div><strong>المؤهل:</strong> ${esc(rec.qualification)}</div>
        <div><strong>القرآن والخبرات:</strong> ${esc(rec.quranExp)}</div>
        <div><strong>البريد:</strong> ${esc(rec.email)}</div>
        <div><strong>الهاتف:</strong> ${esc(rec.phone)}</div>
        <div><strong>وسيلة الاستلام:</strong> ${esc(rec.payoutMethod)}</div>
        <div><strong>رابط التدريس الثابت:</strong> ${esc(rec.teachingLink || "—")}</div>
        <div>
          ${rec.idImage
            ? `<img class="id-thumb" src="${rec.idImage}" alt="صورة الهوية" onclick="openLightbox('${rec.id}','${folderKey}')">`
            : "لا توجد صورة هوية مرفوعة"}
        </div>
      </div>

      ${isInstructor ? `
        <p style="margin-top:10px;">
          سعر الحصة: <strong>${Number(rec.sessionRate || 0).toLocaleString()}</strong> |
          إجمالي الحصص: <strong>${calc.count}</strong> |
          راتب الشهر: <strong>${calc.salary.toLocaleString()}</strong>
        </p>
        <form onsubmit="addSessions(event,'${folderKey}','${rec.id}')" class="form-grid">
          <label>عدد الحصص <input name="count" type="number" min="1" required></label>
          <label>سعر الحصة <input name="rate" type="number" step="0.01" value="${rec.sessionRate || 0}"></label>
          <label>مكافأة/خصم (-/+) <input name="adj" type="number" step="0.01" value="0"></label>
          <button class="primary" type="submit">تسجيل حصص الشهر</button>
        </form>
      ` : ""}
    </div>
  `;
}

function openSubpageForm(folderKey) {
  subpageOpen = true;
  pushHistory();
  const isDirector = folderKey === "directors";
  const isFemale = folderKey === "femaleTeachers";

  document.getElementById("subpageTitle").textContent = isDirector
    ? "صفحة داخل صفحة — إضافة مدير جديد"
    : isFemale
    ? "صفحة داخل صفحة — إضافة معلمة جديدة"
    : "صفحة داخل صفحة — إضافة معلم جديد";

  document.getElementById("subpageBody").innerHTML = `
    <div class="letter-box">${esc(OFFICIAL_FORM_LETTER)}</div>
    <form onsubmit="saveSubpageProfile(event,'${folderKey}')" class="form-grid">
      <label>1. الاسم الثلاثي <input name="fullName" required></label>
      <label>2. تاريخ الميلاد <input name="birthDate" required></label>
      <label>3. المؤهل الدراسي <input name="qualification" required></label>
      <label>4. المؤهلات الخاصة بالقرآن الكريم والخبرات <input name="quranExp" required></label>
      <label>5. البريد الإلكتروني (Email) <input name="email" type="email" required></label>
      <label>6. كلمة مرور (Password) <input name="password" type="password" minlength="8" required></label>
      <label>7. رقم الهاتف <input name="phone" required></label>
      <label>8. وسيلة استلام المستحقات <input name="payoutMethod" required></label>
      <label>9. رابط التدريس الثابت <input name="teachingLink" type="url"></label>
      ${!isDirector ? `<label>سعر الحصة <input name="sessionRate" type="number" step="0.01" required></label>` : ""}
      <label>صورة الهوية (اختياري) <input name="idFile" type="file" accept="image/*"></label>
      <div style="grid-column:1/-1;">
        <button class="primary" type="submit">حفظ الملف داخل الفولدر</button>
      </div>
    </form>
  `;
  document.getElementById("subpageView").classList.remove("hidden");
}

function openSupervisorSubpage() {
  subpageOpen = true;
  pushHistory();
  document.getElementById("subpageTitle").textContent = "صفحة داخل صفحة — إضافة مشرف / مشرفة";
  document.getElementById("subpageBody").innerHTML = `
    <form onsubmit="saveSupervisor(event)" class="form-grid">
      <label>الاسم الثلاثي <input name="name" required></label>
      <label>الراتب الشهري الأساسي <input name="baseSalary" type="number" step="0.01" required></label>
      <label>المسؤوليات <input name="responsibilities" required></label>
      <div style="grid-column:1/-1;"><button class="primary" type="submit">حفظ</button></div>
    </form>
  `;
  document.getElementById("subpageView").classList.remove("hidden");
}

function closeSubpage(recordHist = true) {
  subpageOpen = false;
  document.getElementById("subpageView").classList.add("hidden");
  if (recordHist) pushHistory();
  updateBackButton();
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function saveSubpageProfile(e, folderKey) {
  e.preventDefault();
  const f = new FormData(e.target);
  const file = f.get("idFile");
  const idImage = file && file.size > 0 ? await readFileAsDataUrl(file) : "";

  const rec = {
    id: uid(folderKey),
    fullName: f.get("fullName").trim(),
    birthDate: f.get("birthDate").trim(),
    qualification: f.get("qualification").trim(),
    quranExp: f.get("quranExp").trim(),
    email: f.get("email").trim(),
    phone: f.get("phone").trim(),
    payoutMethod: f.get("payoutMethod").trim(),
    teachingLink: f.get("teachingLink").trim(),
    sessionRate: Number(f.get("sessionRate") || 0),
    idImage,
    sessions: [],
    adjustments: []
  };

  getList(folderKey).push(rec);
  db.selectedRecord = { folder: folderKey, id: rec.id };
  closeSubpage(false);
  render();
  toast("تم حفظ الملف داخل الفولدر.");
}

function saveSupervisor(e) {
  e.preventDefault();
  const f = new FormData(e.target);
  db.supervisors.push({
    id: uid("sup"),
    name: f.get("name").trim(),
    baseSalary: Number(f.get("baseSalary") || 0),
    responsibilities: f.get("responsibilities").trim(),
    raises: []
  });
  closeSubpage(false);
  render();
  toast("تمت إضافة المشرف.");
}

function addSupervisorRaise(e, id) {
  e.preventDefault();
  const f = new FormData(e.target);
  const s = db.supervisors.find((x) => x.id === id);
  if (!s) return;
  s.raises = s.raises || [];
  s.raises.push({
    periodId: periodKey(),
    amount: Number(f.get("amount") || 0),
    reason: f.get("reason").trim()
  });
  render();
  toast("تمت إضافة الزيادة.");
}

async function uploadIdImage(e, folderKey, id) {
  const file = e.target.files?.[0];
  if (!file) return;
  const rec = getList(folderKey).find((x) => x.id === id);
  if (!rec) return;
  rec.idImage = await readFileAsDataUrl(file);
  render();
  toast("تم إرفاق صورة الهوية في ملف CV.");
}

function openLightbox(id, folderKey) {
  const rec = getList(folderKey).find((x) => x.id === id);
  if (!rec || !rec.idImage) return;
  zoomScale = 1;
  document.getElementById("lightboxTitle").textContent = `هوية: ${rec.fullName}`;
  const img = document.getElementById("lightboxImg");
  img.src = rec.idImage;
  img.style.transform = "scale(1)";
  document.getElementById("zoomLabel").textContent = "100%";
  document.getElementById("lightboxModal").classList.remove("hidden");
}

function setZoom(deltaOrReset) {
  zoomScale = deltaOrReset === null ? 1 : Math.min(4, Math.max(0.5, Number((zoomScale + deltaOrReset).toFixed(2))));
  document.getElementById("lightboxImg").style.transform = `scale(${zoomScale})`;
  document.getElementById("zoomLabel").textContent = `${Math.round(zoomScale * 100)}%`;
}

function addSessions(e, folderKey, id) {
  e.preventDefault();
  const f = new FormData(e.target);
  const rec = getList(folderKey).find((x) => x.id === id);
  if (!rec) return;
  rec.sessions.push({
    periodId: periodKey(),
    count: Number(f.get("count") || 0),
    rate: Number(f.get("rate") || rec.sessionRate || 0)
  });
  const adj = Number(f.get("adj") || 0);
  if (adj !== 0) rec.adjustments.push({ periodId: periodKey(), amount: adj });
  render();
  toast("تم تسجيل الحصص وحساب الراتب.");
}

function addFinance(e, bucket) {
  e.preventDefault();
  const f = new FormData(e.target);
  db[bucket].push({
    id: uid(bucket),
    periodId: periodKey(),
    label: f.get("label").trim(),
    amount: Number(f.get("amount") || 0)
  });
  render();
  toast("تم حفظ البند المالي.");
}

function deleteRecord(folderKey, id) {
  if (folderKey === "directors") db.directors = db.directors.filter((x) => x.id !== id);
  if (folderKey === "teachers") db.teachers = db.teachers.filter((x) => x.id !== id);
  if (folderKey === "femaleTeachers") db.femaleTeachers = db.femaleTeachers.filter((x) => x.id !== id);
  render();
  toast("تم حذف الملف.");
}

function selectRecord(folder, id) {
  db.selectedRecord = { folder, id };
  render();
}

function runSearch(q) {
  const box = document.getElementById("searchResultsBar");
  const term = q.trim().toLowerCase();
  if (!term) { box.classList.add("hidden"); return; }

  const hits = [];
  const collect = (arr, folder, nav, key) =>
    arr.forEach((item) => {
      if (JSON.stringify(item).toLowerCase().includes(term)) {
        hits.push({ text: item[key], nav, folder, id: item.id });
      }
    });

  collect(db.directors, "directors", "management", "fullName");
  collect(db.supervisors, "supervisors", "supervisors", "name");
  collect(db.teachers, "teachers", "teachers", "fullName");
  collect(db.femaleTeachers, "femaleTeachers", "female_teachers", "fullName");

  box.classList.remove("hidden");
  box.innerHTML = hits.length
    ? hits.map((h) => `<button class="search-hit" type="button" onclick="jumpHit('${h.nav}','${h.folder}','${h.id}')">${esc(h.text)}</button>`).join("")
    : `<span>لا توجد نتائج مطابقة.</span>`;
}

function jumpHit(nav, folder, id) {
  db.activeFolder = nav;
  db.selectedRecord = { folder, id };
  render();
}

function exportArabicPdf() {
  const pKey = periodKey();
  const m = calcTotals(pKey);
  const rowsHtml = (arr, cols) =>
    arr.length
      ? arr.map((r) => `<tr>${cols.map((c) => `<td>${esc(c(r))}</td>`).join("")}</tr>`).join("")
      : `<tr><td colspan="4">لا توجد بيانات</td></tr>`;

  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>تقرير أكاديمية القدس</title>
  <style>body{font-family:"Cairo","Tahoma",sans-serif;padding:24px;color:#102a27}table{width:100%;border-collapse:collapse;margin:10px 0 20px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:right;font-size:13px}th{background:#eef5f3}h1,h2{color:#0f5c4d}</style></head><body>
  <h1>أكاديمية القدس — تقرير ${esc(periodLabel())}</h1>
  <p>الإعلانات: <strong>${m.ads.toLocaleString()}</strong> | العائد: <strong>${m.revenue.toLocaleString()}</strong> | المصاريف: <strong>${m.expenses.toLocaleString()}</strong> | صافي المكسب: <strong>${m.netProfit.toLocaleString()}</strong></p>
  <h2>المديرون</h2><table><thead><tr><th>الاسم</th><th>البريد</th><th>الهاتف</th><th>وسيلة الاستلام</th></tr></thead><tbody>${rowsHtml(db.directors,[r=>r.fullName,r=>r.email,r=>r.phone,r=>r.payoutMethod])}</tbody></table>
  <h2>المعلمون</h2><table><thead><tr><th>الاسم</th><th>سعر الحصة</th><th>الحصص</th><th>الراتب</th></tr></thead><tbody>${rowsHtml(db.teachers,[r=>r.fullName,r=>r.sessionRate,r=>calcInstructorTotal(r,pKey).count,r=>calcInstructorTotal(r,pKey).salary])}</tbody></table>
  <h2>المعلمات</h2><table><thead><tr><th>الاسم</th><th>سعر الحصة</th><th>الحصص</th><th>الراتب</th></tr></thead><tbody>${rowsHtml(db.femaleTeachers,[r=>r.fullName,r=>r.sessionRate,r=>calcInstructorTotal(r,pKey).count,r=>calcInstructorTotal(r,pKey).salary])}</tbody></table>
  <script>window.onload=()=>{window.print();}</script></body></html>`;

  const win = window.open("", "_blank");
  if (win) {
    win.document.write(html);
    win.document.close();
  }
}

function esc(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

document.querySelectorAll(".nav-btn").forEach((btn) =>
  btn.addEventListener("click", () => {
    db.activeFolder = btn.dataset.folder;
    render();
  })
);
document.getElementById("applyPeriodBtn").addEventListener("click", () => {
  const customY = Number(document.getElementById("customYearInput").value);
  const selY = Number(document.getElementById("yearSelect").value);
  const targetY = customY >= 1 && customY <= 999999 ? customY : selY;
  db.year = targetY;
  db.month = Number(document.getElementById("monthSelect").value);
  render();
  toast(`تم التبديل إلى ${periodLabel()}`);
});
document.getElementById("backBtn").addEventListener("click", goBack);
document.getElementById("subpageBackBtn").addEventListener("click", goBack);
document.getElementById("closeSubpageBtn").addEventListener("click", () => closeSubpage(true));
document.getElementById("zoomInBtn").addEventListener("click", () => setZoom(0.25));
document.getElementById("zoomOutBtn").addEventListener("click", () => setZoom(-0.25));
document.getElementById("zoomResetBtn").addEventListener("click", () => setZoom(null));
document.getElementById("lightboxStage").addEventListener("wheel", (e) => {
  e.preventDefault();
  setZoom(e.deltaY < 0 ? 0.2 : -0.2);
}, { passive: false });
document.getElementById("closeLightboxBtn").addEventListener("click", () =>
  document.getElementById("lightboxModal").classList.add("hidden")
);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const lb = document.getElementById("lightboxModal");
    if (!lb.classList.contains("hidden")) {
      lb.classList.add("hidden");
      return;
    }
    if (subpageOpen) closeSubpage(true);
  }
});
document.getElementById("exportPdfBtn").addEventListener("click", exportArabicPdf);
document.getElementById("exportJsonBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `al-quds-${periodKey()}.json`;
  a.click();
  toast("تم تصدير نسخة JSON.");
});
document.getElementById("importJsonInput").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    db = { ...emptyState(), ...parsed };
    historyStack = [];
    render();
    toast("تم استيراد النسخة الاحتياطية بنجاح.");
  } catch {
    toast("ملف JSON غير صالح.");
  }
});
document.getElementById("globalSearch").addEventListener("input", (e) => runSearch(e.target.value));
document.getElementById("clearSearchBtn").addEventListener("click", () => {
  document.getElementById("globalSearch").value = "";
  runSearch("");
});
document.getElementById("wipeAllBtn").addEventListener("click", () => {
  if (confirm("تفريغ كل بيانات النظام؟")) {
    db = emptyState();
    historyStack = [];
    render();
    toast("تم تفريغ النظام.");
  }
});

render();