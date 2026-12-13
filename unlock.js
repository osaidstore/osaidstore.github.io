/* الدخول الخفي: 15 ضغطة على كلمة OSAID في الترويسة تفتح لوحة التحكم.
   لا أثر بصري إطلاقاً: لا خط، لا عداد، لا تغيّر لون. الإحساس الوحيد
   اهتزازة قصيرة في اليد، غير مرئية لأي شخص آخر.
   العداد يرجع لصفر بعد 3.5 ثانية بلا ضغط، حتى لا تفتح يد عابرة شيئاً. */
(function () {
  var TAPS = 15, IDLE = 3500;
  var word = document.getElementById("storeName");
  if (!word) return;
  var count = 0, timer = null;

  function buzz(ms) {
    if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} }
  }

  word.addEventListener("click", function () {
    count++;
    clearTimeout(timer);
    timer = setTimeout(function () { count = 0; }, IDLE);
    buzz(count >= 12 ? 18 : 7);
    if (count >= TAPS) {
      count = 0;
      clearTimeout(timer);
      location.href = "admin.html";
    }
  });
})();
