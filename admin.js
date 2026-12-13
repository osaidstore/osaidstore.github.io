/* لوحة التحكم: Firebase Auth لتسجيل الدخول، وFirestore للحفظ.
   هذا الملف وحده يحمّل SDK؛ صفحة المتجر تقرأ عبر REST بلا SDK. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore, collection, getDocs, doc, setDoc, deleteDoc, query, where
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const app = initializeApp(window.STORE_FB);
const auth = getAuth(app);
const db = getFirestore(app);
const COLL = window.STORE_COLLECTION || "apps";

const view = document.getElementById("view");
const state = {
  ready: false, user: null, loading: false, error: "",
  apps: [], draftsBlocked: false, loaded: false,
  editing: null, shots: []
};

/* ---------- أدوات ---------- */
function esc(v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function svg(id, cls) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : "") +
    '><use href="#g-' + id + '"/></svg>';
}
function val(id) { const el = document.getElementById(id); return el ? el.value : ""; }
function fmtSize(bytes) {
  if (!bytes) return "—";
  const mb = bytes / 1048576;
  return (mb >= 10 ? Math.round(mb) : mb.toFixed(1)) + " MB";
}
function iconEl(a, cls) {
  if (a.iconUrl) {
    return '<span class="icon ' + (cls || "") + ' has-img"><img src="' + esc(a.iconUrl) + '" alt=""></span>';
  }
  let h = 0; const key = String(a.id || a.name || "");
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 360;
  const nm = String(a.name || "?").trim().replace(/^ال/, "");
  return '<span class="icon ' + (cls || "") + '" style="--a:hsl(' + h + ' 68% 54%);--b:hsl(' + ((h + 24) % 360) + ' 62% 26%)">' +
    '<span class="mono">' + esc((nm.charAt(0) || "?").toUpperCase()) + "</span></span>";
}
function slug(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") ||
    "app-" + Date.now().toString(36);
}
function shake(el) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
function msg(code) {
  const map = {
    "auth/invalid-credential": "البريد أو كلمة السر غير صحيحة.",
    "auth/wrong-password": "البريد أو كلمة السر غير صحيحة.",
    "auth/user-not-found": "البريد أو كلمة السر غير صحيحة.",
    "auth/invalid-email": "البريد الإلكتروني غير صحيح.",
    "auth/too-many-requests": "محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.",
    "auth/network-request-failed": "لا يوجد اتصال بالإنترنت.",
    "auth/operation-not-allowed": "تسجيل الدخول بالبريد غير مُفعّل في المشروع.",
    "permission-denied": "القواعد لا تسمح لهذا الحساب بهذا الطلب.",
    "unavailable": "الخدمة غير متاحة الآن. أعد المحاولة."
  };
  return map[code] || "حدث خطأ. أعد المحاولة.";
}

/* ---------- الشاشات ---------- */
function loadingView() {
  view.className = "wrap admin";
  view.innerHTML = '<div class="state"><p class="state-sub">جارٍ التحميل…</p></div>';
}

function gateView() {
  document.title = "الدخول · لوحة التحكم";
  view.className = "wrap admin";
  const saved = localStorage.getItem("osaid-admin-email") || "";
  view.innerHTML =
    '<section class="login">' +
      '<span class="lockbig">' + svg("lock") + "</span>" +
      "<h2>الدخول إلى لوحة التحكم</h2>" +
      '<p class="lead">هذه الصفحة خاصة بك. المتجر الذي يراه الناس صفحة أخرى، ولا يدخل هنا إلا بحسابك.</p>' +
      '<form class="form" id="gateForm" autocomplete="on">' +
        '<label class="field"><span>البريد الإلكتروني</span>' +
          '<input id="g-email" type="email" dir="ltr" inputmode="email" autocomplete="username" value="' + esc(saved) + '" placeholder="name@example.com"></label>' +
        '<label class="field"><span>كلمة السر</span>' +
          '<input id="g-pass" type="password" dir="ltr" autocomplete="current-password" placeholder="••••••••"></label>' +
        '<p class="sheet-err" id="g-err" hidden></p>' +
        '<button class="btn primary" type="submit">دخول</button>' +
      "</form>" +
      '<p class="hint center">الدخول بحساب Firebase الخاص بالمتجر.</p>' +
    "</section>";
}

function row(a) {
  const published = a.status === "published";
  return '<a class="approw" href="#/edit/' + esc(a.id) + '">' +
      iconEl(a) +
      '<span class="approw-main">' +
        '<span class="approw-name" dir="auto">' + esc(a.name) + "</span>" +
        '<span class="approw-meta" dir="ltr">' + esc(fmtSize(a.sizeBytes)) + " · v" + esc(a.version || "—") + "</span>" +
      "</span>" +
      (published ? '<span class="pill ok">منشور</span>' : '<span class="pill draft">مسودة</span>') +
      svg("chev", "chev") +
    "</a>";
}

