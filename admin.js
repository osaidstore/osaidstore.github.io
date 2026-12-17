/* لوحة التحكم: Firebase Auth للدخول، Firestore للحفظ، وGitHub لرفع الملفات.
   هذا الملف وحده يحمّل SDK؛ صفحة المتجر تقرأ عبر REST بلا SDK.
   رمز GitHub لا يوجد في أي ملف: يُدخل هنا مرة واحدة ويُحفظ في متصفح هذا الجهاز. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore, collection, getDocs, getDoc, doc, setDoc, updateDoc, deleteDoc, query, where
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const app = initializeApp(window.STORE_FB);
const auth = getAuth(app);
const db = getFirestore(app);
const COLL = window.STORE_COLLECTION || "apps";
const GH = window.STORE_GH || {};
const SUBS = window.STORE_SUBMISSIONS || "submissions";
const UP = window.STORE_UPLOAD || null;

const view = document.getElementById("view");
const state = {
  ready: false, user: null, loading: false, error: "",
  apps: [], draftsBlocked: false, loaded: false,
  reqs: [], reqLoading: false, reqErr: "", reqBusy: "",
  editing: null, shots: [],
  gh: { ready: false, checking: true, login: "", canWrite: null, err: "", token: "" }
};
const lastFiles = {};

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
function fmtMB(bytes) { return (bytes / 1048576).toFixed(bytes > 10485760 ? 0 : 1); }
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
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "app";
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
function ghMsg(code) {
  const map = {
    "no-token": "الرفع غير مفعّل دابا. تقدر تزيد رابط الملف في الحقل، ولا تعاود بعد شوية.",
    "missing": "الرفع غير مفعّل دابا. تقدر تزيد رابط الملف في الحقل، ولا تعاود بعد شوية.",
    "http-401": "الرفع غير مفعّل دابا (الرمز ما بقاش صالح). زيد رابط الملف في الحقل، وخبّرنا باش نصلحوه.",
    "http-403": "الرمز ما عندوش صلاحية الكتابة فهاد المستودع، ولا تجاوزت الحد المسموح. جرّب بعد شوية.",
    "http-404": "المستودع أو الفرع ما لقيناهومش. تحقق من الرمز.",
    "http-413": "الملف كبير بزاف على الرفع.",
    "http-422": "GitHub رفض الملف (كبير بزاف أو الاسم ما مقبولش).",
    "big": "الملف أكبر من الحد: " + (GH.maxApkMB || 70) + " ميغا. حط رابط التحميل في الحقل بدلاً من الرفع.",
    "network": "انقطع الاتصال قبل ما يكمل الرفع. الملف ما ترفعش — عاود المحاولة.",
    "abort": "توقف الرفع.",
    "image": "ما قدرناش نقراو الصورة. جرّب صورة أخرى.",
    "resize": "ما قدرناش نصغّرو الصورة. جرّب صورة أخرى."
  };
  return map[code] || "تعذّر الرفع. عاود المحاولة.";
}

/* ---------- رمز GitHub: من Firestore، مقروء لحسابه وحده ---------- */
function ghToken() { return (state.gh && state.gh.token) || ""; }
function ghHeaders(t) {
  return { Authorization: "Bearer " + t, Accept: "application/vnd.github+json" };
}
async function ghVerify(t) {
  const r = await fetch("https://api.github.com/user", { headers: ghHeaders(t) });
  if (!r.ok) throw new Error("http-" + r.status);
  const u = await r.json();
  let canWrite = null;
  const r2 = await fetch("https://api.github.com/repos/" + GH.owner + "/" + GH.repo, { headers: ghHeaders(t) });
  if (r2.ok) { const repo = await r2.json(); canWrite = !!(repo.permissions && repo.permissions.push); }
  return { login: u.login, canWrite: canWrite };
}
async function loadGhToken() {
  state.gh = { ready: false, checking: true, login: "", canWrite: null, err: "", token: "" };
  try {
    const snap = await getDoc(doc(db, "config", "github"));
    if (!snap.exists()) throw new Error("missing");
    const d = snap.data() || {};
    if (!d.token) throw new Error("missing");
    state.gh = { ready: true, checking: false, login: "", canWrite: null, err: "", token: d.token };
    ghVerify(d.token).then((v) => {
      state.gh.login = v.login;
      state.gh.canWrite = v.canWrite;
      if (location.hash.indexOf("apps") > -1 || !location.hash) listView();
    }).catch((e) => {
      state.gh.err = e.message || "error";
      if (location.hash.indexOf("apps") > -1 || !location.hash) listView();
    });
  } catch (e) {
    state.gh = { ready: false, checking: false, login: "", canWrite: null, err: e.code || e.message || "error", token: "" };
  }
}

