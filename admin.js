(function () {
  var S = window.STORE || { store: { name: "Store" }, apps: [] };
  var view = document.getElementById("view");

  /* نسخة في الذاكرة: لا قاعدة بيانات بعد، فإعادة التحميل ترجع كل شيء */
  var apps = (S.apps || []).map(function (a) {
    var r = {};
    for (var k in a) r[k] = a[k];
    r.screenshots = (a.screenshots || []).slice();
    return r;
  });
  var state = { editing: null, iconUrl: "", shots: [], apk: null };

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
  function val(id) {
    var el = document.getElementById(id);
    return el ? el.value : "";
  }
  function fmtSize(bytes) {
    if (!bytes) return "—";
    var mb = bytes / 1048576;
    return (mb >= 10 ? Math.round(mb) : mb.toFixed(1)) + " MB";
  }
  function fmtFile(bytes) {
    if (!bytes) return "";
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(bytes >= 10485760 ? 0 : 1) + " MB";
    return Math.max(1, Math.round(bytes / 1024)) + " KB";
  }
  function iconEl(a, cls) {
    if (a.iconUrl) {
      return '<span class="icon ' + (cls || "") + ' has-img"><img src="' + esc(a.iconUrl) + '" alt=""></span>';
    }
    var h = 0, key = String(a.id || a.name || "");
    for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 360;
    var nm = String(a.name || "?").trim().replace(/^ال/, "");
    return '<span class="icon ' + (cls || "") + '" style="--a:hsl(' + h + ' 68% 54%);--b:hsl(' + ((h + 24) % 360) + ' 62% 26%)">' +
      '<span class="mono">' + esc((nm.charAt(0) || "?").toUpperCase()) + "</span></span>";
  }
  function slug(name) {
    return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") ||
      "app-" + Date.now().toString(36);
  }
  function shake(el) {
    el.classList.remove("shake");
    void el.offsetWidth;
    el.classList.add("shake");
  }

  /* ---------- بوابة كلمة السر ---------- */
  function gateView() {
    document.title = "الدخول · لوحة التحكم";
    view.className = "wrap admin";
    view.innerHTML =
      '<section class="login">' +
        '<span class="lockbig">' + svg("lock") + "</span>" +
        "<h2>الدخول إلى لوحة التحكم</h2>" +
        '<p class="lead">هذه الصفحة خاصة بك. المتجر الذي يراه الناس صفحة أخرى، ولا يدخل هنا إلا بكلمة السر.</p>' +
        '<form class="form" id="gateForm">' +
          '<label class="field"><span>كلمة السر</span>' +
            '<input id="g-pass" type="password" dir="ltr" autocomplete="current-password" placeholder="••••••••"></label>' +
          '<p class="sheet-err" id="g-err" hidden></p>' +
          '<button class="btn primary" type="submit">دخول</button>' +
        "</form>" +
        '<p class="hint center">نسخة تجريبية: التحقق يجري في المتصفح، وقاعدة البيانات ستحل محله لاحقاً.</p>' +
      "</section>";
  }

  /* ---------- قائمة التطبيقات ---------- */
  function row(a) {
    return '<a class="approw" href="#/edit/' + esc(a.id) + '">' +
        iconEl(a) +
        '<span class="approw-main">' +
          '<span class="approw-name" dir="auto">' + esc(a.name) + "</span>" +
          '<span class="approw-meta" dir="ltr">' + esc(fmtSize(a.sizeBytes)) + " · v" + esc(a.version || "—") + "</span>" +
        "</span>" +
        (a.published ? '<span class="pill ok">منشور</span>' : '<span class="pill draft">مسودة</span>') +
        svg("chev", "chev") +
      "</a>";
  }

  function listView() {
    document.title = "تطبيقاتك · لوحة التحكم";
    var pub = apps.filter(function (a) { return a.published; }).length;
    view.className = "wrap admin";
    view.innerHTML =
      '<a class="btn primary" href="#/new">' + svg("plus") + "إضافة تطبيق</a>" +
      '<div class="sec"><h2>تطبيقاتك</h2><span>' + pub + " منشور · " + (apps.length - pub) + " مسودة</span></div>" +
      '<div class="rows">' + apps.map(row).join("") + "</div>" +
      '<p class="hint">المسودات لا تظهر في المتجر. الزوار يرون المنشور فقط.</p>' +
      '<div class="sec"><h2>الإعدادات</h2></div>' +
      '<a class="settings-row" href="#/password"><span><b>تغيير كلمة السر</b><small>كلمة سر لوحة التحكم على هذا الجهاز</small></span>' + svg("chev") + "</a>" +
      '<a class="settings-row" href="#/logout"><span><b>خروج</b><small>يرجعك إلى المتجر</small></span>' + svg("chev") + "</a>";
  }

  /* ---------- تغيير كلمة السر ---------- */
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
      '<p class="hint">في هذه النسخة تُحفظ كلمة السر في متصفح هذا الجهاز وحده. عند وجود قاعدة بيانات تصير محفوظة في الحساب وتعمل من أي جهاز.</p>';
  }

  /* ---------- نموذج الإضافة والتعديل ---------- */
  function formView(a) {
    state.editing = a || null;
    state.iconUrl = (a && a.iconUrl) || "";
    state.shots = ((a && a.screenshots) || []).map(function (u) { return { url: u }; });
    state.apk = a && a.apkUrl ? { name: a.apkUrl, size: a.sizeBytes || 0 } : null;

    document.title = (a ? "تعديل " + a.name : "تطبيق جديد") + " · لوحة التحكم";
    view.className = "wrap admin";
    view.innerHTML =
      '<a class="back" href="#/apps">' + svg("chev") + "رجوع</a>" +
      '<h2 class="page-title">' + (a ? "تعديل التطبيق" : "تطبيق جديد") + "</h2>" +

      '<label class="picker" for="f-icon">' +
        '<span class="picker-tile" id="iconTile"></span>' +
        '<span class="picker-text"><b>الأيقونة</b><small>اضغط لاختيار صورة مربعة</small></span>' +
        '<input id="f-icon" type="file" accept="image/*" hidden>' +
      "</label>" +

      '<label class="field"><span>الاسم</span>' +
        '<input id="f-name" value="' + esc(a ? a.name : "") + '" placeholder="اسم التطبيق"></label>' +
      '<label class="field"><span>الوصف المختصر</span>' +
        '<input id="f-tagline" value="' + esc(a ? a.tagline : "") + '" placeholder="سطر واحد يظهر تحت الاسم"></label>' +

      '<div class="block">' +
        '<div class="block-head"><span>لقطات من التطبيق</span><small>تظهر في صفحة التطبيق</small></div>' +
        '<div class="thumbs" id="thumbs"></div>' +
        '<input id="f-shots" type="file" accept="image/*" multiple hidden>' +
      "</div>" +

      '<label class="field"><span>الوصف</span>' +
        '<textarea id="f-desc" placeholder="ماذا يفعل التطبيق">' + esc(a ? a.description : "") + "</textarea></label>" +
      '<label class="field"><span>الجديد في هذا الإصدار</span>' +
        '<textarea id="f-news" placeholder="سطر لكل تغيير">' + esc(((a && a.whatsNew) || []).join("\n")) + "</textarea></label>" +
      '<label class="field"><span>الإصدار</span>' +
        '<input id="f-version" dir="ltr" value="' + esc(a ? a.version : "") + '" placeholder="1.0"></label>' +

      '<div class="block">' +
        '<div class="block-head"><span>ملف التطبيق (APK)</span></div>' +
        '<label class="filecard" id="apkCard" for="f-apk">' +
          '<span class="filecard-icon">' + svg("file") + "</span>" +
          '<span class="filecard-text"><b id="apkName">اختيار ملف APK</b><small id="apkSub">ملف واحد بصيغة .apk</small></span>' +
          '<input id="f-apk" type="file" accept=".apk,application/vnd.android.package-archive" hidden>' +
        "</label>" +
      "</div>" +

      '<label class="switchrow">' +
        '<span><b>منشور في المتجر</b><small>أطفئه ليصبح مسودة لا يراها أحد</small></span>' +
        '<input id="f-published" class="switch" type="checkbox"' + (a && a.published ? " checked" : "") + ">" +
      "</label>" +

      '<p class="hint">الحفظ الآن مؤقت داخل الصفحة فقط، بدون قاعدة بيانات: إذا أعدت تحميل الصفحة يرجع كل شيء كما كان.</p>' +

      '<div class="savebar">' +
        '<button class="btn primary" type="button" data-act="save">حفظ</button>' +
        (a ? '<button class="btn danger" type="button" data-act="delete">حذف</button>' : "") +
      "</div>";

    paintIcon();
    paintShots();
    paintApk();
  }

  function paintIcon() {
    var tile = document.getElementById("iconTile");
    if (!tile) return;
    tile.innerHTML = state.iconUrl ? '<img src="' + esc(state.iconUrl) + '" alt="">' : svg("image");
  }
  function paintShots() {
    var box = document.getElementById("thumbs");
    if (!box) return;
    box.innerHTML = state.shots.map(function (s, i) {
      return '<span class="thumb"><img src="' + esc(s.url) + '" alt="">' +
        '<button type="button" class="thumb-x" data-act="removeShot" data-i="' + i + '" aria-label="حذف الصورة">' +
        svg("x") + "</button></span>";
    }).join("") +
      '<button type="button" class="addthumb" data-act="addShot">' + svg("plus") + "<small>صورة</small></button>";
  }
  function paintApk() {
    var card = document.getElementById("apkCard");
    if (!card) return;
    var name = document.getElementById("apkName");
    var sub = document.getElementById("apkSub");
    if (state.apk) {
      card.classList.add("filled");
      name.textContent = state.apk.name;
      sub.textContent = fmtFile(state.apk.size) + " · اضغط للتغيير";
    } else {
      card.classList.remove("filled");
      name.textContent = "اختيار ملف APK";
      sub.textContent = "ملف واحد بصيغة .apk";
    }
  }
  function addShots(files) {
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var dup = state.shots.some(function (s) {
        return s.file && s.file.name === f.name && s.file.size === f.size && s.file.lastModified === f.lastModified;
      });
      if (!dup) state.shots.push({ url: URL.createObjectURL(f), file: f });
    }
    paintShots();
  }

  function save() {
    var nameInput = document.getElementById("f-name");
    var name = nameInput.value.trim();
    var wrap = nameInput.closest(".field");
    if (!name) {
      wrap.classList.add("bad");
      nameInput.focus();
      return;
    }
    wrap.classList.remove("bad");
    var rec = {
      id: state.editing ? state.editing.id : slug(name),
      name: name,
      tagline: val("f-tagline").trim(),
      description: val("f-desc").trim(),
      whatsNew: val("f-news").split("\n").map(function (s) { return s.trim(); }).filter(Boolean),
      iconUrl: state.iconUrl,
      screenshots: state.shots.map(function (s) { return s.url; }),
      apkUrl: state.apk ? state.apk.name : "",
      version: val("f-version").trim() || "1.0",
      sizeBytes: state.apk ? state.apk.size : 0,
      updatedAt: new Date().toISOString().slice(0, 10),
      published: document.getElementById("f-published").checked,
      likes: state.editing ? state.editing.likes || 0 : 0,
      downloads: state.editing ? state.editing.downloads || 0 : 0
    };
    if (state.editing) {
      for (var i = 0; i < apps.length; i++) if (apps[i].id === rec.id) apps[i] = rec;
    } else {
      apps.unshift(rec);
    }
    location.hash = "#/apps";
  }

  function del() {
    var a = state.editing;
    if (!a) return;
    if (!confirm("حذف " + a.name + "؟")) return;
    apps = apps.filter(function (x) { return x.id !== a.id; });
    location.hash = "#/apps";
  }

  /* ---------- الأحداث ---------- */
  view.addEventListener("submit", function (e) {
    if (e.target.id === "gateForm") {
      e.preventDefault();
      var err = document.getElementById("g-err");
      var input = document.getElementById("g-pass");
      if (!window.AUTH || !AUTH.available()) {
        err.textContent = "التحقق يحتاج فتح الموقع عبر https.";
        err.hidden = false;
        return;
      }
      AUTH.check(input.value).then(function (ok) {
        if (ok) { AUTH.unlock(); route(); }
        else {
          err.textContent = "كلمة السر غير صحيحة.";
          err.hidden = false;
          input.value = "";
          shake(e.target);
        }
      });
    }
    if (e.target.id === "pwForm") {
      e.preventDefault();
      var pe = document.getElementById("p-err");
      var oldPw = document.getElementById("p-old").value;
      var n1 = document.getElementById("p-new").value;
      var n2 = document.getElementById("p-new2").value;
      var fail = function (msg) { pe.textContent = msg; pe.hidden = false; shake(e.target); };
      if (n1.length < 6) return fail("كلمة السر الجديدة قصيرة: 6 أحرف على الأقل.");
      if (n1 !== n2) return fail("الكلمتان الجديدتان غير متطابقتين.");
      AUTH.check(oldPw).then(function (ok) {
        if (!ok) return fail("كلمة السر الحالية غير صحيحة.");
        AUTH.set(n1).then(function () {
          view.innerHTML =
            '<a class="back" href="#/apps">' + svg("chev") + "رجوع</a>" +
            '<h2 class="page-title">كلمة السر</h2>' +
            '<div class="ok-note">' + svg("check") + "<span>تم تغيير كلمة السر على هذا الجهاز. استعملها في المرة القادمة.</span></div>" +
            '<p class="hint">محفوظة في متصفح هذا الجهاز فقط حتى تصير هناك قاعدة بيانات.</p>';
        });
      });
    }
  });

  view.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-act]") : null;
    if (!t) return;
    var act = t.getAttribute("data-act");
    if (act === "save") save();
    else if (act === "delete") del();
    else if (act === "addShot") document.getElementById("f-shots").click();
    else if (act === "removeShot") {
      state.shots.splice(Number(t.getAttribute("data-i")), 1);
      paintShots();
    }
  });

  view.addEventListener("change", function (e) {
    var el = e.target;
    if (el.id === "f-icon") {
      if (el.files && el.files[0]) {
        state.iconUrl = URL.createObjectURL(el.files[0]);
        paintIcon();
      }
    } else if (el.id === "f-shots") {
      if (el.files && el.files.length) addShots(el.files);
    } else if (el.id === "f-apk") {
      if (el.files && el.files[0]) {
        state.apk = { name: el.files[0].name, size: el.files[0].size };
        paintApk();
      }
    }
  });

  function route() {
    if (window.AUTH && !AUTH.unlocked()) return gateView();
    var h = location.hash.replace(/^#\/?/, "");
    if (h === "logout") { AUTH.lock(); location.href = "index.html"; return; }
    if (h === "password") return passwordView();
    if (h === "new") return formView(null);
    if (h.indexOf("edit/") === 0) {
      var id = h.slice(5);
      var a = apps.filter(function (x) { return x.id === id; })[0];
      if (a) return formView(a);
    }
    return listView();
  }

  window.addEventListener("hashchange", route);
  route();
})();
