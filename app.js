/* المتجر العام: قراءة قائمة المنشور من Firestore عبر REST فقط.
   لا يُحمَّل SDK هنا إطلاقاً: طلب واحد صغير بدل مئات الكيلوبايتات. */
(function () {
  var view = document.getElementById("view");
  var cfg = window.STORE_FB || {};
  var COLL = window.STORE_COLLECTION || "apps";
  var apps = [];
  var store = { name: "OSAID Store", tagline: "متجري الشخصي للتطبيقات والألعاب" };

  document.getElementById("storeName").textContent = store.name;
  document.getElementById("storeTagline").textContent = store.tagline;
  document.title = store.name + " · التطبيقات والألعاب";

  /* ---------- أدوات ---------- */
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function svg(id, cls) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : "") +
      '><use href="#g-' + id + '"/></svg>';
  }
  function fmtSize(bytes) {
    if (!bytes) return "—";
    var mb = bytes / 1048576;
    return (mb >= 10 ? Math.round(mb) : mb.toFixed(1)) + " MB";
  }
  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
                "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    if (!m) return "—";
    var day = Number(m[3]), mon = MONTHS[Number(m[2]) - 1] || "";
    return day + " " + mon + (Number(m[1]) === new Date().getFullYear() ? "" : " " + m[1]);
  }

  /* ---------- قراءة Firestore REST ---------- */
  function fieldValue(v) {
    if (!v) return null;
    if ("stringValue" in v) return v.stringValue;
    if ("integerValue" in v) return Number(v.integerValue);
    if ("doubleValue" in v) return v.doubleValue;
    if ("booleanValue" in v) return v.booleanValue;
    if ("timestampValue" in v) return v.timestampValue;
    if ("nullValue" in v) return null;
    if ("arrayValue" in v) return (v.arrayValue.values || []).map(fieldValue);
    if ("mapValue" in v) return docFields(v.mapValue.fields || {});
    return null;
  }
  function docFields(fields) {
    var o = {};
    for (var k in fields) o[k] = fieldValue(fields[k]);
    return o;
  }
  function toApp(d) {
    var a = docFields(d.fields || {});
    a.id = String(d.name || "").split("/").pop();
    a.screenshots = a.screenshots || [];
    a.whatsNew = a.whatsNew || [];
    a.version = a.version || "—";
    return a;
  }
  function parseRunQuery(json) {
    return (json || [])
      .filter(function (r) { return r && r.document; })
      .map(function (r) { return toApp(r.document); })
      /* سجل بلا اسم لا يُعرض: لا بطاقة فارغة في المتجر */
      .filter(function (a) { return String(a.name || "").trim() !== ""; })
      .sort(function (x, y) { return String(y.updatedAt || "").localeCompare(String(x.updatedAt || "")); });
  }

  function fetchApps() {
    var url = "https://firestore.googleapis.com/v1/projects/" + cfg.projectId +
      "/databases/(default)/documents:runQuery?key=" + encodeURIComponent(cfg.apiKey);
    var body = {
      structuredQuery: {
        from: [{ collectionId: COLL }],
        where: {
          fieldFilter: {
            field: { fieldPath: "status" },
            op: "EQUAL",
            value: { stringValue: "published" }
          }
        },
        limit: 100
      }
    };
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 12000);
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    }).then(parseRunQuery);
  }

  /* ---------- عرض ---------- */
  function iconEl(a, cls) {
    if (a.iconUrl) {
      return '<span class="icon ' + (cls || "") + ' has-img"><img src="' + esc(a.iconUrl) + '" alt="" loading="lazy" decoding="async"></span>';
    }
    var h = 0, key = String(a.id || a.name || "");
    for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 360;
    var nm = String(a.name || "?").trim().replace(/^ال/, "");
    return '<span class="icon ' + (cls || "") + '" style="--a:hsl(' + h + ' 68% 54%);--b:hsl(' + ((h + 24) % 360) + ' 62% 26%)">' +
      '<span class="mono">' + esc((nm.charAt(0) || "?").toUpperCase()) + "</span></span>";
  }

  function card(a) {
    return '<article class="card">' +
        '<a class="card-main" href="#/app/' + esc(a.id) + '">' +
          iconEl(a) +
          '<h2 class="name" dir="auto">' + esc(a.name) + "</h2>" +
          '<p class="tag" dir="auto">' + esc(a.tagline) + "</p>" +
        "</a>" +
        '<p class="meta" dir="ltr">' + esc(fmtSize(a.sizeBytes)) + " · v" + esc(a.version) + "</p>" +
        '<a class="dl" href="' + esc(a.apkUrl || "#") + '"' + (a.apkUrl ? " download" : "") + ' aria-label="تحميل ' + esc(a.name) + '">' +
          svg("dl") + "تحميل</a>" +
      "</article>";
  }

  function listView() {
    if (!apps.length) {
      return '<div class="state"><p class="state-title">لا توجد تطبيقات بعد</p>' +
        '<p class="state-sub">ستظهر هنا التطبيقات التي ينشرها صاحب المتجر.</p></div>';
    }
    return '<div class="sec"><h2>التطبيقات</h2><span>' + apps.length + " تطبيقات</span></div>" +
      '<div class="grid">' + apps.map(card).join("") + "</div>";
  }

  function shots(a) {
    var list = a.screenshots || [];
    if (!list.length) return "";
    return '<h3>لقطات من التطبيق</h3><div class="shots">' +
      list.map(function (src) {
        return '<img src="' + esc(src) + '" alt="لقطة من ' + esc(a.name) + '" loading="lazy" decoding="async">';
      }).join("") + "</div>";
  }

  function detailView(a) {
    var facts = '<ul class="facts">' +
        '<li><b dir="ltr">' + esc(fmtSize(a.sizeBytes)) + "</b><span>الحجم</span></li>" +
        '<li><b dir="ltr">v' + esc(a.version) + "</b><span>الإصدار</span></li>" +
        "<li><b>" + esc(fmtDate(a.updatedAt)) + "</b><span>آخر تحديث</span></li>" +
      "</ul>";
    var news = (a.whatsNew && a.whatsNew.length)
      ? '<h3>الجديد في هذا الإصدار</h3><ul class="news">' +
        a.whatsNew.map(function (n) { return '<li dir="auto">' + esc(n) + "</li>"; }).join("") + "</ul>"
      : "";
    return '<a class="back" href="#/">' + svg("back") + "رجوع</a>" +
      '<div class="hero">' + iconEl(a, "lg") +
        '<div><h2 class="hero-name" dir="auto">' + esc(a.name) + "</h2>" +
        '<p class="hero-tag" dir="auto">' + esc(a.tagline) + "</p></div></div>" +
      facts +
      '<a class="dl-big" href="' + esc(a.apkUrl || "#") + '"' + (a.apkUrl ? " download" : "") + ">" + svg("dl") +
        "<span>تحميل</span><span class=\"sz\" dir=\"ltr\">" + esc(fmtSize(a.sizeBytes)) + "</span></a>" +
      shots(a) +
      '<h3>الوصف</h3><p class="body" dir="auto">' + esc(a.description) + "</p>" +
      news;
  }

  function skeleton() {
    return '<div class="sec"><h2>التطبيقات</h2><span>&nbsp;</span></div><div class="grid">' +
      [0, 1, 2, 3].map(function () {
        return '<article class="card sk"><span class="sk-tile"></span><span class="sk-line"></span>' +
          '<span class="sk-line short"></span><span class="sk-btn"></span></article>';
      }).join("") + "</div>";
  }

  function errorView() {
    return '<div class="state"><p class="state-title">تعذّر تحميل التطبيقات</p>' +
      '<p class="state-sub">تحقّق من الاتصال بالإنترنت ثم أعد المحاولة.</p>' +
      '<button class="retry" id="retry">إعادة المحاولة</button></div>';
  }

  function render() {
    var m = location.hash.match(/^#\/app\/([\w-]+)$/);
    var a = m && apps.filter(function (x) { return x.id === m[1]; })[0];
    if (m && !a && !apps.length) { view.innerHTML = skeleton(); return; }
    if (m && !a) { location.hash = "#/"; return; }
    view.innerHTML = a ? detailView(a) : listView();
  }

  function boot() {
    view.innerHTML = skeleton();
    fetchApps().then(function (list) {
      apps = list;
      render();
    }).catch(function () {
      view.innerHTML = errorView();
      var b = document.getElementById("retry");
      if (b) b.addEventListener("click", boot);
    });
  }

  view.addEventListener("click", function (e) {
    if (e.target && e.target.id === "retry") boot();
  });
  window.addEventListener("hashchange", render);
  boot();
})();