/* ---------- رفع الملفات إلى GitHub ---------- */
function ghUrl(path) { return "https://api.github.com/repos/" + GH.owner + "/" + GH.repo + "/contents/" + path; }

function ghPut(path, base64, message, onProgress) {
  return new Promise((resolve, reject) => {
    const token = ghToken();
    if (!token) return reject(new Error("no-token"));
    const url = ghUrl(path);
    const probe = new XMLHttpRequest();
    probe.open("GET", url + "?ref=" + encodeURIComponent(GH.branch || "main"));
    probe.setRequestHeader("Authorization", "Bearer " + token);
    probe.onerror = () => reject(new Error("network"));
    probe.onload = () => {
      if (probe.status === 401 || probe.status === 403 || probe.status === 404) {
        return reject(new Error("http-" + probe.status));
      }
      let sha = null;
      if (probe.status === 200) { try { sha = JSON.parse(probe.responseText).sha; } catch (e) {} }
      const body = JSON.stringify({
        message: message,
        content: base64,
        branch: GH.branch || "main"
      }).replace(/}$/, (sha ? ',"sha":"' + sha + '"}' : "}"));
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", url);
      xhr.setRequestHeader("Authorization", "Bearer " + token);
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded, e.total); };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve({ url: (GH.pagesBase || "") + "/" + path });
        } else {
          reject(new Error("http-" + xhr.status));
        }
      };
      xhr.onerror = () => reject(new Error("network"));
      xhr.onabort = () => reject(new Error("abort"));
      state.uploadXhr = xhr;
      xhr.send(body);
    };
    probe.send();
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); resolve(s.slice(s.indexOf(",") + 1)); };
    r.onerror = () => reject(new Error("network"));
    r.readAsDataURL(file);
  });
}
function resizeImage(file, maxSide) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let w = img.naturalWidth, h = img.naturalHeight;
      const s = Math.min(1, maxSide / Math.max(w, h));
      w = Math.max(1, Math.round(w * s)); h = Math.max(1, Math.round(h * s));
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#0a0a0d";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("resize"))), "image/jpeg", 0.86);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
    img.src = url;
  });
}

