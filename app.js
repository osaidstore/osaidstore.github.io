(function () {
  var S = window.STORE || { store: { name: "Store", tagline: "" }, apps: [] };
  var view = document.getElementById("view");

  document.title = S.store.name + " · التطبيقات والألعاب";
  document.getElementById("storeName").textContent = S.store.name;
  document.getElementById("storeTagline").textContent = S.store.tagline;

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function svg(id) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#g-' + id + '"/></svg>';
  }

  /* تنسيق فقط: السجل يخزّن أرقاماً وتواريخ، والعرض يحوّلها */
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

  /* أيقونة مؤقتة: حرف من الاسم، إلى أن يرفع المشرف iconUrl */
  function icon(a, big) {
    var cls = "icon" + (big ? " lg" : "");
    if (a.iconUrl) {
      return '<span class="' + cls + ' has-img"><img src="' + esc(a.iconUrl) + '" alt="" width="50" height="50" loading="lazy" decoding="async"></span>';
    }
    var h = 0, key = String(a.id || a.name || "");
    for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 360;
    var nm = String(a.name || "?").trim().replace(/^ال/, "");
    var letter = (nm.charAt(0) || "?").toUpperCase();
    return '<span class="' + cls + '" style="--a:hsl(' + h + ' 68% 54%);--b:hsl(' + ((h + 24) % 360) + ' 62% 26%)">' +
      '<span class="mono">' + esc(letter) + "</span></span>";
  }

  function card(a) {
    return '<article class="card">' +
        '<a class="card-main" href="#/app/' + esc(a.id) + '">' +
          icon(a) +
          '<h2 class="name" dir="auto">' + esc(a.name) + "</h2>" +
          '<p class="tag" dir="auto">' + esc(a.tagline) + "</p>" +
        "</a>" +
        '<p class="meta"><span dir="ltr">' + esc(fmtSize(a.sizeBytes)) + '</span><i>·</i><span dir="ltr">v' + esc(a.version) + "</span></p>" +
        '<a class="dl" href="' + esc(a.apkUrl || "#") + '" aria-label="تحميل ' + esc(a.name) + '">' + svg("dl") + "تحميل</a>" +
      "</article>";
  }

  function list() {
    var apps = (S.apps || []).filter(function (a) { return a.published !== false; });
    return '<div class="sec"><h2>التطبيقات</h2><span>' + apps.length + " تطبيقات</span></div>" +
      (apps.length
        ? '<div class="grid">' + apps.map(card).join("") + "</div>"
        : '<p class="body">لا توجد تطبيقات بعد.</p>');
  }

  /* شريط لقطات أفقي: يتمرّر بدل أن تُصغَّر الصور، وبلا صور لا يُرسم شيء */
  function shots(a) {
    var list = a.screenshots || [];
    if (!list.length) return "";
    return '<h3>لقطات من التطبيق</h3>' +
      '<div class="shots">' +
        list.map(function (src) {
          return '<img src="' + esc(src) + '" alt="لقطة من ' + esc(a.name) + '" loading="lazy" decoding="async">';
        }).join("") +
      "</div>";
  }

  function detail(a) {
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
      '<div class="hero">' + icon(a, true) +
        '<div><h2 class="hero-name" dir="auto">' + esc(a.name) + "</h2>" +
        '<p class="hero-tag" dir="auto">' + esc(a.tagline) + "</p></div></div>" +
      facts +
      '<a class="dl-big" href="' + esc(a.apkUrl || "#") + '">' + svg("dl") +
        '<span>تحميل</span><span class="sz" dir="ltr">' + esc(fmtSize(a.sizeBytes)) + "</span></a>" +
      shots(a) +
      '<h3>الوصف</h3><p class="body" dir="auto">' + esc(a.description) + "</p>" +
      news +
      '<p class="foot">صفحة تجريبية · التحميل غير مُفعّل بعد</p>';
  }

  function render() {
    var m = location.hash.match(/^#\/app\/([\w-]+)$/);
    var a = m && (S.apps || []).filter(function (x) { return x.id === m[1]; })[0];
    view.innerHTML = a ? detail(a) : list();
    window.scrollTo(0, 0);
  }

  window.addEventListener("hashchange", render);
  render();
})();
