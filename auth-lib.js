(function () {
  var A = window.STORE_AUTH || {};
  var mem = {};

  function read(k) {
    try { var v = localStorage.getItem(k); if (v !== null) return v; } catch (e) {}
    return mem[k] || null;
  }
  function write(k, v) {
    mem[k] = v;
    try { localStorage.setItem(k, v); } catch (e) {}
  }
  function sread(k) {
    try { return sessionStorage.getItem(k); } catch (e) { return mem["s:" + k] || null; }
  }
  function swrite(k, v) {
    mem["s:" + k] = v;
    try { sessionStorage.setItem(k, v); } catch (e) {}
  }
  function hex(buf) {
    var b = new Uint8Array(buf), s = "";
    for (var i = 0; i < b.length; i++) s += ("0" + b[i].toString(16)).slice(-2);
    return s;
  }
  function sha(text) {
    if (!(window.crypto && crypto.subtle && window.TextEncoder)) {
      return Promise.reject(new Error("no-crypto"));
    }
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(hex);
  }

  window.AUTH = {
    available: function () { return !!(window.crypto && crypto.subtle && window.TextEncoder); },
    check: function (pw) {
      return sha(pw).then(function (h) { return h === (read(A.key) || A.defaultHash); });
    },
    set: function (pw) {
      return sha(pw).then(function (h) { write(A.key, h); return true; });
    },
    unlocked: function () { return sread("osaid-admin-ok") === "1"; },
    unlock: function () { swrite("osaid-admin-ok", "1"); },
    lock: function () { swrite("osaid-admin-ok", ""); }
  };
})();