function listView() {
  document.title = "تطبيقاتك · لوحة التحكم";
  view.className = "wrap admin";
  if (state.loading) return loadingView();
  if (state.error) {
    view.innerHTML = '<div class="state"><p class="state-title">تعذّر تحميل التطبيقات</p>' +
      '<p class="state-sub">' + esc(msg(state.error)) + "</p>" +
      '<button class="retry" data-act="reload">إعادة المحاولة</button></div>';
    return;
  }
  const pub = state.apps.filter((a) => a.status === "published").length;
  view.innerHTML =
    '<a class="btn primary" href="#/new">' + svg("plus") + "إضافة تطبيق</a>" +
    '<div class="sec"><h2>تطبيقاتك</h2><span>' + pub + " منشور · " + (state.apps.length - pub) + " مسودة</span></div>" +
    (state.draftsBlocked
      ? '<p class="warn-note">القواعد الحالية تسمح لحسابك بقراءة المنشور فقط، لذلك لا تظهر المسودات هنا. أضف شرط قراءة لحسابك في القواعد لتظهر.</p>'
      : "") +
    (state.apps.length
      ? '<div class="rows">' + state.apps.map(row).join("") + "</div>"
      : '<p class="hint">لا توجد تطبيقات بعد. أضف أول تطبيق.</p>') +
    '<div class="sec"><h2>الإعدادات</h2></div>' +
    '<a class="settings-row" href="#/password"><span><b>تغيير كلمة السر</b><small>كلمة سر حساب Firebase</small></span>' + svg("chev") + "</a>" +
    '<a class="settings-row" href="index.html"><span><b>المتجر</b><small>ما يراه الناس</small></span>' + svg("chev") + "</a>" +
    '<a class="settings-row" href="#/logout"><span><b>خروج</b><small>تسجيل الخروج من هذا الجهاز</small></span>' + svg("chev") + "</a>";
}

function formView(a) {
  state.editing = a || null;
  state.shots = ((a && a.screenshots) || []).slice();
  document.title = (a ? "تعديل " + a.name : "تطبيق جديد") + " · لوحة التحكم";
  view.className = "wrap admin";
  const sizeMb = a && a.sizeBytes ? +(a.sizeBytes / 1048576).toFixed(1) : "";

  view.innerHTML =
    '<a class="back" href="#/apps">' + svg("chev") + "رجوع</a>" +
    '<h2 class="page-title">' + (a ? "تعديل التطبيق" : "تطبيق جديد") + "</h2>" +

    '<div class="block">' +
      '<div class="block-head"><span>الأيقونة</span><small>رابط صورة</small></div>' +
      '<div class="urlinput withtile">' +
        '<span class="picker-tile" id="iconTile"></span>' +
        '<input id="f-icon" dir="ltr" value="' + esc(a ? a.iconUrl : "") + '" placeholder="https://.../icon.png" inputmode="url">' +
      "</div>" +
    "</div>" +

    '<label class="field"><span>الاسم</span>' +
      '<input id="f-name" value="' + esc(a ? a.name : "") + '" placeholder="اسم التطبيق"></label>' +
    '<label class="field"><span>الوصف المختصر</span>' +
      '<input id="f-tagline" value="' + esc(a ? a.tagline : "") + '" placeholder="سطر واحد يظهر تحت الاسم"></label>' +

    '<div class="block">' +
      '<div class="block-head"><span>لقطات من التطبيق</span><small>روابط صور</small></div>' +
      '<div class="urlinput">' +
        '<input id="f-shot" dir="ltr" placeholder="https://.../shot.png" inputmode="url">' +
        '<button type="button" class="filebtn" data-act="add-shot">إضافة</button>' +
      "</div>" +
      '<div class="thumbs" id="thumbs"></div>' +
    "</div>" +

    '<label class="field"><span>الوصف</span>' +
      '<textarea id="f-desc" placeholder="ماذا يفعل التطبيق">' + esc(a ? a.description : "") + "</textarea></label>" +
    '<label class="field"><span>الجديد في هذا الإصدار</span>' +
      '<textarea id="f-news" placeholder="سطر لكل تغيير">' + esc(((a && a.whatsNew) || []).join("\n")) + "</textarea></label>" +
    '<label class="field"><span>الإصدار</span>' +
      '<input id="f-version" dir="ltr" value="' + esc(a ? a.version : "") + '" placeholder="1.0"></label>' +
    '<label class="field"><span>الحجم بالميغابايت</span>' +
      '<input id="f-size" dir="ltr" inputmode="decimal" value="' + esc(sizeMb) + '" placeholder="42"></label>' +

    '<div class="block">' +
      '<div class="block-head"><span>ملف التطبيق (APK)</span><small>رابط التحميل</small></div>' +
      '<div class="urlinput">' +
        '<input id="f-apk" dir="ltr" value="' + esc(a ? a.apkUrl : "") + '" placeholder="https://.../app.apk" inputmode="url">' +
        '<button type="button" class="filebtn" data-act="pick">ملف</button>' +
      "</div>" +
    "</div>" +

    '<p class="warn-note" id="fileNote" hidden></p>' +

    '<label class="switchrow">' +
      '<span><b>منشور في المتجر</b><small>أطفئه ليصبح مسودة لا يراها أحد</small></span>' +
      '<input id="f-status" class="switch" type="checkbox"' + (!a || a.status === "published" ? " checked" : "") + ">" +
    "</label>" +

    '<p class="hint">الصور وملف APK تُرفع على GitHub وتُوضع روابطها هنا. الحفظ يكتب في Firestore مباشرة.</p>' +

    '<div class="savebar">' +
      '<button class="btn primary" type="button" data-act="save">حفظ</button>' +
      (a ? '<button class="btn danger" type="button" data-act="delete">حذف</button>' : "") +
    "</div>";

  paintIcon();
  paintShots();
  document.getElementById("f-icon").addEventListener("input", paintIcon);
}