function up(kind) { return document.getElementById("up-" + kind); }
function upShow(kind, name) {
  const box = up(kind);
  if (!box) return;
  box.hidden = false;
  box.classList.remove("err", "done");
  document.getElementById("up-" + kind + "-name").textContent = name;
  document.getElementById("up-" + kind + "-pct").textContent = "";
  document.getElementById("up-" + kind + "-bar").style.width = "0%";
  document.getElementById("up-" + kind + "-sub").textContent = "";
  const c = document.getElementById("up-" + kind + "-cancel");
  if (c) c.hidden = false;
  const retry = document.getElementById("up-" + kind + "-retry");
  if (retry) retry.hidden = true;
}
function upProgress(kind, loaded, total) {
  const pct = total ? Math.round((loaded / total) * 100) : 0;
  const bar = document.getElementById("up-" + kind + "-bar");
  if (bar) bar.style.width = pct + "%";
  const p = document.getElementById("up-" + kind + "-pct");
  if (p) p.textContent = pct + "%";
  const s = document.getElementById("up-" + kind + "-sub");
  if (s) s.textContent = fmtMB(loaded) + " من " + fmtMB(total) + " ميغا · لا تغلق الصفحة";
}
function upSub(kind, text) {
  const s = document.getElementById("up-" + kind + "-sub");
  if (s) s.textContent = text;
}
function upDone(kind, url) {
  const box = up(kind);
  if (!box) return;
  box.classList.add("done");
  const bar = document.getElementById("up-" + kind + "-bar");
  if (bar) bar.style.width = "100%";
  const p = document.getElementById("up-" + kind + "-pct");
  if (p) p.textContent = "تم";
  const c = document.getElementById("up-" + kind + "-cancel");
  if (c) c.hidden = true;
  upSub(kind, "تم الرفع. الرابط كيبان فهاد الصفحة من بعد ~دقيقة (GitHub كيعاود ينشر الموقع).");
}
function upError(kind, text) {
  const box = up(kind);
  if (!box) return;
  box.classList.add("err");
  const bar = document.getElementById("up-" + kind + "-bar");
  if (bar) bar.style.width = "0%";
  const p = document.getElementById("up-" + kind + "-pct");
  if (p) p.textContent = "فشل";
  const c = document.getElementById("up-" + kind + "-cancel");
  if (c) c.hidden = true;
  upSub(kind, text);
  const retry = document.getElementById("up-" + kind + "-retry");
  if (retry) retry.hidden = false;
}

async function uploadOne(kind, file) {
  const token = ghToken();
  if (!token) throw new Error("no-token");
  const base = slug(val("f-name").trim() || "app");
  const stamp = Date.now().toString(36);
  if (kind === "apk") {
    const max = (GH.maxApkMB || 70) * 1048576;
    if (file.size > max) throw new Error("big");
    upShow("apk", file.name + " · " + fmtMB(file.size) + " MB");
    upSub("apk", "جارٍ تحضير الملف…");
    const b64 = await fileToBase64(file);
    const path = (GH.apkDir || "apps") + "/" + base + "-" + stamp + ".apk";
    const res = await ghPut(path, b64, "upload " + file.name, (l, t) => upProgress("apk", l, t));
    document.getElementById("f-apk").value = res.url;
    const sizeEl = document.getElementById("f-size");
    if (sizeEl && !sizeEl.value.trim()) sizeEl.value = (file.size / 1048576).toFixed(1);
    upDone("apk", res.url);
    return;
  }
  const maxSide = kind === "icon" ? 512 : 900;
  upShow(kind, file.name);
  upSub(kind, "جارٍ تصغير الصورة…");
  const blob = await resizeImage(file, maxSide);
  const b64 = await fileToBase64(blob);
  const path = (GH.imgDir || "assets/uploads") + "/" + base + "-" + kind + "-" + stamp + ".jpg";
  const res = await ghPut(path, b64, "upload " + file.name, (l, t) => upProgress(kind, l, t));
  if (kind === "icon") { document.getElementById("f-icon").value = res.url; paintIcon(); }
  else { state.shots.push(res.url); paintShots(); }
  upDone(kind, res.url);
}

