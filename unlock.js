/* دخول لوحة التحكم: 15 ضغطة على كلمة OSAID في الترويسة، بلا أي زر ظاهر.
   لا أثر بصري إطلاقاً: لا خط، لا عداد، لا تغيّر لون. الإحساس الوحيد هو
   اهتزازة قصيرة في اليد، وهي غير مرئية لأي شخص آخر.
   العداد يرجع لصفر بعد 3.5 ثانية بلا ضغط، حتى لا تفتح يد عابرة شيئاً. */
(function () {
  var TAPS = 15, IDLE = 3500;
  var word = document.getElementById("storeName");
  var sheet = document.getElementById("unlockSheet");
  var form = document.getElementById("unlockForm");
  var pass = document.getElementById("u-pass");
  var err = document.getElementById("u-err");
  if (!word || !sheet || !form) return;

  var count = 0, timer = null;

  function reset() {
    count = 0;
    clearTimeout(timer);
  }
  function buzz(ms) {
    if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} }
  }

  word.addEventListener("click", function () {
    count++;
    clearTimeout(timer);
    timer = setTimeout(reset, IDLE);
    buzz(count >= 12 ? 18 : 7);
    if (count >= TAPS) { reset(); open(); }
  });

  function open() {
    var show = function () {
      sheet.hidden = false;
      document.body.classList.add("locked");
      err.hidden = true;
      pass.value = "";
      setTimeout(function () { try { pass.focus(); } catch (e) {} }, 140);
    };
    if (document.getElementById("admincss")) return show();
    var l = document.createElement("link");
    l.id = "admincss";
    l.rel = "stylesheet";
    l.href = "admin.css";
    l.onload = show;
    l.onerror = show;
    document.head.appendChild(l);
  }

  function close() {
    sheet.hidden = true;
    document.body.classList.remove("locked");
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!window.AUTH) { err.textContent = "التحقق غير متاح في هذا المتصفح."; err.hidden = false; return; }
    if (!AUTH.available()) { err.textContent = "التحقق يحتاج فتح الموقع عبر https."; err.hidden = false; return; }
    AUTH.check(pass.value).then(function (ok) {
      if (ok) { AUTH.unlock(); location.href = "admin.html"; }
      else {
        err.textContent = "كلمة السر غير صحيحة.";
        err.hidden = false;
        pass.value = "";
        form.classList.remove("shake");
        void form.offsetWidth;
        form.classList.add("shake");
        buzz(40);
      }
    }).catch(function () {
      err.textContent = "التحقق يحتاج فتح الموقع عبر https.";
      err.hidden = false;
    });
  });

  document.getElementById("u-cancel").addEventListener("click", close);
  sheet.addEventListener("click", function (e) {
    if (e.target.getAttribute("data-close")) close();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !sheet.hidden) close();
  });
})();