function paintIcon() {
  const tile = document.getElementById("iconTile");
  if (!tile) return;
  const u = val("f-icon").trim();
  tile.innerHTML = u ? '<img src="' + esc(u) + '" alt="">' : svg("image");
}
function paintShots() {
  const box = document.getElementById("thumbs");
  if (!box) return;
  box.innerHTML = state.shots.length
    ? state.shots.map((u, i) =>
        '<span class="thumb"><img src="' + esc(u) + '" alt="">' +
          '<button type="button" class="thumb-x" data-act="removeShot" data-i="' + i + '" aria-label="حذف الصورة">' +
          svg("x") + "</button></span>").join("")
    : '<p class="hint" style="margin:0">لا توجد لقطات بعد.</p>';
}
function showNote(text) {
  const n = document.getElementById("fileNote");
  if (!n) return;
  n.textContent = text;
  n.hidden = !text;
}

/* ---------- Firestore ---------- */
async function loadApps() {
  state.loading = true; state.error = ""; listView();
  try {
    let snap;
    try {
      snap = await getDocs(collection(db, COLL));
    } catch (e) {
      if (e.code === "permission-denied") {
        snap = await getDocs(query(collection(db, COLL), where("status", "==", "published")));
        state.draftsBlocked = true;
      } else { throw e; }
    }
    state.apps = snap.docs
      .map((d) => Object.assign({ id: d.id }, d.data()))
      .sort((x, y) => String(y.updatedAt || "").localeCompare(String(x.updatedAt || "")));
  } catch (e) {
    state.error = e.code || "error";
  }
  state.loading = false;
  state.loaded = true;
  route();
}

async function save() {
  const nameInput = document.getElementById("f-name");
  const name = nameInput.value.trim();
  const wrap = nameInput.closest(".field");
  if (!name) { wrap.classList.add("bad"); nameInput.focus(); return; }
  wrap.classList.remove("bad");
  const mb = parseFloat(val("f-size")) || 0;
  const rec = {
    name: name,
    tagline: val("f-tagline").trim(),
    description: val("f-desc").trim(),
    whatsNew: val("f-news").split("\n").map((s) => s.trim()).filter(Boolean),
    iconUrl: val("f-icon").trim(),
    screenshots: state.shots.slice(),
    apkUrl: val("f-apk").trim(),
    version: val("f-version").trim() || "1.0",
    sizeBytes: Math.round(mb * 1048576),
    updatedAt: new Date().toISOString().slice(0, 10),
    status: document.getElementById("f-status").checked ? "published" : "draft",
    likes: (state.editing && state.editing.likes) || 0,
    downloads: (state.editing && state.editing.downloads) || 0
  };
  const id = state.editing ? state.editing.id : slug(name);
  const btn = document.querySelector('[data-act="save"]');
  btn.disabled = true; btn.textContent = "جارٍ الحفظ…";
  try {
    await setDoc(doc(db, COLL, id), rec, { merge: true });
    state.editing = null;
    location.hash = "#/apps";
    await loadApps();
  } catch (e) {
    btn.disabled = false; btn.textContent = "حفظ";
    showNote(msg(e.code));
  }
}

async function remove() {
  const a = state.editing;
  if (!a) return;
  if (!confirm("حذف " + a.name + "؟ لا يمكن الرجوع.")) return;
  try {
    await deleteDoc(doc(db, COLL, a.id));
    state.editing = null;
    location.hash = "#/apps";
    await loadApps();
  } catch (e) { showNote(msg(e.code)); }
}