async function handleFiles(kind, files) {
  const list = Array.from(files || []);
  if (!list.length) return;
  lastFiles[kind] = files;
  if (!ghToken()) { upShow(kind, list[0].name); upError(kind, ghMsg("no-token")); return; }
  for (const f of list) {
    try {
      await uploadOne(kind, f);
    } catch (e) {
      upError(kind, ghMsg(e.message));
      return;
    }
  }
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
        '<span class="approw-meta"><span dir="ltr">' + esc(fmtSize(a.sizeBytes)) + " · v" + esc(a.version || "—") + "</span>" +
          '<span class="dot">·</span><span class="dlc">' + esc((Math.max(0, Math.round(Number(a.downloads) || 0))) + " تحميل") + "</span></span>" +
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
  const ghState = state.gh.checking ? "جارٍ التحقق…"
    : (ghToken() ? (state.gh.login ? "مفعّل · " + state.gh.login : "مفعّل") : "غير مفعّل دابا");
  view.innerHTML =
    '<a class="btn primary" href="#/new">' + svg("plus") + "إضافة تطبيق</a>" +
    '<div class="sec"><h2>تطبيقاتك</h2><span>' + pub + " منشور · " + (state.apps.length - pub) + " مسودة</span></div>" +
    (state.draftsBlocked
      ? '<p class="warn-note">القواعد الحالية تسمح لحسابك بقراءة المنشور فقط، لذلك لا تظهر المسودات هنا.</p>'
      : "") +
    (state.apps.length
      ? '<div class="rows">' + state.apps.map(row).join("") + "</div>"
      : '<p class="hint">لا توجد تطبيقات بعد. أضف أول تطبيق.</p>') +
    '<a class="btn ghost" href="#/requests">' + svg("file") + "طلبات الناس" +
      (state.reqs.length ? '<span class="pill warn">' + state.reqs.length + "</span>" : "") + "</a>" +
    '<div class="sec"><h2>الإعدادات</h2></div>' +
    '<div class="settings-row"><span><b>الرفع إلى GitHub</b><small>' + esc(ghState) + "</small></span></div>" +
    '<a class="settings-row" href="#/password"><span><b>تغيير كلمة السر</b><small>كلمة سر حساب Firebase</small></span>' + svg("chev") + "</a>" +
    '<a class="settings-row" href="index.html"><span><b>المتجر</b><small>ما يراه الناس</small></span>' + svg("chev") + "</a>" +
    '<a class="settings-row" href="#/logout"><span><b>خروج</b><small>تسجيل الخروج من هذا الجهاز</small></span>' + svg("chev") + "</a>";
}

function upBox(kind) {
  return '<div class="upbox" id="up-' + kind + '" hidden>' +
    '<div class="up-row"><span class="up-name" id="up-' + kind + '-name"></span>' +
      '<span class="up-pct" id="up-' + kind + '-pct"></span></div>' +
    (kind === "apk"
      ? '<p class="up-warn">خليك فالواي فاي مع الملفات الكبيرة — إلا سديت الصفحة كيتلغى الرفع.</p>'
      : "") +
    '<div class="up-bar"><i id="up-' + kind + '-bar"></i></div>' +
    '<div class="up-row"><span class="up-sub" id="up-' + kind + '-sub"></span>' +
      '<button type="button" class="up-cancel" id="up-' + kind + '-cancel" data-act="cancel">إلغاء</button>' +
      '<button type="button" class="up-cancel" id="up-' + kind + '-retry" data-act="retry" data-kind="' + kind + '" hidden>إعادة المحاولة</button>' +
    "</div></div>";
}

