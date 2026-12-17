/* إعدادات مشروع Firebase. هذه القيم علنية بطبيعتها (تويب ويب)، والحماية
   الحقيقية في قواعد Firestore: القراءة للمنشور فقط، والكتابة لحساب واحد. */
window.STORE_FB = {
  apiKey: "AIzaSyBRWP-KySWnAwwbYEelra76_doi-qgi2MM",
  authDomain: "osaid-store.firebaseapp.com",
  projectId: "osaid-store",
  storageBucket: "osaid-store.firebasestorage.app",
  messagingSenderId: "241452291041",
  appId: "1:241452291041:web:328616413570cc82c5b8a0"
};
window.STORE_COLLECTION = "apps";

/* مستودع الموقع على GitHub: الرفع من لوحة التحكم يكتب هنا مباشرة.
   الرمز (token) لا يوجد في هذا الملف: يُدخل مرة واحدة في لوحة التحكم
   ويُحفظ في متصفح صاحب المتجر وحده. */
window.STORE_GH = {
  owner: "osaidstore",
  repo: "osaidstore.github.io",
  branch: "main",
  pagesBase: "https://osaidstore.github.io",
  imgDir: "assets/uploads",
  apkDir: "apps",
  maxApkMB: 70
};

/* تخزين ملفات الناس (Supabase Storage): مشروع osaid-store-uploads.
   المفتاح هنا publishable، علني بطبيعته؛ الحماية في سياسات الـbucket. */
window.STORE_UPLOAD = {
  url: "https://jhtdbdiforishfcgllxt.supabase.co",
  key: "sb_publishable_BTVm_nFp1VnRe3Bl8GA0fg_0DxNcRhN",
  bucket: "submissions"
};