/* ---------- كلمة السر ---------- */
function passwordView() {
  document.title = "كلمة السر · لوحة التحكم";
  view.className = "wrap admin";
  view.innerHTML =
    '<a class="back" href="#/apps">' + svg("chev") + "رجوع</a>" +
    '<h2 class="page-title">تغيير كلمة السر</h2>' +
    '<form id="pwForm" autocomplete="off">' +
      '<label class="field"><span>كلمة السر الحالية</span>' +
        '<input id="p-old" type="password" dir="ltr" autocomplete="current-password" placeholder="••••••••"></label>' +
      '<label class="field"><span>كلمة السر الجديدة</span>' +
        '<input id="p-new" type="password" dir="ltr" autocomplete="new-password" placeholder="6 أحرف على الأقل"></label>' +
      '<label class="field"><span>تأكيد الجديدة</span>' +
        '<input id="p-new2" type="password" dir="ltr" autocomplete="new-password" placeholder="أعد كتابتها"></label>' +
      '<p class="sheet-err" id="p-err" hidden></p>' +
      '<div class="savebar"><button class="btn primary" type="submit">حفظ كلمة السر</button></div>' +
    "</form>" +
    '<p class="hint">تُغيَّر كلمة سر حساب Firebase نفسه، فتعمل من أي جهاز.</p>';
}

/* ---------- التوجيه ---------- */
function route() {
  if (!state.ready) return loadingView();
  if (!state.user) return gateView();
  if (!state.loaded && !state.loading) { loadApps(); return; }
  const h = location.hash.replace(/^#\/?/, "");
  if (h === "logout") { signOut(auth); return; }
  if (h === "password") return passwordView();
  if (h === "new") return formView(null);
  if (h.indexOf("edit/") === 0) {
    const a = state.apps.find((x) => x.id === h.slice(5));
    if (a) return formView(a);
  }
  listView();
}

/* ---------- الأحداث ---------- */
view.addEventListener("submit", async (e) => {
  if (e.target.id === "gateForm") {
    e.preventDefault();
    const err = document.getElementById("g-err");
    const email = val("g-email").trim();
    const pass = val("g-pass");
    err.hidden = true;
    if (!email || !pass) {
      err.textContent = "اكتب البريد وكلمة السر.";
      err.hidden = false;
      return;
    }
    try {
      localStorage.setItem("osaid-admin-email", email);
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (ex) {
      err.textContent = msg(ex.code);
      err.hidden = false;
      shake(e.target);
    }
  }
  if (e.target.id === "pwForm") {
    e.preventDefault();
    const err = document.getElementById("p-err");
    const fail = (m) => { err.textContent = m; err.hidden = false; shake(e.target); };
    const oldPw = val("p-old"), n1 = val("p-new"), n2 = val("p-new2");
    if (n1.length < 6) return fail("كلمة السر الجديدة قصيرة: 6 أحرف على الأقل.");
    if (n1 !== n2) return fail("الكلمتان الجديدتان غير متطابقتين.");
    try {
      const cred = EmailAuthProvider.credential(state.user.email, oldPw);
      await reauthenticateWithCredential(state.user, cred);
      await updatePassword(state.user, n1);
      view.innerHTML = '<a class="back" href="#/apps">' + svg("chev") + "رجوع</a>" +
        '<h2 class="page-title">كلمة السر</h2>' +
        '<div class="ok-note">' + svg("check") + "<span>تم تغيير كلمة السر. استعملها في المرة القادمة.</span></div>";
    } catch (ex) {
      fail(ex.code === "auth/wrong-password" || ex.code === "auth/invalid-credential"
        ? "كلمة السر الحالية غير صحيحة." : msg(ex.code));
    }
  }
});

view.addEventListener("click", (e) => {
  const t = e.target.closest ? e.target.closest("[data-act]") : null;
  if (!t) return;
  const act = t.getAttribute("data-act");
  if (act === "save") save();
  else if (act === "delete") remove();
  else if (act === "reload") loadApps();
  else if (act === "add-shot") {
    const inp = document.getElementById("f-shot");
    const u = inp.value.trim();
    if (u) { state.shots.push(u); inp.value = ""; paintShots(); }
  } else if (act === "removeShot") {
    state.shots.splice(Number(t.getAttribute("data-i")), 1);
    paintShots();
  } else if (act === "pick") {
    showNote("الرفع من الهاتف غير متاح بعد: Firebase Storage يحتاج خطة مدفوعة ببطاقة. ارفع الملف على GitHub (أو أي استضافة) والصق رابطه في الحقل.");
  }
});

onAuthStateChanged(auth, (user) => {
  state.user = user;
  state.ready = true;
  if (user) { state.apps = []; state.loaded = false; loadApps(); }
  else route();
});

window.addEventListener("hashchange", route);
route();
