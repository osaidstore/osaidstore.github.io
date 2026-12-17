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
  /* ---------- قناة واتساب ---------- */
  var CHANNEL = {
    name: "END",
    url: "https://whatsapp.com/channel/0029VbD0b269Gv7Uu2AdVf1l"
  };
  /* أيقونة جرس مرسومة هنا بدل ملف الأيقونات، حتى لا يُمسّ index.html */
  function bellSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 4.4a5.3 5.3 0 0 0-5.3 5.3c0 4.6-1.7 6-1.7 6h14s-1.7-1.4-1.7-6A5.3 5.3 0 0 0 12 4.4z"/>' +
      '<path d="M10.5 19.1a1.8 1.8 0 0 0 3 0"/></svg>';
  }
  /* شريط المتابعة: واحد في الرئيسية وآخر في كل صفحة تطبيق، نفس الشكل */
  function followBand(cls) {
    return '<a class="follow' + (cls ? " " + cls : "") + '" href="' + CHANNEL.url +
      '" target="_blank" rel="noopener">' +
        '<span class="follow-ic">' + bellSvg() + "</span>" +
        '<span class="follow-txt"><b>قناة ' + esc(CHANNEL.name) + "</b>" +
          "<span>تابع القناة على واتساب</span></span>" +
        '<span class="follow-go">متابعة</span>' +
      "</a>";
  }

  function fmtSize(bytes) {
    if (!bytes) return "—";
    if (bytes < 1048576) return Math.max(1, Math.round(bytes / 1024)) + " KB";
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

  /* ---------- عدّاد التحميل ---------- */
  var COMMIT_URL = "https://firestore.googleapis.com/v1/projects/" + cfg.projectId +
    "/databases/(default)/documents:commit?key=" + encodeURIComponent(cfg.apiKey);

  function byId(id) {
    for (var i = 0; i < apps.length; i++) if (apps[i].id === id) return apps[i];
    return null;
  }
  /* يكتب الرقم الجديد في كل مكان يظهر فيه عدّاد هذا التطبيق */
  function paintCounts(id) {
    var app = byId(id);
    if (!app) return;
    var n = Math.max(0, Math.round(Number(app.downloads) || 0));
    var i, els = document.querySelectorAll('[data-count="' + id + '"]');
    for (i = 0; i < els.length; i++) {
      els[i].textContent = fmtCount(n);
      flash(els[i]);
    }
    els = document.querySelectorAll('[data-count-n="' + id + '"]');
    for (i = 0; i < els.length; i++) {
      els[i].textContent = String(n);
      flash(els[i]);
    }
  }
  function flash(el) {
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
    setTimeout(function () { el.classList.remove("flash"); }, 700);
  }
  /* يقرأ الأعداد من قاعدة البيانات ويحدّثها في الصفحة بدون إعادة رسم،
     حتى لا يضيع تعليق نصف مكتوب. */
  function refreshCounts() {
    return fetchApps().then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var app = byId(list[i].id);
        if (app && app.downloads !== list[i].downloads) {
          app.downloads = list[i].downloads;
          paintCounts(app.id);
        }
      }
    }).catch(function () {});
  }
  function sendBump(id) {
    return fetch(COMMIT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        writes: [{
          transform: {
            document: "projects/" + cfg.projectId + "/databases/(default)/documents/" + COLL + "/" + id,
            fieldTransforms: [{ fieldPath: "downloads", increment: { integerValue: "1" } }]
          }
        }]
      }),
      keepalive: true
    });
  }
  /* العدّاد ما كيحسبش الضغطة: نتأكد أولاً أن الملف كاين فعلاً (طلب Range
     صغير على رابط الـAPK)، وإلا نرفضو ونگولو للمستخدم. */
  function apkLooksReal(url) {
    var accept = function (r) {
      if (r.status !== 200 && r.status !== 206) throw new Error("status " + r.status);
      var ct = String(r.headers.get("content-type") || "").toLowerCase();
      /* صفحة خطأ HTML ماشي ملف: نرفضو */
      if (ct.indexOf("text/html") !== -1) throw new Error("html");
      return { status: r.status, type: ct };
    };
    var drop = function (r) {
      try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) {}
    };
    return fetch(url, { method: "GET", headers: { Range: "bytes=0-1" }, cache: "no-store", redirect: "follow" })
      .then(function (r) { var o = accept(r); drop(r); return o; })
      .catch(function () {
        /* بعض الوسطاء كيرفضو Range: HEAD طلب بسيط وكافي */
        return fetch(url, { method: "HEAD", cache: "no-store", redirect: "follow" }).then(accept);
      });
  }
  function dlToast(msg) {
    var el = document.getElementById("dlToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "dlToast";
      el.className = "cmt-err";
      el.setAttribute("dir", "rtl");
      el.setAttribute("role", "alert");
      el.style.cssText = "position:fixed;left:12px;right:12px;bottom:16px;z-index:60;text-align:center;" +
        "background:#2a1416;border:1px solid #6b3237;border-radius:12px;padding:10px 14px;font-size:13px;color:#ffc9c9;" +
        "box-shadow:0 6px 24px rgba(0,0,0,.45)";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.hidden = true; }, 4500);
  }
  /* التحميل الحقيقي كيتسلم للمتصفح من بعد ما نتأكد من الملف */
  function handOff(url) {
    var a = document.createElement("a");
    a.href = url;
    a.setAttribute("download", "");
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
  }
  var dlBusy = {};
  var dlLast = {};
  function startDownload(anchor) {
    var id = anchor.getAttribute("data-app");
    var url = anchor.getAttribute("href");
    if (!id || !url || url === "#") return;
    if (dlBusy[id]) return;
    /* ضغطتان بسرعة على نفس الزر: التحميل كيمشي، والعدّاد كيزيد مرة وحدة */
    var now = Date.now();
    var dup = dlLast[id] && now - dlLast[id] < 2500;
    dlLast[id] = now;
    dlBusy[id] = true;
    anchor.style.opacity = ".65";
    apkLooksReal(url).then(function () {
      dlBusy[id] = false;
      anchor.style.opacity = "";
      handOff(url);
      if (!dup) bumpDownload(id);
    }).catch(function () {
      dlBusy[id] = false;
      anchor.style.opacity = "";
      dlToast("تعذّر بدء التحميل. تحقّق من اتصالك وحاول مرة أخرى.");
    });
  }
  /* الزيادة كتوقع غير من بعد ما يبدا التحميل الحقيقي، وكتتصحح من الخادم */
  function bumpDownload(id) {
    if (!id) return;
    var app = byId(id);
    var before = app ? Number(app.downloads) || 0 : 0;
    if (app) { app.downloads = before + 1; paintCounts(id); }
    var p;
    try { p = sendBump(id); } catch (e) { p = null; }
    if (!p) { if (app) setTimeout(refreshCounts, 1200); return; }
    p.then(function (r) {
      if (r && r.ok) refreshCounts();
      else { if (app) { app.downloads = before; paintCounts(id); } }
    }).catch(function () {
      /* الطلب انقطع: الرقم قد يكون وصل أو لا، فنسأل الخادم بعد قليل */
      setTimeout(refreshCounts, 1500);
    });
  }
  function fmtCount(n) {
    var v = Number(n);
    return (isFinite(v) && v > 0 ? Math.round(v) : 0) + " تحميل";
  }

  /* ---------- التقييم والتعليقات ---------- */
  var DOCS = "https://firestore.googleapis.com/v1/projects/" + cfg.projectId +
    "/databases/(default)/documents";
  var PARENT = "projects/" + cfg.projectId + "/databases/(default)/documents/" + COLL + "/";

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  /* صيغة العدد العربية: 1 و2 بلا رقم، 3-10 جمع قلة، 11+ تمييز مفرد */
  function arCount(n, one, two, few, many) {
    n = Number(n) || 0;
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return n + " " + few;
    return n + " " + many;
  }
  function ago(iso) {
    var t = Date.parse(iso || "");
    if (!t) return "";
    var s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 60) return "الآن";
    var m = Math.round(s / 60);
    if (m < 60) return "قبل " + arCount(m, "دقيقة", "دقيقتين", "دقائق", "دقيقة");
    var h = Math.round(m / 60);
    if (h < 24) return "قبل " + arCount(h, "ساعة", "ساعتين", "ساعات", "ساعة");
    var d = Math.round(h / 24);
    if (d < 30) return "قبل " + arCount(d, "يوم", "يومين", "أيام", "يوماً");
    return fmtDate(iso);
  }
  function starsRow(n) {
    var out = "";
    for (var i = 1; i <= 5; i++) out += '<span class="star' + (i <= n ? " on" : "") + '">' + svg("star") + "</span>";
    return out;
  }
  function rateBlock(a) {
    var mine = 0;
    try { mine = Number(localStorage.getItem("osaid-rate-" + a.id)) || 0; } catch (e) {}
    var btns = "";
    for (var i = 1; i <= 5; i++) {
      btns += '<button type="button" class="starbtn' + (mine && i <= mine ? " on" : "") + '" data-v="' + i +
        '" aria-label="' + i + ' من 5">' + svg("star") + "</button>";
    }
    return '<section class="rate" id="rateBox" data-app="' + esc(a.id) + '">' +
      '<div class="rate-top">' +
        '<div class="rate-score"><b id="rateAvg">—</b><div class="rate-stars" id="rateStars">' + starsRow(0) + "</div></div>" +
        '<div class="rate-n" id="rateN"></div>' +
      "</div>" +
      '<div class="rate-mine">' +
        '<span class="rate-lbl">قيّم التطبيق</span>' +
        '<div class="rate-tap' + (mine ? " done" : "") + '" id="rateTap">' + btns + "</div>" +
      "</div>" +
      '<p class="rate-note" id="rateNote" hidden></p>' +
    "</section>";
  }
  function commentsBlock(a) {
    return '<section class="cmts" id="cmtBox" data-app="' + esc(a.id) + '">' +
      '<h3>التعليقات <span id="cmtN"></span></h3>' +
      '<ul class="cmt-list" id="cmtList"><li class="cmt empty">جارٍ التحميل…</li></ul>' +
      '<form class="cmt-form" id="cmtForm">' +
        '<input id="cmtName" maxlength="40" placeholder="اسمك (اختياري)" autocomplete="nickname">' +
        '<textarea id="cmtText" maxlength="300" rows="3" placeholder="اكتب تعليقك"></textarea>' +
        '<div class="cmt-foot"><span class="cmt-left" id="cmtLeft">0/300</span>' +
          '<button type="submit" class="cmt-send" id="cmtSend">نشر</button></div>' +
        '<p class="cmt-err" id="cmtErr" hidden></p>' +
      "</form>" +
    "</section>";
  }

  function paintRating(avg, n) {
    var avgEl = document.getElementById("rateAvg");
    var nEl = document.getElementById("rateN");
    var stEl = document.getElementById("rateStars");
    if (!avgEl || !nEl || !stEl) return;
    if (n > 0) {
      avgEl.textContent = avg.toFixed(1);
      nEl.textContent = arCount(n, "تقييم واحد", "تقييمان", "تقييمات", "تقييماً");
      stEl.innerHTML = starsRow(Math.round(avg));
    } else {
      avgEl.textContent = "—";
      nEl.textContent = "لا توجد تقييمات بعد";
      stEl.innerHTML = starsRow(0);
    }
  }
  /* المتوسط والعدد: نحاول استعلام التجميع، وإن رفضته القواعد نقرأ
     التقييمات ونحسب المتوسط في الصفحة. */
  function loadRating(appId) {
    var body = {
      structuredAggregationQuery: {
        structuredQuery: { from: [{ collectionId: "ratings" }] },
        aggregations: [
          { count: {}, alias: "n" },
          { avg: { field: { fieldPath: "stars" } }, alias: "avg" }
        ]
      },
      parent: PARENT + appId
    };
    return fetch(DOCS + ":runAggregationQuery?key=" + encodeURIComponent(cfg.apiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store"
    }).then(function (r) {
      if (!r.ok) throw new Error("agg");
      return r.json();
    }).then(function (j) {
      if (!j || !j[0] || !j[0].result) throw new Error("agg-empty");
      var f = j[0].result.aggregateFields || {};
      var n = f.n ? Number(f.n.integerValue || f.n.doubleValue || 0) : 0;
      var avg = f.avg ? Number(f.avg.doubleValue || f.avg.integerValue || 0) : 0;
      var box = document.getElementById("rateBox");
      if (box && box.getAttribute("data-app") === appId) paintRating(avg, n);
    }).catch(function () {
      return loadRatingByList(appId);
    });
  }
  function loadRatingByList(appId) {
    return fetch(DOCS + "/" + COLL + "/" + encodeURIComponent(appId) + "/ratings?pageSize=500&key=" +
        encodeURIComponent(cfg.apiKey), { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("list");
        return r.json();
      }).then(function (j) {
        var docs = j.documents || [];
        var n = 0, sum = 0;
        for (var i = 0; i < docs.length; i++) {
          var st = docs[i].fields && docs[i].fields.stars;
          var v = st ? Number(st.integerValue || st.doubleValue || 0) : 0;
          if (v >= 1 && v <= 5) { n++; sum += v; }
        }
        var box = document.getElementById("rateBox");
        if (box && box.getAttribute("data-app") === appId) paintRating(n ? sum / n : 0, n);
      }).catch(function () {
        var box1 = document.getElementById("rateBox");
        if (box1) box1.hidden = true;
      });
  }

  function paintComments(items) {
    var list = document.getElementById("cmtList");
    var nEl = document.getElementById("cmtN");
    if (nEl) nEl.textContent = items.length ? "(" + items.length + ")" : "";
    if (!list) return;
    if (!items.length) {
      list.innerHTML = '<li class="cmt empty">لا توجد تعليقات بعد. كن أول من يعلّق.</li>';
      return;
    }
    list.innerHTML = items.slice(0, 20).map(function (c) {
      var nm = String(c.name || "").trim() || "زائر";
      return '<li class="cmt"><div class="cmt-top"><b dir="auto">' + esc(nm) + "</b>" +
        "<span>" + esc(ago(c.createTime)) + "</span></div>" +
        '<p dir="auto">' + esc(c.text) + "</p></li>";
    }).join("");
  }
  function loadComments(appId) {
    return fetch(DOCS + "/" + COLL + "/" + encodeURIComponent(appId) + "/comments?pageSize=50&key=" + encodeURIComponent(cfg.apiKey), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("read"); return r.json(); })
      .then(function (j) {
        var items = (j.documents || []).map(function (d) {
          var f = d.fields || {};
          return {
            name: f.name ? (f.name.stringValue || "") : "",
            text: f.text ? (f.text.stringValue || "") : "",
            createTime: d.createTime || ""
          };
        }).sort(function (x, y) { return String(y.createTime).localeCompare(String(x.createTime)); });
        paintComments(items);
      }).catch(function () {
        var box = document.getElementById("cmtBox");
        if (box) box.hidden = true;
      });
  }
  function loadSocial(a) {
    loadRating(a.id);
    loadComments(a.id);
  }
  function sendRating(appId, stars) {
    return fetch(DOCS + "/" + COLL + "/" + encodeURIComponent(appId) + "/ratings?documentId=" +
      encodeURIComponent(newId()) + "&key=" + encodeURIComponent(cfg.apiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { stars: { integerValue: String(stars) } } })
    });
  }
  function sendComment(appId, name, text) {
    return fetch(DOCS + "/" + COLL + "/" + encodeURIComponent(appId) + "/comments?documentId=" +
      encodeURIComponent(newId()) + "&key=" + encodeURIComponent(cfg.apiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { name: { stringValue: name }, text: { stringValue: text } } })
    });
  }

  function wireSocial(a) {
    var tap = document.getElementById("rateTap");
    var note = document.getElementById("rateNote");
    if (tap) {
      tap.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest(".starbtn") : null;
        if (!b || tap.classList.contains("done")) return;
        var v = Number(b.getAttribute("data-v"));
        sendRating(a.id, v).then(function (r) {
          if (r && r.ok) {
            try { localStorage.setItem("osaid-rate-" + a.id, String(v)); } catch (err) {}
            tap.classList.add("done");
            var btns = tap.querySelectorAll(".starbtn");
            for (var i = 0; i < btns.length; i++) btns[i].classList.toggle("on", i < v);
            if (note) { note.textContent = "شكراً، سجّلنا تقييمك."; note.hidden = false; }
            loadRating(a.id);
          } else if (note) {
            note.textContent = "تعذّر إرسال التقييم. أعد المحاولة.";
            note.hidden = false;
          }
        }).catch(function () {
          if (note) { note.textContent = "تعذّر إرسال التقييم. تحقّق من الاتصال."; note.hidden = false; }
        });
      });
    }
    var form = document.getElementById("cmtForm");
    if (form) {
      var ta = document.getElementById("cmtText");
      var left = document.getElementById("cmtLeft");
      if (ta) ta.addEventListener("input", function () { left.textContent = ta.value.length + "/300"; });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var err = document.getElementById("cmtErr");
        var send = document.getElementById("cmtSend");
        var text = ta.value.trim();
        var name = (document.getElementById("cmtName").value || "").trim().slice(0, 40);
        if (text.length < 2) {
          err.textContent = "اكتب تعليقاً أولاً.";
          err.hidden = false;
          return;
        }
        err.hidden = true;
        send.disabled = true;
        send.textContent = "…";
        sendComment(a.id, name, text.slice(0, 300)).then(function (r) {
          send.disabled = false;
          send.textContent = "نشر";
          if (r && r.ok) {
            ta.value = "";
            left.textContent = "0/300";
            loadComments(a.id);
          } else {
            err.textContent = "تعذّر نشر التعليق. أعد المحاولة.";
            err.hidden = false;
          }
        }).catch(function () {
          send.disabled = false;
          send.textContent = "نشر";
          err.textContent = "تعذّر النشر. تحقّق من الاتصال.";
          err.hidden = false;
        });
      });
    }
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
        '<p class="meta"><span dir="ltr">' + esc(fmtSize(a.sizeBytes)) + " · v" + esc(a.version) + "</span>" +
          '<span class="dot">·</span><span class="dlc" data-count="' + esc(a.id) + '">' + esc(fmtCount(a.downloads)) + "</span></p>" +
        '<a class="dl" data-app="' + esc(a.id) + '" href="' + esc(a.apkUrl || "#") + '"' + (a.apkUrl ? " download" : "") + ' aria-label="تحميل ' + esc(a.name) + '">' +
          svg("dl") + "تحميل</a>" +
      "</article>";
  }

  function listView() {
    if (!apps.length) {
      return followBand() + '<div class="state"><p class="state-title">لا توجد تطبيقات بعد</p>' +
        '<p class="state-sub">ستظهر هنا التطبيقات التي ينشرها صاحب المتجر.</p></div>';
    }
    return followBand() +
      '<a class="share" href="#/upload"><b>عندك تطبيق؟</b><span>شاركو مع الناس فـ المتجر</span></a>' +
      '<div class="sec"><h2>التطبيقات</h2><span>' + apps.length + " تطبيقات</span></div>" +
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
        "<li><b data-count-n=\"" + esc(a.id) + "\">" + esc(String(Math.max(0, Math.round(Number(a.downloads) || 0)))) + "</b><span>تحميل</span></li>" +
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
      '<a class="dl-big" data-app="' + esc(a.id) + '" href="' + esc(a.apkUrl || "#") + '"' + (a.apkUrl ? " download" : "") + ">" + svg("dl") +
        "<span>تحميل</span><span class=\"sz\" dir=\"ltr\">" + esc(fmtSize(a.sizeBytes)) + "</span></a>" +
      followBand("on-app") +
      shots(a) +
      '<h3>الوصف</h3><p class="body" dir="auto">' + esc(a.description) + "</p>" +
      news +
      rateBlock(a) +
      commentsBlock(a);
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


  /* ---------- مشاركة تطبيق: رفع من التيليفون ---------- */
  /* إعدادات التخزين كتجي من firebase-config.js (window.STORE_UPLOAD).
     بلا إعدادات، الصفحة كتبان ولكن الرفع كيقول ما تفعّلش. */
  var UP = window.STORE_UPLOAD || null;
  var upPicked = { apk: null, icon: null };
  var UP_MAX_APK = 50 * 1048576;
  var UP_WARN_APK = 20 * 1048576;
  var UP_MAX_ICON = 2 * 1048576;

  function upBase() { return String((UP && UP.url) || "").replace(/\/+$/, ""); }

  function uploadView() {
    return '<a class="back" href="#/">' + svg("back") + "رجوع</a>" +
      '<div class="sec"><h2>شارك تطبيقك</h2><span>دقيقة وحدة</span></div>' +
      '<p class="up-lead">اختار ملف التطبيق من التيليفون، زيد صورة الغلاف وسمّيه. كنشوفوه قبل ما يبان فـ المتجر.</p>' +
      '<form id="upForm" class="up-form" novalidate>' +
        '<button type="button" class="up-pick" id="pickApk">' +
          '<span class="up-ic">' + svg("dl") + "</span>" +
          "<b>ملف التطبيق</b><small id=" + '"apkName"' + ">.apk · حتى 50 MB</small>" +
        "</button>" +
        '<input type="file" id="fApk" accept=".apk,application/vnd.android.package-archive" hidden>' +
        '<button type="button" class="up-pick" id="pickIcon">' +
          '<span class="up-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4.5 17.5 9.5 13l3.5 3 2.5-2 4 4"/></svg></span>' +
          "<b>صورة الغلاف</b><small id=" + '"iconName"' + ">PNG ولا JPG · حتى 2 MB</small>" +
        "</button>" +
        '<input type="file" id="fIcon" accept="image/*" hidden>' +
        '<label class="up-field"><span>اسم التطبيق</span>' +
          '<input id="upName" maxlength="40" placeholder="مثال: آلة حاسبة" autocomplete="off"></label>' +
        '<label class="up-field"><span>سطر واحد عليه</span>' +
          '<input id="upTag" maxlength="90" placeholder="شنو كيدير التطبيق؟" autocomplete="off"></label>' +
        '<label class="up-field"><span>وصف (اختياري)</span>' +
          '<textarea id="upDesc" maxlength="600" rows="3" placeholder="تفاصيل أكثر، بجملة ولا جوج"></textarea></label>' +
        '<input type="text" id="upWeb" class="up-hp" tabindex="-1" autocomplete="off" aria-hidden="true">' +
        '<button type="submit" class="dl-big up-send" id="upSend"><span>رفع التطبيق</span></button>' +
        '<div class="up-bar" id="upBar" hidden><i id="upBarFill"></i></div>' +
        '<p class="up-msg" id="upMsg" hidden></p>' +
      "</form>";
  }

  function upMsg(text, ok) {
    var el = document.getElementById("upMsg");
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    el.className = "up-msg" + (ok ? " ok" : " bad");
  }
  function upProgress(pct) {
    var bar = document.getElementById("upBar"), fill = document.getElementById("upBarFill");
    if (!bar || !fill) return;
    bar.hidden = false;
    fill.style.width = Math.max(0, Math.min(100, pct)) + "%";
  }
  function fmtMB(n) { return (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + " MB"; }

  /* أول 4 بايت من الملف: ZIP كيبدا بـPK، وأي حاجة أخرى ماشي APK */
  function looksLikeApk(file) {
    return file.slice(0, 4).arrayBuffer().then(function (b) {
      var u = new Uint8Array(b);
      return u.length === 4 && u[0] === 0x50 && u[1] === 0x4b &&
        ((u[2] === 0x03 && u[3] === 0x04) || (u[2] === 0x05 && u[3] === 0x06));
    });
  }
  function sha256Hex(file) {
    if (!window.crypto || !crypto.subtle) return Promise.resolve("");
    return file.arrayBuffer().then(function (buf) {
      return crypto.subtle.digest("SHA-256", buf);
    }).then(function (h) {
      var out = "", v = new Uint8Array(h);
      for (var i = 0; i < v.length; i++) out += ("0" + v[i].toString(16)).slice(-2);
      return out;
    }).catch(function () { return ""; });
  }
  /* رفع واحد إلى التخزين، مع نسبة التقدم */
  function upPut(path, blob, type, onProgress) {
    return new Promise(function (res, rej) {
      if (!UP || !UP.url || !UP.key || !UP.bucket) return rej(new Error("no-storage"));
      var x = new XMLHttpRequest();
      x.open("POST", upBase() + "/storage/v1/object/" + UP.bucket + "/" + path);
      x.setRequestHeader("Authorization", "Bearer " + UP.key);
      x.setRequestHeader("apikey", UP.key);
      x.setRequestHeader("x-upsert", "false");
      x.setRequestHeader("content-type", type || "application/octet-stream");
      if (x.upload) x.upload.onprogress = function (e) {
        if (e.lengthComputable && onProgress) onProgress(e.loaded, e.total);
      };
      x.onload = function () {
        if (x.status >= 200 && x.status < 300) res(upBase() + "/storage/v1/object/public/" + UP.bucket + "/" + path);
        else rej(new Error("http-" + x.status));
      };
      x.onerror = function () { rej(new Error("network")); };
      x.send(blob);
    });
  }
  /* صورة الغلاف: نكبرها لـ900px ونصغّرها JPEG قبل الرفع */
  function shrinkImage(file, maxSide, quality) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight;
        var k = Math.min(1, maxSide / Math.max(w, h));
        var c = document.createElement("canvas");
        c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? res(b) : rej(new Error("image")); }, "image/jpeg", quality || 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("image")); };
      img.src = url;
    });
  }
  function upSlug(text) {
    return String(text || "app").toLowerCase().replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "").slice(0, 40) || "app";
  }
  function submitSubmission(rec) {
    var url = "https://firestore.googleapis.com/v1/projects/" + cfg.projectId +
      "/databases/(default)/documents/submissions?key=" + encodeURIComponent(cfg.apiKey);
    var f = {
      name: { stringValue: rec.name },
      tagline: { stringValue: rec.tagline },
      description: { stringValue: rec.description },
      sizeBytes: { integerValue: String(rec.sizeBytes) },
      apkUrl: { stringValue: rec.apkUrl },
      apkPath: { stringValue: rec.apkPath },
      iconUrl: { stringValue: rec.iconUrl },
      iconPath: { stringValue: rec.iconPath },
      sha256: { stringValue: rec.sha256 },
      status: { stringValue: "pending" },
      createdAt: { stringValue: new Date().toISOString() }
    };
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: f })
    }).then(function (r) {
      if (!r.ok) throw new Error("http-" + r.status);
      return r.json();
    });
  }

  function wireUpload() {
    var fApk = document.getElementById("fApk"), fIcon = document.getElementById("fIcon");
    var btnApk = document.getElementById("pickApk"), btnIcon = document.getElementById("pickIcon");
    if (!fApk || !btnApk) return;
    btnApk.addEventListener("click", function () { fApk.click(); });
    btnIcon.addEventListener("click", function () { fIcon.click(); });
    fApk.addEventListener("change", function () {
      var f = fApk.files && fApk.files[0];
      if (!f) return;
      var label = document.getElementById("apkName");
      if (!/\.apk$/i.test(f.name)) { upPicked.apk = null; label.textContent = "خاصو يكون ملف .apk"; return; }
      if (f.size > UP_MAX_APK) { upPicked.apk = null; label.textContent = "كبير بزاف · " + fmtMB(f.size); return; }
      looksLikeApk(f).then(function (ok) {
        if (!ok) { upPicked.apk = null; label.textContent = "هاد الملف ماشي APK صحيح"; return; }
        upPicked.apk = f;
        label.textContent = f.name + " · " + fmtMB(f.size) + (f.size > UP_WARN_APK ? " · بيانات كثيرة" : "");
        if (f.size > UP_WARN_APK) upMsg("الملف " + fmtMB(f.size) + ". إلا كنتي ماشي فـ wifi، الرفع غادي ياخد من البيانات ديالك.", true);
        else { var m = document.getElementById("upMsg"); if (m) m.hidden = true; }
      });
    });
    fIcon.addEventListener("change", function () {
      var f = fIcon.files && fIcon.files[0];
      var label = document.getElementById("iconName");
      if (!f) return;
      if (f.size > UP_MAX_ICON) { upPicked.icon = null; label.textContent = "الصورة كبيرة · حتى 2 MB"; return; }
      upPicked.icon = f;
      label.textContent = f.name;
    });

    var form = document.getElementById("upForm");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = (document.getElementById("upName").value || "").trim();
      var tag = (document.getElementById("upTag").value || "").trim();
      var desc = (document.getElementById("upDesc").value || "").trim();
      /* فخ السبام: إلا تعمّر، ما كنصيفطو والو وكنبينو نفس رسالة النجاح */
      if ((document.getElementById("upWeb").value || "").trim()) {
        upMsg("توصّل الطلب. غادي يبان فـ المتجر من بعد المراجعة.", true);
        return;
      }
      if (!upPicked.apk) return upMsg("اختار ملف التطبيق (APK) الأول.", false);
      if (name.length < 2) return upMsg("سمّي التطبيق.", false);
      if (tag.length < 10) return upMsg("كتب سطر واحد على التطبيق (10 حروف على الأقل).", false);
      if (!UP) return upMsg("الرفع مازال ما تفعّلش. عاود من بعد شوية.", false);

      var send = document.getElementById("upSend");
      send.disabled = true;
      var stamp = Date.now().toString(36);
      var slug = upSlug(name);
      var iconPromise = upPicked.icon
        ? shrinkImage(upPicked.icon, 900, 0.86).then(function (blob) {
            return upPut("icons/" + slug + "-" + stamp + ".jpg", blob, "image/jpeg").catch(function () { return ""; });
          })
        : Promise.resolve("");

      upMsg("كنحسبو الملف…", true);
      Promise.all([sha256Hex(upPicked.apk), iconPromise]).then(function (out) {
        var sha = out[0], iconUrl = out[1] || "";
        upMsg("كنرفعو التطبيق… 0%", true);
        return upPut("apks/" + slug + "-" + stamp + ".apk", upPicked.apk,
          "application/vnd.android.package-archive",
          function (loaded, total) {
            upProgress((loaded / total) * 100);
            upMsg("كنرفعو التطبيق… " + Math.round((loaded / total) * 100) + "% · " + fmtMB(loaded), true);
          }).then(function (apkUrl) {
            return { sha: sha, iconUrl: iconUrl, apkUrl: apkUrl };
          });
      }).then(function (r) {
        upMsg("كنسجلو الطلب…", true);
        return submitSubmission({
          name: name, tagline: tag, description: desc,
          sizeBytes: upPicked.apk.size,
          apkUrl: r.apkUrl, apkPath: r.apkUrl.split("/public/" + UP.bucket + "/")[1] || "",
          iconUrl: r.iconUrl, iconPath: r.iconUrl ? (r.iconUrl.split("/public/" + UP.bucket + "/")[1] || "") : "",
          sha256: r.sha
        });
      }).then(function () {
        upProgress(100);
        send.disabled = false;
        form.reset();
        upPicked = { apk: null, icon: null };
        document.getElementById("apkName").textContent = ".apk · حتى 50 MB";
        document.getElementById("iconName").textContent = "PNG ولا JPG · حتى 2 MB";
        upMsg("توصّل الطلب 🖤 غادي يبان فـ المتجر من بعد ما نراجعوه.", true);
      }).catch(function (err) {
        send.disabled = false;
        var code = String((err && err.message) || err);
        upMsg(code === "network" ? "ما وصلش الاتصال. تحقّق من الإنترنت وعاود."
          : code.indexOf("http-413") === 0 ? "الملف كبير على التخزين."
          : code === "no-storage" ? "الرفع مازال ما تفعّلش."
          : "ما قدرناش نرفعو. عاود من بعد شوية.", false);
      });
    });
  }

  function render() {
    if (location.hash === "#/upload") {
      view.innerHTML = uploadView();
      wireUpload();
      return;
    }
    var m = location.hash.match(/^#\/app\/([\w-]+)$/);
    var a = m && apps.filter(function (x) { return x.id === m[1]; })[0];
    if (m && !a && !apps.length) { view.innerHTML = skeleton(); return; }
    if (m && !a) { location.hash = "#/"; return; }
    view.innerHTML = a ? detailView(a) : listView();
    if (a) { wireSocial(a); loadSocial(a); }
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

  /* زر التحميل: نوقفو الفتح المباشر، نتأكدو من الملف، من بعد نسلّمو
     التحميل للمتصفح ونزيدو العدّاد. النقر بمفتاح ولا بيمين كيتخلى عليه. */
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[data-app]") : null;
    if (!a || e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (e.button && e.button !== 0)) return;
    var href = a.getAttribute("href");
    if (!href || href === "#") return;
    e.preventDefault();
    startDownload(a);
  });
  window.addEventListener("hashchange", function () { render(); refreshCounts(); });
  /* العودة إلى الصفحة من التحميل أو من خلفية الهاتف: نقرأ الأعداد من جديد */
  var firstShow = true;
  window.addEventListener("pageshow", function (e) {
    if (e && e.persisted) { boot(); return; }
    if (firstShow) { firstShow = false; return; }
    refreshCounts();
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") refreshCounts();
  });
  boot();
})();
