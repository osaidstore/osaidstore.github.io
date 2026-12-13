/* ------------------------------------------------------------------
   سجل التطبيقات. كل تطبيق = كائن واحد، بنفس الشكل الذي سيكتبه
   المشرف لاحقاً وتُعيده قاعدة البيانات. لا ألوان ولا نصوص منسّقة
   ولا أي تفصيل عرض هنا: كل قرار عرض يُتخذ في app.js.
   screenshots: روابط الصور المرفوعة، وبلا صور = لا يُرسل أي طلب.
------------------------------------------------------------------ */
window.STORE = {
  store: {
    name: "OSAID Store",
    tagline: "متجري الشخصي للتطبيقات والألعاب"
  },
  apps: [
    {
      id: "rusty-city",
      name: "Rusty City",
      tagline: "سيارات في مدينة مفتوحة",
      description: "لعبة سيارات في مدينة مفتوحة، فيها طرق وشوارع ومهام. تعمل بدون اتصال بالإنترنت، ومصممة لتعمل بسلاسة على الهواتف الضعيفة.",
      whatsNew: ["مدينة جديدة", "تحسين الأداء", "إصلاح الأخطاء"],
      iconUrl: "",
      screenshots: [
        "assets/shots/rusty-city-1.png",
        "assets/shots/rusty-city-2.png",
        "assets/shots/rusty-city-3.png"
      ],
      apkUrl: "",
      version: "1.4",
      sizeBytes: 44040192,
      updatedAt: "2026-12-10",
      published: true,
      likes: 0,
      downloads: 0
    },
    {
      id: "car-ball",
      name: "Car Ball",
      tagline: "كرة قدم بالسيارات",
      description: "مباراة كرة قدم بالسيارات. لاعبان في الملعب، والفائز من يسجل أكثر من الآخر.",
      whatsNew: ["ملعب جديد", "تحكم أسهل"],
      iconUrl: "",
      screenshots: [],
      apkUrl: "",
      version: "2.0",
      sizeBytes: 29360128,
      updatedAt: "2026-11-28",
      published: true,
      likes: 0,
      downloads: 0
    },
    {
      id: "damah",
      name: "الضامة",
      tagline: "الضامة ضد الحاسوب",
      description: "لعبة الضامة على اللوحة الكلاسيكية. تلعب ضد الحاسوب بثلاثة مستويات، بدون إنترنت.",
      whatsNew: ["مستوى صعب جديد"],
      iconUrl: "",
      screenshots: [],
      apkUrl: "",
      version: "1.1",
      sizeBytes: 12582912,
      updatedAt: "2026-12-02",
      published: true,
      likes: 0,
      downloads: 0
    },
    {
      id: "pystudio",
      name: "PyStudio",
      tagline: "تعلم بايثون على الهاتف",
      description: "بيئة صغيرة لتعلم بايثون: دروس وتمارين وكتابة الكود مباشرة على الهاتف.",
      whatsNew: ["تمارين جديدة", "إصلاح شاشة التحميل"],
      iconUrl: "",
      screenshots: [],
      apkUrl: "",
      version: "2.2",
      sizeBytes: 27262976,
      updatedAt: "2026-12-06",
      published: true,
      likes: 0,
      downloads: 0
    },
    {
      id: "rusty-city-2",
      name: "Rusty City 2",
      tagline: "الجزء الثاني، قيد الإنجاز",
      description: "نسخة قيد العمل: مدينة أكبر وسيارات أكثر. لم يُبنَ ملف التطبيق بعد.",
      whatsNew: [],
      iconUrl: "",
      screenshots: [],
      apkUrl: "",
      version: "0.3",
      sizeBytes: 0,
      updatedAt: "2026-12-12",
      published: false,
      likes: 0,
      downloads: 0
    }
  ]
};