function formView(a) {
  state.editing = a || null;
  state.shots = ((a && a.screenshots) || []).slice();
  document.title = (a ? "تعديل " + a.name : "تطبيق جديد") + " · لوحة التحكم";
  view.className = "wrap admin";
  const sizeMb = a && a.sizeBytes ? +(a.sizeBytes / 1048576).toFixed(1) : "";
  const ghOk = !!ghToken();

  view.innerHTML =
    '<a class="back" href="#/apps">' + svg("chev") + "رجوع</a>" +
    '<h2 class="page-title">' + (a ? "تعديل التطبيق" : "تطبيق جديد") + "</h2>" +

    (ghOk ? "" : '<p class="warn-note">الرفع ما مفعّلش دابا. تقدر تزيد روابط جاهزة فالحقول تحت، وترجع للرفع من بعد.</p>') +

    '<div class="block">' +
      '<div class="block-head"><span>الأيقونة</span><small>رفع أو رابط</small></div>' +
      '<div class="urlinput withtile">' +
        '<span class="picker-tile" id="iconTile"></span>' +
        '<input id="f-icon" dir="ltr" value="' + esc(a ? a.iconUrl : "") + '" placeholder="https://.../icon.png" inputmode="url">' +
        '<button type="button" class="filebtn" data-act="upload" data-kind="icon">رفع</button>' +
      "</div>" +
      upBox("icon") +
    "</div>" +

    '<label class="field"><span>الاسم</span>' +
      '<input id="f-name" value="' + esc(a ? a.name : "") + '" placeholder="اسم التطبيق"></label>' +
    '<label class="field"><span>الوصف المختصر</span>' +
      '<input id="f-tagline" value="' + esc(a ? a.tagline : "") + '" placeholder="سطر واحد يظهر تحت الاسم"></label>' +

    '<div class="block">' +
      '<div class="block-head"><span>لقطات من التطبيق</span><small>رفع أو رابط</small></div>' +
      '<div class="urlinput">' +
        '<input id="f-shot" dir="ltr" placeholder="https://.../shot.png" inputmode="url">' +
        '<button type="button" class="filebtn" data-act="add-shot">إضافة</button>' +
        '<button type="button" class="filebtn" data-act="upload" data-kind="shots">رفع</button>' +
      "</div>" +
      upBox("shots") +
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
      '<div class="block-head"><span>ملف التطبيق (APK)</span><small>رفع أو رابط</small></div>' +
      '<div class="urlinput">' +
        '<input id="f-apk" dir="ltr" value="' + esc(a ? a.apkUrl : "") + '" placeholder="https://.../app.apk" inputmode="url">' +
        '<button type="button" class="filebtn" data-act="upload" data-kind="apk">رفع</button>' +
      "</div>" +
      upBox("apk") +
      '<p class="hint">الحد للرفع المباشر ' + (GH.maxApkMB || 70) + " ميغا. الحجم كيتحسب وحدو من الملف بعد الرفع.</p>" +
    "</div>" +

    '<p class="warn-note" id="fileNote" hidden></p>' +

    '<label class="switchrow">' +
      '<span><b>منشور في المتجر</b><small>أطفئه ليصبح مسودة لا يراها أحد</small></span>' +
      '<input id="f-status" class="switch" type="checkbox"' + (!a || a.status === "published" ? " checked" : "") + ">" +
    "</label>" +

    '<div class="savebar">' +
      '<button class="btn primary" type="button" data-act="save">حفظ</button>' +
      (a ? '<button class="btn danger" type="button" data-act="delete">حذف</button>' : "") +
    "</div>" +

    '<input id="file-icon" type="file" accept="image/*" hidden>' +
    '<input id="file-shots" type="file" accept="image/*" multiple hidden>' +
    '<input id="file-apk" type="file" accept=".apk,application/vnd.android.package-archive" hidden>';

  paintIcon();
  paintShots();
  document.getElementById("f-icon").addEventListener("input", paintIcon);
  ["icon", "shots", "apk"].forEach((k) => {
    const inp = document.getElementById("file-" + k);
    inp.addEventListener("change", () => { handleFiles(k, inp.files); inp.value = ""; });
  });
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
/* ---------- طلبات الناس: الرفع من المتجر، الموافقة هنا ---------- */
function upBase() { return String((UP && UP.url) || "").replace(/\/+$/, ""); }

function sha256Hex(buf) {
  if (!window.crypto || !crypto.subtle) return Promise.resolve("");
  return crypto.subtle.digest("SHA-256", buf).then(function (h) {
    var out = "", v = new Uint8Array(h);
    for (var i = 0; i < v.length; i++) out += ("0" + v[i].toString(16)).slice(-2);
    return out;
  });
}
function bufToBase64(buf) {
  var bytes = new Uint8Array(buf), bin = "", chunk = 0x8000;
  for (var i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}
function delStored(path) {
  if (!path || !UP || !UP.url || !UP.key) return Promise.resolve(false);
  return fetch(upBase() + "/storage/v1/object/" + UP.bucket + "/" + path, {
    method: "DELETE",
    headers: { Authorization: "Bearer " + UP.key, apikey: UP.key }
  }).then(function (r) { return r.ok; }).catch(function () { return false; });
}

async function loadRequests() {
  state.reqLoading = true; state.reqErr = "";
  try {
    const snap = await getDocs(query(collection(db, SUBS), where("status", "==", "pending")));
    const list = [];
    snap.forEach((d) => list.push(Object.assign({ id: d.id }, d.data())));
    list.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    state.reqs = list;
  } catch (e) {
    state.reqErr = e.code || e.message || "error";
  }
  state.reqLoading = false;
}

function reqRow(r) {
  const busy = state.reqBusy === r.id;
  return '<article class="reqrow" data-req="' + esc(r.id) + '">' +
    '<div class="reqhead">' +
      (r.iconUrl
        ? '<span class="icon has-img"><img src="' + esc(r.iconUrl) + '" alt="" loading="lazy"></span>'
        : iconEl({ name: r.name || "?" })) +
      '<span class="reqname"><b dir="auto">' + esc(r.name || "—") + "</b>" +
        '<small dir="auto">' + esc(r.tagline || "") + "</small></span>" +
      '<span class="pill draft">فـ الانتظار</span>' +
    "</div>" +
    (r.description ? '<p class="reqdesc" dir="auto">' + esc(r.description) + "</p>" : "") +
    '<p class="reqmeta" dir="ltr">' + esc(fmtSize(r.sizeBytes)) + " · SHA-256 " +
      esc(String(r.sha256 || "").slice(0, 12) || "—") + "…</p>" +
    '<p class="reqsafe">كنتأكدو من بصمة الملف قبل النشر، وإلا ما كيتنشرش.</p>' +
    '<div class="reqacts">' +
      '<button class="btn primary sm" data-act="approve" data-id="' + esc(r.id) + '"' + (busy ? " disabled" : "") + ">" +
        (busy ? "جارٍ النشر…" : svg("check") + "موافقة") + "</button>" +
      '<button class="btn ghost sm" data-act="reject" data-id="' + esc(r.id) + '"' + (busy ? " disabled" : "") + ">" +
        svg("x") + "رفض</button>" +
      '<a class="btn ghost sm" href="' + esc(r.apkUrl || "#") + '" target="_blank" rel="noopener">الملف</a>' +
    "</div></article>";
}

function requestsView() {
  document.title = "طلبات الناس · لوحة التحكم";
  view.className = "wrap admin";
  if (!state.reqLoading && !state.reqs.length && !state.reqErr) {
    loadRequests().then(() => requestsView());
  }
  view.innerHTML =
    '<a class="btn ghost" href="#/apps">' + svg("chev") + "رجوع</a>" +
    '<div class="sec"><h2>طلبات الناس</h2><span>' + state.reqs.length + " فـ الانتظار</span></div>" +
    (state.reqErr
      ? '<p class="warn-note">تعذّر تحميل الطلبات (' + esc(state.reqErr) + ").</p>"
      : state.reqLoading
        ? '<p class="hint">جارٍ التحميل…</p>'
        : state.reqs.length
          ? state.reqs.map(reqRow).join("")
          : '<p class="hint">ما كاين حتى طلب دابا.</p>');
}

async function approveReq(id) {
  const r = state.reqs.find((x) => x.id === id);
  if (!r || state.reqBusy) return;
  state.reqBusy = id; requestsView();
  try {
    if (!ghToken()) throw new Error("no-token");
    const res = await fetch(r.apkUrl, { cache: "no-store" });
    if (!res.ok) throw new Error("http-" + res.status);
    const buf = await res.arrayBuffer();
    const h = await sha256Hex(buf);
    if (r.sha256 && h && h !== r.sha256) throw new Error("checksum");
    if (buf.byteLength > (GH.maxApkMB || 70) * 1048576) throw new Error("big");
    const appId = slug(r.name || "app");
    const apkPath = (GH.apkDir || "apps") + "/" + appId + ".apk";
    await ghPut(apkPath, bufToBase64(buf), "publish " + (r.name || appId));
    let iconUrl = "";
    if (r.iconUrl) {
      try {
        const ir = await fetch(r.iconUrl, { cache: "no-store" });
        if (ir.ok) {
          const ib = await ir.blob();
          const ipath = (GH.imgDir || "assets/uploads") + "/" + appId + "-icon.jpg";
          await ghPut(ipath, await fileToBase64(ib), "icon " + (r.name || appId));
          iconUrl = (GH.pagesBase || "") + "/" + ipath;
        }
      } catch (e) {}
    }
    await setDoc(doc(db, COLL, appId), {
      name: r.name || appId,
      tagline: r.tagline || "",
      description: r.description || "",
      whatsNew: [],
      iconUrl: iconUrl,
      screenshots: [],
      apkUrl: (GH.pagesBase || "") + "/" + apkPath,
      version: "1.0",
      sizeBytes: Number(r.sizeBytes) || buf.byteLength,
      updatedAt: new Date().toISOString().slice(0, 10),
      status: "published",
      likes: 0,
      downloads: 0
    }, { merge: true });
    await updateDoc(doc(db, SUBS, id), { status: "approved", approvedAt: new Date().toISOString() });
    state.reqBusy = "";
    await loadRequests();
    await loadApps();
    requestsView();
  } catch (e) {
    state.reqBusy = "";
    requestsView();
    showNote("ما قدرناش ننشرو: " + (ghMsg(e.message) || e.message));
  }
}

async function rejectReq(id) {
  const r = state.reqs.find((x) => x.id === id);
  if (!r || state.reqBusy) return;
  state.reqBusy = id; requestsView();
  try {
    await delStored(r.apkPath);
    if (r.iconPath) await delStored(r.iconPath);
    await updateDoc(doc(db, SUBS, id), { status: "rejected", rejectedAt: new Date().toISOString() });
    state.reqBusy = "";
    await loadRequests();
    requestsView();
  } catch (e) {
    state.reqBusy = "";
    requestsView();
    showNote("ما قدرناش نرفض: " + (e.message || e));
  }
}

function route() {
  if (!state.ready) return loadingView();
  if (!state.user) return gateView();
  if (!state.loaded && !state.loading) { loadApps(); return; }
  const h = location.hash.replace(/^#\/?/, "");
  if (h === "logout") { signOut(auth); return; }
  if (h === "password") return passwordView();
  if (h === "new") return formView(null);
  if (h === "requests") return requestsView();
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

view.addEventListener("click", async (e) => {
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
  } else if (act === "upload") {
    const k = t.getAttribute("data-kind");
    const inp = document.getElementById("file-" + k);
    if (inp) inp.click();
  } else if (act === "retry") {
    const k = t.getAttribute("data-kind");
    if (lastFiles[k]) handleFiles(k, lastFiles[k]);
  } else if (act === "approve") approveReq(t.getAttribute("data-id"));
  else if (act === "reject") rejectReq(t.getAttribute("data-id"));
  else if (act === "cancel") {
    if (state.uploadXhr) { try { state.uploadXhr.abort(); } catch (err) {} }
  }
});

onAuthStateChanged(auth, (user) => {
  state.user = user;
  state.ready = true;
  if (user) {
    state.apps = []; state.loaded = false;
    loadGhToken();
    loadApps();
  } else route();
});

window.addEventListener("hashchange", route);
route();
