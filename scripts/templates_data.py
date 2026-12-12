# Source for db/008: ready-made quote templates and contract templates, English and Arabic.
# Prices are left at 0: they come from Amir's price list when a document is created.

T_EN_COMMON = [
    "Prices exclude any third-party costs (domains, hosting, paid plugins, stock media, ad spend) unless listed.",
    "The client supplies content, logins and approvals within 3 working days of each request.",
    "Anything not listed in this quotation is out of scope and quoted separately.",
    "This quotation is valid until the date shown above.",
]
T_AR_COMMON = [
    "لا تشمل الأسعار أي تكاليف لأطراف ثالثة (النطاقات، الاستضافة، الإضافات المدفوعة، الصور والمواد المرخّصة، ميزانيات الإعلانات) ما لم تُذكر صراحةً.",
    "يلتزم العميل بتوفير المحتوى والصلاحيات والموافقات خلال ٣ أيام عمل من كل طلب.",
    "أي عمل غير مذكور في هذا العرض يُعد خارج النطاق ويُسعَّر بشكل منفصل.",
    "هذا العرض صالح حتى التاريخ المذكور أعلاه.",
]

def q(service, name, en, ar):
    return {"service": service, "name": name, "en": en, "ar": ar}

QUOTES = [
  q("Website design & development", "Website design & development", {
    "title": "Website design and development",
    "intro": "A fast, bilingual website that presents your brand clearly and turns visitors into enquiries. This proposal covers strategy, design, development and launch, with everything you need to manage the site yourself afterwards.",
    "items": [
      {"name": "Discovery and site structure", "description": "Kick-off workshop, goals and audience, competitor review, sitemap and page wireframes.", "qty": 1, "unit": "project", "catalog": "Website design & development"},
      {"name": "UI design", "description": "Homepage and up to 6 inner page designs for desktop and mobile, built on your brand. Two rounds of revisions.", "qty": 1, "unit": "project"},
      {"name": "Development", "description": "Responsive build in Arabic and English (RTL and LTR), contact forms, WhatsApp button, speed and SEO basics, analytics set-up.", "qty": 1, "unit": "project"},
      {"name": "Content management and training", "description": "Easy editing for pages, news and team members, plus a recorded training session.", "qty": 1, "unit": "project"},
      {"name": "Launch and 30 days of support", "description": "Go-live, redirects, testing on real devices, and fixes for 30 days after launch.", "qty": 1, "unit": "project"},
      {"name": "Copywriting for key pages", "description": "Professional Arabic and English copy for the homepage, about and services pages.", "qty": 1, "unit": "project", "optional": True},
      {"name": "Monthly care plan", "description": "Updates, backups, uptime monitoring and up to 3 hours of small changes a month.", "qty": 12, "unit": "month", "optional": True},
    ],
    "timeline": [
      {"phase": "Discovery", "duration": "1 week", "details": "Workshop, sitemap and wireframes"},
      {"phase": "Design", "duration": "2 weeks", "details": "Homepage first, then inner pages"},
      {"phase": "Development", "duration": "3 weeks", "details": "Build, content entry and testing"},
      {"phase": "Launch", "duration": "1 week", "details": "Go-live, training and handover"},
    ],
    "milestones": [{"label": "On signing", "pct": 40}, {"label": "On design approval", "pct": 30}, {"label": "On launch", "pct": 30}],
    "terms": ["Each design stage includes two rounds of revisions."] + T_EN_COMMON,
  }, {
    "title": "تصميم وتطوير موقع إلكتروني",
    "intro": "موقع سريع وثنائي اللغة يقدّم علامتكم بوضوح ويحوّل الزوار إلى استفسارات وعملاء. يغطي هذا العرض الاستراتيجية والتصميم والتطوير والإطلاق، مع كل ما تحتاجونه لإدارة الموقع بأنفسكم لاحقًا.",
    "items": [
      {"name": "الاكتشاف وهيكلة الموقع", "description": "ورشة انطلاق، تحديد الأهداف والجمهور، دراسة المنافسين، خريطة الموقع ومخططات الصفحات.", "qty": 1, "unit": "project", "catalog": "Website design & development"},
      {"name": "تصميم الواجهات", "description": "تصميم الصفحة الرئيسية وحتى ٦ صفحات داخلية للكمبيوتر والجوال وفق هويتكم، مع جولتين من التعديلات.", "qty": 1, "unit": "project"},
      {"name": "التطوير البرمجي", "description": "تطوير متجاوب بالعربية والإنجليزية، نماذج تواصل، زر واتساب، تحسين السرعة وأساسيات SEO، وربط أدوات التحليل.", "qty": 1, "unit": "project"},
      {"name": "لوحة التحكم والتدريب", "description": "تحرير سهل للصفحات والأخبار وفريق العمل، مع جلسة تدريبية مسجّلة.", "qty": 1, "unit": "project"},
      {"name": "الإطلاق ودعم لمدة ٣٠ يومًا", "description": "النشر، التحويلات، الاختبار على أجهزة حقيقية، وإصلاح أي ملاحظات لمدة ٣٠ يومًا.", "qty": 1, "unit": "project"},
      {"name": "كتابة محتوى الصفحات الرئيسية", "description": "محتوى احترافي بالعربية والإنجليزية للصفحة الرئيسية ومن نحن والخدمات.", "qty": 1, "unit": "project", "optional": True},
      {"name": "باقة العناية الشهرية", "description": "تحديثات، نسخ احتياطي، مراقبة التشغيل وحتى ٣ ساعات تعديلات صغيرة شهريًا.", "qty": 12, "unit": "month", "optional": True},
    ],
    "timeline": [
      {"phase": "الاكتشاف", "duration": "أسبوع", "details": "ورشة العمل وخريطة الموقع والمخططات"},
      {"phase": "التصميم", "duration": "أسبوعان", "details": "الرئيسية أولًا ثم الصفحات الداخلية"},
      {"phase": "التطوير", "duration": "٣ أسابيع", "details": "البرمجة وإدخال المحتوى والاختبار"},
      {"phase": "الإطلاق", "duration": "أسبوع", "details": "النشر والتدريب والتسليم"},
    ],
    "milestones": [{"label": "عند التوقيع", "pct": 40}, {"label": "عند اعتماد التصميم", "pct": 30}, {"label": "عند الإطلاق", "pct": 30}],
    "terms": ["تشمل كل مرحلة تصميم جولتين من التعديلات."] + T_AR_COMMON,
  }),

  q("E-commerce store", "E-commerce store", {
    "title": "Online store design and build",
    "intro": "An online store that makes ordering easy on mobile and gets you paid directly, without relying only on marketplaces and delivery apps. It covers design, catalogue set-up, payments, shipping and launch.",
    "items": [
      {"name": "Store strategy and structure", "description": "Categories, product page layout, checkout journey and the offers you'll run at launch.", "qty": 1, "unit": "project", "catalog": "E-commerce store"},
      {"name": "Store design", "description": "Homepage, category, product, cart and checkout designs for mobile and desktop, in your brand.", "qty": 1, "unit": "project"},
      {"name": "Build and integrations", "description": "Arabic and English store, local payment gateway (cards, Mada, Apple Pay where available), shipping rates, VAT-ready invoices.", "qty": 1, "unit": "project"},
      {"name": "Product upload", "description": "Upload of up to 100 products with photos, prices, options and stock, from your sheet.", "qty": 1, "unit": "project"},
      {"name": "Launch, analytics and training", "description": "Pixel and analytics set-up, order management training, and 30 days of support.", "qty": 1, "unit": "project"},
      {"name": "Product photography direction", "description": "Shot list and styling guide for consistent product images.", "qty": 1, "unit": "project", "optional": True},
      {"name": "Launch ad campaign", "description": "First month of Meta and TikTok campaigns to drive the first orders (ad spend separate).", "qty": 1, "unit": "month", "optional": True},
    ],
    "timeline": [
      {"phase": "Strategy", "duration": "1 week"}, {"phase": "Design", "duration": "2 weeks"},
      {"phase": "Build and integrations", "duration": "3 weeks"}, {"phase": "Products and launch", "duration": "1 week"},
    ],
    "milestones": [{"label": "On signing", "pct": 50}, {"label": "On launch", "pct": 50}],
    "terms": ["Payment gateway and shipping company accounts are opened in the client's name; fees are paid to them directly."] + T_EN_COMMON,
  }, {
    "title": "تصميم وإنشاء متجر إلكتروني",
    "intro": "متجر إلكتروني يسهّل الطلب من الجوال ويضمن وصول المدفوعات إليكم مباشرة، دون الاعتماد فقط على المنصات وتطبيقات التوصيل. يشمل التصميم وتجهيز المنتجات والدفع والشحن والإطلاق.",
    "items": [
      {"name": "استراتيجية وهيكلة المتجر", "description": "التصنيفات، تصميم صفحة المنتج، رحلة الشراء، والعروض المقترحة عند الإطلاق.", "qty": 1, "unit": "project", "catalog": "E-commerce store"},
      {"name": "تصميم المتجر", "description": "تصميم الرئيسية والتصنيفات والمنتج والسلة والدفع للجوال والكمبيوتر وفق هويتكم.", "qty": 1, "unit": "project"},
      {"name": "التطوير والربط", "description": "متجر بالعربية والإنجليزية، بوابة دفع محلية (بطاقات، مدى، Apple Pay حيث يتوفر)، أسعار الشحن، فواتير متوافقة مع ضريبة القيمة المضافة.", "qty": 1, "unit": "project"},
      {"name": "رفع المنتجات", "description": "رفع حتى ١٠٠ منتج بالصور والأسعار والخيارات والمخزون من ملفكم.", "qty": 1, "unit": "project"},
      {"name": "الإطلاق والتحليلات والتدريب", "description": "ربط البكسل وأدوات التحليل، تدريب على إدارة الطلبات، ودعم لمدة ٣٠ يومًا.", "qty": 1, "unit": "project"},
      {"name": "توجيه تصوير المنتجات", "description": "قائمة لقطات ودليل تنسيق لصور منتجات متناسقة.", "qty": 1, "unit": "project", "optional": True},
      {"name": "حملة إعلانية للإطلاق", "description": "الشهر الأول من حملات ميتا وتيك توك لجذب أول الطلبات (ميزانية الإعلان منفصلة).", "qty": 1, "unit": "month", "optional": True},
    ],
    "timeline": [
      {"phase": "الاستراتيجية", "duration": "أسبوع"}, {"phase": "التصميم", "duration": "أسبوعان"},
      {"phase": "التطوير والربط", "duration": "٣ أسابيع"}, {"phase": "المنتجات والإطلاق", "duration": "أسبوع"},
    ],
    "milestones": [{"label": "عند التوقيع", "pct": 50}, {"label": "عند الإطلاق", "pct": 50}],
    "terms": ["تُفتح حسابات بوابة الدفع وشركة الشحن باسم العميل وتُسدَّد رسومها لهم مباشرة."] + T_AR_COMMON,
  }),

  q("Mobile app", "Mobile app", {
    "title": "Mobile app design and development",
    "intro": "A native-quality app for iPhone and Android that gives your customers a faster way to book, order or stay in touch, with a simple dashboard for your team.",
    "items": [
      {"name": "Product discovery", "description": "User journeys, feature list for version 1, clickable prototype.", "qty": 1, "unit": "project", "catalog": "Mobile app"},
      {"name": "App design", "description": "Full UI for iOS and Android in Arabic and English, with a design system for future screens.", "qty": 1, "unit": "project"},
      {"name": "App development", "description": "Cross-platform app (iOS and Android), sign-in, push notifications, payments if needed, analytics.", "qty": 1, "unit": "project"},
      {"name": "Admin dashboard and backend", "description": "Web dashboard to manage content, users and orders; secure API and database.", "qty": 1, "unit": "project"},
      {"name": "Store publishing and 60 days of support", "description": "App Store and Google Play submission, release management and bug fixes for 60 days.", "qty": 1, "unit": "project"},
      {"name": "Monthly maintenance", "description": "OS updates, monitoring, small improvements and priority fixes.", "qty": 12, "unit": "month", "optional": True},
    ],
    "timeline": [
      {"phase": "Discovery and prototype", "duration": "2 weeks"}, {"phase": "Design", "duration": "3 weeks"},
      {"phase": "Development", "duration": "8 weeks"}, {"phase": "Testing and store release", "duration": "2 weeks"},
    ],
    "milestones": [{"label": "On signing", "pct": 30}, {"label": "On design approval", "pct": 30}, {"label": "On beta delivery", "pct": 20}, {"label": "On store release", "pct": 20}],
    "terms": ["Apple and Google developer accounts are opened in the client's name.", "Version 1 scope is fixed at the end of discovery; new features after that are quoted separately."] + T_EN_COMMON,
  }, {
    "title": "تصميم وتطوير تطبيق جوال",
    "intro": "تطبيق بجودة عالية لأجهزة آيفون وأندرويد يمنح عملاءكم طريقة أسرع للحجز أو الطلب أو التواصل، مع لوحة تحكم بسيطة لفريقكم.",
    "items": [
      {"name": "اكتشاف المنتج", "description": "رحلات المستخدم، قائمة مزايا الإصدار الأول، ونموذج أولي تفاعلي.", "qty": 1, "unit": "project", "catalog": "Mobile app"},
      {"name": "تصميم التطبيق", "description": "واجهات كاملة لآيفون وأندرويد بالعربية والإنجليزية، مع نظام تصميم للشاشات المستقبلية.", "qty": 1, "unit": "project"},
      {"name": "تطوير التطبيق", "description": "تطبيق متعدد المنصات، تسجيل الدخول، الإشعارات، الدفع عند الحاجة، وأدوات التحليل.", "qty": 1, "unit": "project"},
      {"name": "لوحة التحكم والخوادم", "description": "لوحة ويب لإدارة المحتوى والمستخدمين والطلبات، وواجهة برمجية وقاعدة بيانات آمنة.", "qty": 1, "unit": "project"},
      {"name": "النشر على المتاجر ودعم ٦٠ يومًا", "description": "النشر على App Store وGoogle Play وإدارة الإصدارات وإصلاح الأخطاء لمدة ٦٠ يومًا.", "qty": 1, "unit": "project"},
      {"name": "الصيانة الشهرية", "description": "تحديثات أنظمة التشغيل، المراقبة، تحسينات صغيرة وإصلاحات بأولوية.", "qty": 12, "unit": "month", "optional": True},
    ],
    "timeline": [
      {"phase": "الاكتشاف والنموذج الأولي", "duration": "أسبوعان"}, {"phase": "التصميم", "duration": "٣ أسابيع"},
      {"phase": "التطوير", "duration": "٨ أسابيع"}, {"phase": "الاختبار والنشر", "duration": "أسبوعان"},
    ],
    "milestones": [{"label": "عند التوقيع", "pct": 30}, {"label": "عند اعتماد التصميم", "pct": 30}, {"label": "عند تسليم النسخة التجريبية", "pct": 20}, {"label": "عند النشر على المتاجر", "pct": 20}],
    "terms": ["تُفتح حسابات مطوري Apple وGoogle باسم العميل.", "يُعتمد نطاق الإصدار الأول بنهاية مرحلة الاكتشاف، وأي مزايا جديدة بعدها تُسعَّر بشكل منفصل."] + T_AR_COMMON,
  }),

  q("Branding & identity", "Brand identity", {
    "title": "Brand identity",
    "intro": "A distinctive identity that makes your brand recognisable everywhere it appears, from your storefront to your social feed, with clear guidelines so every piece stays consistent.",
    "items": [
      {"name": "Brand strategy", "description": "Positioning, personality, audience and messaging pillars, agreed in a workshop.", "qty": 1, "unit": "project", "catalog": "Branding & identity"},
      {"name": "Logo design", "description": "Three initial directions, refined into a final logo with Arabic and English lockups.", "qty": 1, "unit": "project"},
      {"name": "Visual identity system", "description": "Colours, typography, patterns, photography style and iconography.", "qty": 1, "unit": "project"},
      {"name": "Brand guidelines", "description": "A guidelines book (PDF) and all source files and exports.", "qty": 1, "unit": "project"},
      {"name": "Stationery and social templates", "description": "Business cards, letterhead, email signature and 10 social media templates.", "qty": 1, "unit": "project", "optional": True},
      {"name": "Packaging design", "description": "Packaging for up to 3 products, print-ready.", "qty": 1, "unit": "project", "optional": True},
    ],
    "timeline": [{"phase": "Strategy", "duration": "1 week"}, {"phase": "Logo directions", "duration": "2 weeks"}, {"phase": "Identity system", "duration": "2 weeks"}, {"phase": "Guidelines and handover", "duration": "1 week"}],
    "milestones": [{"label": "On signing", "pct": 50}, {"label": "On delivery", "pct": 50}],
    "terms": ["Full ownership of the final logo and identity passes to the client on full payment.", "Unused logo directions remain the property of Standouta."] + T_EN_COMMON,
  }, {
    "title": "الهوية البصرية",
    "intro": "هوية مميزة تجعل علامتكم سهلة التعرّف أينما ظهرت، من واجهة المتجر إلى حساباتكم على التواصل الاجتماعي، مع دليل واضح يحافظ على اتساقها.",
    "items": [
      {"name": "استراتيجية العلامة", "description": "التموضع، الشخصية، الجمهور، ومحاور الرسائل، تُعتمد في ورشة عمل.", "qty": 1, "unit": "project", "catalog": "Branding & identity"},
      {"name": "تصميم الشعار", "description": "ثلاثة اتجاهات أولية تُطوَّر إلى شعار نهائي بنسختين عربية وإنجليزية.", "qty": 1, "unit": "project"},
      {"name": "نظام الهوية البصرية", "description": "الألوان والخطوط والأنماط وأسلوب التصوير والأيقونات.", "qty": 1, "unit": "project"},
      {"name": "دليل الهوية", "description": "دليل استخدام بصيغة PDF مع جميع الملفات المصدرية.", "qty": 1, "unit": "project"},
      {"name": "المطبوعات وقوالب التواصل الاجتماعي", "description": "بطاقات العمل، الأوراق الرسمية، توقيع البريد، و١٠ قوالب للتواصل الاجتماعي.", "qty": 1, "unit": "project", "optional": True},
      {"name": "تصميم التغليف", "description": "تغليف حتى ٣ منتجات جاهز للطباعة.", "qty": 1, "unit": "project", "optional": True},
    ],
    "timeline": [{"phase": "الاستراتيجية", "duration": "أسبوع"}, {"phase": "اتجاهات الشعار", "duration": "أسبوعان"}, {"phase": "نظام الهوية", "duration": "أسبوعان"}, {"phase": "الدليل والتسليم", "duration": "أسبوع"}],
    "milestones": [{"label": "عند التوقيع", "pct": 50}, {"label": "عند التسليم", "pct": 50}],
    "terms": ["تنتقل ملكية الشعار والهوية النهائية إلى العميل عند سداد كامل المبلغ.", "تبقى الاتجاهات غير المختارة ملكًا لستاندأوتا."] + T_AR_COMMON,
  }),

  q("Social media design", "Social media management (monthly)", {
    "title": "Social media management",
    "intro": "A steady, on-brand presence on the platforms your customers use, planned a month ahead, with clear reporting on what's working.",
    "items": [
      {"name": "Monthly content plan", "description": "Content calendar, campaign ideas and captions in Arabic and English, approved before posting.", "qty": 1, "unit": "month", "catalog": "Social media design"},
      {"name": "Post and story design", "description": "12 feed posts and 12 stories a month, designed to your brand.", "qty": 1, "unit": "month"},
      {"name": "Short videos", "description": "4 edited reels or TikToks a month from your footage.", "qty": 1, "unit": "month"},
      {"name": "Community management", "description": "Replies to comments and messages on working days, within agreed hours.", "qty": 1, "unit": "month"},
      {"name": "Monthly report", "description": "Reach, engagement, follower growth and next month's recommendations.", "qty": 1, "unit": "month"},
      {"name": "Monthly photo or video shoot", "description": "Half-day shoot to keep your content fresh.", "qty": 1, "unit": "month", "optional": True},
    ],
    "timeline": [{"phase": "Onboarding and audit", "duration": "1 week"}, {"phase": "First month's plan approved", "duration": "1 week"}, {"phase": "Monthly cycle", "duration": "Ongoing"}],
    "milestones": [{"label": "Each month, in advance", "pct": 100}],
    "terms": ["Minimum term of 3 months, then month to month with 30 days' notice.", "Ad spend is not included and is paid by the client directly to the platforms."] + T_EN_COMMON,
  }, {
    "title": "إدارة حسابات التواصل الاجتماعي",
    "intro": "حضور ثابت ومتّسق مع هويتكم على المنصات التي يستخدمها عملاؤكم، بخطة شهرية مسبقة وتقارير واضحة عمّا يحقق النتائج.",
    "items": [
      {"name": "خطة المحتوى الشهرية", "description": "تقويم المحتوى وأفكار الحملات والنصوص بالعربية والإنجليزية، تُعتمد قبل النشر.", "qty": 1, "unit": "month", "catalog": "Social media design"},
      {"name": "تصميم المنشورات والقصص", "description": "١٢ منشورًا و١٢ قصة شهريًا وفق هويتكم.", "qty": 1, "unit": "month"},
      {"name": "فيديوهات قصيرة", "description": "٤ ريلز أو تيك توك شهريًا من موادكم المصوّرة.", "qty": 1, "unit": "month"},
      {"name": "إدارة التفاعل", "description": "الرد على التعليقات والرسائل في أيام العمل ضمن الساعات المتفق عليها.", "qty": 1, "unit": "month"},
      {"name": "التقرير الشهري", "description": "الوصول والتفاعل ونمو المتابعين وتوصيات الشهر التالي.", "qty": 1, "unit": "month"},
      {"name": "جلسة تصوير شهرية", "description": "نصف يوم تصوير للحفاظ على تجدد المحتوى.", "qty": 1, "unit": "month", "optional": True},
    ],
    "timeline": [{"phase": "الانضمام وتقييم الحسابات", "duration": "أسبوع"}, {"phase": "اعتماد خطة الشهر الأول", "duration": "أسبوع"}, {"phase": "الدورة الشهرية", "duration": "مستمرة"}],
    "milestones": [{"label": "شهريًا مقدمًا", "pct": 100}],
    "terms": ["الحد الأدنى للتعاقد ٣ أشهر، ثم شهريًا مع إشعار قبل ٣٠ يومًا.", "لا تشمل الأسعار ميزانية الإعلانات، ويدفعها العميل مباشرة للمنصات."] + T_AR_COMMON,
  }),

  q("Media buying", "Media buying (monthly)", {
    "title": "Paid ads management",
    "intro": "Campaigns on Meta, TikTok, Snapchat and Google that are built around one goal, more sales or leads, and improved every week from real results.",
    "items": [
      {"name": "Strategy and set-up", "description": "Goals, audiences, funnels, tracking (pixels, conversions API) and account structure.", "qty": 1, "unit": "project", "catalog": "Media buying"},
      {"name": "Campaign management", "description": "Launch, daily monitoring, A/B testing and budget optimisation across platforms.", "qty": 1, "unit": "month"},
      {"name": "Ad creatives", "description": "8 static and 4 video ad variations a month.", "qty": 1, "unit": "month"},
      {"name": "Weekly reporting", "description": "Spend, results and cost per result each week, with a monthly review call.", "qty": 1, "unit": "month"},
    ],
    "timeline": [{"phase": "Set-up and tracking", "duration": "1 week"}, {"phase": "Launch and learning", "duration": "2 weeks"}, {"phase": "Optimise and scale", "duration": "Ongoing"}],
    "milestones": [{"label": "Each month, in advance", "pct": 100}],
    "terms": ["Ad spend is paid by the client directly to the ad platforms and is not part of this fee.", "Minimum term of 3 months, then month to month with 30 days' notice.", "Results depend on budget, offer and market; we commit to the work and the reporting, not to a fixed number of sales."] + T_EN_COMMON,
  }, {
    "title": "إدارة الحملات الإعلانية",
    "intro": "حملات على ميتا وتيك توك وسناب شات وجوجل مبنية حول هدف واحد، مبيعات أو عملاء محتملين أكثر، وتتحسن أسبوعيًا بناءً على النتائج الفعلية.",
    "items": [
      {"name": "الاستراتيجية والتجهيز", "description": "الأهداف والجماهير ومسارات التحويل وأدوات التتبع وهيكلة الحسابات.", "qty": 1, "unit": "project", "catalog": "Media buying"},
      {"name": "إدارة الحملات", "description": "الإطلاق والمتابعة اليومية واختبارات A/B وتحسين توزيع الميزانية.", "qty": 1, "unit": "month"},
      {"name": "تصاميم الإعلانات", "description": "٨ تصاميم ثابتة و٤ فيديوهات إعلانية شهريًا.", "qty": 1, "unit": "month"},
      {"name": "التقارير الأسبوعية", "description": "الإنفاق والنتائج وتكلفة النتيجة أسبوعيًا، مع اجتماع مراجعة شهري.", "qty": 1, "unit": "month"},
    ],
    "timeline": [{"phase": "التجهيز والتتبع", "duration": "أسبوع"}, {"phase": "الإطلاق ومرحلة التعلّم", "duration": "أسبوعان"}, {"phase": "التحسين والتوسّع", "duration": "مستمرة"}],
    "milestones": [{"label": "شهريًا مقدمًا", "pct": 100}],
    "terms": ["يدفع العميل ميزانية الإعلانات مباشرة للمنصات، وهي ليست جزءًا من هذه الأتعاب.", "الحد الأدنى للتعاقد ٣ أشهر، ثم شهريًا مع إشعار قبل ٣٠ يومًا.", "تعتمد النتائج على الميزانية والعرض والسوق؛ نلتزم بالعمل والتقارير وليس برقم مبيعات محدد."] + T_AR_COMMON,
  }),

  q("AI solution / automation", "AI automation", {
    "title": "AI and automation solution",
    "intro": "Automation that takes repetitive work off your team, such as answering common questions, taking bookings or routing leads, so they can focus on customers.",
    "items": [
      {"name": "Process discovery", "description": "Map the current process, find what to automate first and agree success measures.", "qty": 1, "unit": "project", "catalog": "AI solution / automation"},
      {"name": "AI assistant", "description": "Arabic and English assistant trained on your services and FAQs, on WhatsApp or your website.", "qty": 1, "unit": "project"},
      {"name": "Integrations", "description": "Connection to your CRM, calendar, sheets or order system.", "qty": 1, "unit": "project"},
      {"name": "Testing, launch and training", "description": "Real-world testing, hand-off rules to your team, and staff training.", "qty": 1, "unit": "project"},
      {"name": "Monthly running and improvement", "description": "Monitoring, monthly tuning and usage reports. AI usage fees billed at cost.", "qty": 12, "unit": "month", "optional": True},
    ],
    "timeline": [{"phase": "Discovery", "duration": "1 week"}, {"phase": "Build", "duration": "3 weeks"}, {"phase": "Pilot", "duration": "2 weeks"}, {"phase": "Launch", "duration": "1 week"}],
    "milestones": [{"label": "On signing", "pct": 50}, {"label": "On launch", "pct": 50}],
    "terms": ["Third-party AI and messaging fees (for example WhatsApp Business API) are billed at cost.", "The client's data stays the client's and is used only to run this solution."] + T_EN_COMMON,
  }, {
    "title": "حلول الذكاء الاصطناعي والأتمتة",
    "intro": "أتمتة تخفف الأعمال المتكررة عن فريقكم، مثل الرد على الأسئلة الشائعة واستقبال الحجوزات وتوجيه العملاء المحتملين، ليتفرغوا لخدمة العملاء.",
    "items": [
      {"name": "دراسة العمليات", "description": "رسم العملية الحالية وتحديد ما يُؤتمت أولًا والاتفاق على مؤشرات النجاح.", "qty": 1, "unit": "project", "catalog": "AI solution / automation"},
      {"name": "المساعد الذكي", "description": "مساعد بالعربية والإنجليزية مدرّب على خدماتكم وأسئلتكم الشائعة، على واتساب أو موقعكم.", "qty": 1, "unit": "project"},
      {"name": "الربط مع الأنظمة", "description": "الربط مع نظام إدارة العملاء أو التقويم أو الجداول أو نظام الطلبات.", "qty": 1, "unit": "project"},
      {"name": "الاختبار والإطلاق والتدريب", "description": "اختبار في ظروف حقيقية، قواعد التحويل لفريقكم، وتدريب الموظفين.", "qty": 1, "unit": "project"},
      {"name": "التشغيل والتحسين الشهري", "description": "مراقبة وتحسين شهري وتقارير الاستخدام، وتُحتسب رسوم الذكاء الاصطناعي بالتكلفة.", "qty": 12, "unit": "month", "optional": True},
    ],
    "timeline": [{"phase": "الدراسة", "duration": "أسبوع"}, {"phase": "البناء", "duration": "٣ أسابيع"}, {"phase": "التجربة", "duration": "أسبوعان"}, {"phase": "الإطلاق", "duration": "أسبوع"}],
    "milestones": [{"label": "عند التوقيع", "pct": 50}, {"label": "عند الإطلاق", "pct": 50}],
    "terms": ["تُحتسب رسوم الأطراف الثالثة للذكاء الاصطناعي والمراسلة (مثل واجهة واتساب للأعمال) بالتكلفة.", "تبقى بيانات العميل ملكًا له وتُستخدم فقط لتشغيل هذا الحل."] + T_AR_COMMON,
  }),

  q("Marketing strategy", "Full digital launch (brand, website, social)", {
    "title": "Digital launch package",
    "intro": "Everything a brand needs to launch online with confidence: a clear strategy, an identity people remember, a website that converts, and a social presence from day one.",
    "items": [
      {"name": "Marketing strategy", "description": "Market and competitor review, positioning, audience, channels and a 90-day launch plan.", "qty": 1, "unit": "project", "catalog": "Marketing strategy"},
      {"name": "Brand identity", "description": "Logo, colours, typography, guidelines and source files.", "qty": 1, "unit": "project", "catalog": "Branding & identity"},
      {"name": "Website", "description": "Bilingual website up to 7 pages, built, launched and handed over with training.", "qty": 1, "unit": "project", "catalog": "Website design & development"},
      {"name": "Social media launch", "description": "Profile set-up and the first month of content: 12 posts, 12 stories, 4 reels.", "qty": 1, "unit": "month", "catalog": "Social media design"},
      {"name": "Launch ad campaign", "description": "First month of paid campaigns (ad spend separate).", "qty": 1, "unit": "month", "optional": True, "catalog": "Media buying"},
    ],
    "timeline": [{"phase": "Strategy", "duration": "1 week"}, {"phase": "Brand", "duration": "3 weeks"}, {"phase": "Website", "duration": "5 weeks"}, {"phase": "Launch", "duration": "2 weeks"}],
    "milestones": [{"label": "On signing", "pct": 40}, {"label": "On design approval", "pct": 30}, {"label": "On launch", "pct": 30}],
    "terms": ["Each design stage includes two rounds of revisions."] + T_EN_COMMON,
  }, {
    "title": "باقة الإطلاق الرقمي",
    "intro": "كل ما تحتاجه العلامة لتنطلق رقميًا بثقة: استراتيجية واضحة، هوية تُتذكَّر، موقع يحقق النتائج، وحضور على التواصل الاجتماعي من اليوم الأول.",
    "items": [
      {"name": "الاستراتيجية التسويقية", "description": "دراسة السوق والمنافسين، التموضع، الجمهور، القنوات، وخطة إطلاق لمدة ٩٠ يومًا.", "qty": 1, "unit": "project", "catalog": "Marketing strategy"},
      {"name": "الهوية البصرية", "description": "الشعار والألوان والخطوط والدليل والملفات المصدرية.", "qty": 1, "unit": "project", "catalog": "Branding & identity"},
      {"name": "الموقع الإلكتروني", "description": "موقع ثنائي اللغة حتى ٧ صفحات، مع الإطلاق والتسليم والتدريب.", "qty": 1, "unit": "project", "catalog": "Website design & development"},
      {"name": "إطلاق حسابات التواصل", "description": "تجهيز الحسابات ومحتوى الشهر الأول: ١٢ منشورًا و١٢ قصة و٤ ريلز.", "qty": 1, "unit": "month", "catalog": "Social media design"},
      {"name": "حملة إعلانية للإطلاق", "description": "الشهر الأول من الحملات المدفوعة (ميزانية الإعلان منفصلة).", "qty": 1, "unit": "month", "optional": True, "catalog": "Media buying"},
    ],
    "timeline": [{"phase": "الاستراتيجية", "duration": "أسبوع"}, {"phase": "الهوية", "duration": "٣ أسابيع"}, {"phase": "الموقع", "duration": "٥ أسابيع"}, {"phase": "الإطلاق", "duration": "أسبوعان"}],
    "milestones": [{"label": "عند التوقيع", "pct": 40}, {"label": "عند اعتماد التصميم", "pct": 30}, {"label": "عند الإطلاق", "pct": 30}],
    "terms": ["تشمل كل مرحلة تصميم جولتين من التعديلات."] + T_AR_COMMON,
  }),
]

CONTRACTS = [
  ("Monthly retainer agreement", "en", """# Monthly Services Agreement

This agreement is made on {{date}} between:

## 1. The parties
Frameless, a company registered in the Arab Republic of Egypt and the owner of the Standouta brand ("Standouta"), and
{{client_name}}, {{client_address}} ("the Client"), represented by {{client_rep}}.

## 2. Monthly services
Each month, Standouta will deliver:
{{scope}}

Work not listed above is out of scope and will be quoted separately.

## 3. Term
This agreement starts on {{start_date}} for a minimum of {{minimum_term}}. After that it continues month to month until either party gives 30 days' written notice.

## 4. Fees
The monthly fee is {{total}}, invoiced at the start of each month and due within 7 days. Advertising budgets and third-party costs are paid by the Client directly and are not part of the fee.

## 5. Planning and approvals
Standouta shares each month's plan in advance. The Client reviews and approves within 3 working days. Content not approved in time may be rescheduled; it does not reduce the fee.

## 6. Access and accounts
The Client keeps ownership of all its social media, advertising and analytics accounts and grants Standouta the access needed to do the work. Access can be removed at any time after this agreement ends.

## 7. Ownership
Content created and paid for under this agreement belongs to the Client. Standouta may show the work in its portfolio unless the Client asks otherwise in writing.

## 8. Confidentiality
Both parties keep each other's non-public information confidential during and after this agreement.

## 9. Liability
Standouta is responsible for the quality of its work but does not guarantee specific sales, reach or follower numbers, which depend on budget, offer and market.

## 10. Governing law
This agreement is governed by the laws agreed between the parties in writing.

## Signatures
For Frameless (Standouta): ______________________   Date: __________

For {{client_name}}: ______________________   Date: __________"""),
  ("اتفاقية خدمات شهرية", "ar", """# اتفاقية خدمات شهرية

أُبرمت هذه الاتفاقية بتاريخ {{date}} بين كل من:

## ١. الأطراف
شركة فريملس، المسجلة في جمهورية مصر العربية والمالكة لعلامة ستاندأوتا ("ستاندأوتا")، و
{{client_name}}، {{client_address}} ("العميل")، ويمثلها {{client_rep}}.

## ٢. الخدمات الشهرية
تلتزم ستاندأوتا شهريًا بتقديم ما يلي:
{{scope}}

وأي عمل غير مذكور أعلاه يخرج عن النطاق ويُسعَّر بشكل منفصل.

## ٣. المدة
تبدأ هذه الاتفاقية في {{start_date}} لمدة لا تقل عن {{minimum_term}}، ثم تتجدد شهريًا ما لم يُخطر أحد الطرفين الآخر كتابيًا قبل ٣٠ يومًا.

## ٤. الأتعاب
الأتعاب الشهرية {{total}}، وتصدر فاتورتها في بداية كل شهر وتُسدَّد خلال ٧ أيام. يدفع العميل ميزانيات الإعلانات وتكاليف الأطراف الثالثة مباشرة، وهي ليست جزءًا من الأتعاب.

## ٥. التخطيط والموافقات
تشارك ستاندأوتا خطة كل شهر مسبقًا، ويراجعها العميل ويعتمدها خلال ٣ أيام عمل. ويجوز إعادة جدولة المحتوى غير المعتمد في وقته دون أن يُخفض ذلك الأتعاب.

## ٦. الحسابات والصلاحيات
يحتفظ العميل بملكية جميع حساباته على التواصل الاجتماعي والإعلانات والتحليلات، ويمنح ستاندأوتا الصلاحيات اللازمة للعمل، ويحق له سحبها بعد انتهاء الاتفاقية.

## ٧. الملكية
يملك العميل المحتوى الذي يُنتج ويُدفع مقابله بموجب هذه الاتفاقية، ويحق لستاندأوتا عرضه ضمن أعمالها ما لم يطلب العميل غير ذلك كتابيًا.

## ٨. السرية
يلتزم الطرفان بالحفاظ على سرية المعلومات غير المعلنة للطرف الآخر أثناء الاتفاقية وبعدها.

## ٩. المسؤولية
تلتزم ستاندأوتا بجودة عملها، ولا تضمن أرقامًا محددة للمبيعات أو الوصول أو المتابعين، إذ تعتمد على الميزانية والعرض والسوق.

## ١٠. القانون الحاكم
يخضع هذا العقد للقانون الذي يتفق عليه الطرفان كتابيًا.

## التوقيعات
عن فريملس (ستاندأوتا): ______________________   التاريخ: __________

عن {{client_name}}: ______________________   التاريخ: __________"""),
  ("Mutual NDA", "en", """# Mutual Non-Disclosure Agreement

This agreement is made on {{date}} between Frameless, a company registered in the Arab Republic of Egypt and the owner of the Standouta brand ("Standouta"), and {{client_name}}, {{client_address}} ("the Company"), represented by {{client_rep}}.

## 1. Purpose
The parties want to discuss {{purpose}} and may share confidential information to do so.

## 2. Confidential information
Confidential information means any non-public business, technical, financial or customer information shared by either party, in any form, that is marked confidential or would reasonably be understood to be confidential.

## 3. Obligations
Each party will:
- use the other's confidential information only for the purpose above;
- share it only with its own staff and advisers who need it and are bound by similar duties;
- protect it with at least the care it uses for its own confidential information.

## 4. Exceptions
These duties don't apply to information that is already public through no fault of the receiving party, was already known to it, is received lawfully from someone else, or must be disclosed by law.

## 5. Duration
These duties last for {{duration}} from the date of this agreement and survive the end of any discussions.

## 6. Return of information
On request, each party will return or delete the other's confidential information.

## 7. No other obligations
This agreement does not oblige either party to enter into any further agreement.

## Signatures
For Frameless (Standouta): ______________________   Date: __________

For {{client_name}}: ______________________   Date: __________"""),
  ("اتفاقية عدم إفصاح متبادلة", "ar", """# اتفاقية عدم إفصاح متبادلة

أُبرمت هذه الاتفاقية بتاريخ {{date}} بين شركة فريملس، المسجلة في جمهورية مصر العربية والمالكة لعلامة ستاندأوتا ("ستاندأوتا")، و{{client_name}}، {{client_address}} ("الشركة")، ويمثلها {{client_rep}}.

## ١. الغرض
يرغب الطرفان في مناقشة {{purpose}}، وقد يتبادلان معلومات سرية لهذا الغرض.

## ٢. المعلومات السرية
يُقصد بالمعلومات السرية أي معلومات تجارية أو تقنية أو مالية أو متعلقة بالعملاء غير معلنة، يشاركها أي طرف بأي شكل، وتكون مُعلّمة بأنها سرية أو يُفهم بشكل معقول أنها كذلك.

## ٣. الالتزامات
يلتزم كل طرف بما يلي:
- استخدام المعلومات السرية للطرف الآخر للغرض المذكور فقط؛
- عدم مشاركتها إلا مع موظفيه ومستشاريه الذين يحتاجون إليها والملتزمين بواجبات مماثلة؛
- حمايتها بدرجة لا تقل عن عنايته بمعلوماته السرية.

## ٤. الاستثناءات
لا تنطبق هذه الالتزامات على المعلومات المتاحة للعامة دون خطأ من الطرف المتلقي، أو المعروفة له مسبقًا، أو التي حصل عليها بشكل مشروع من طرف آخر، أو التي يُلزم القانون بالإفصاح عنها.

## ٥. المدة
تسري هذه الالتزامات لمدة {{duration}} من تاريخ هذه الاتفاقية، وتظل قائمة بعد انتهاء المناقشات.

## ٦. إعادة المعلومات
يلتزم كل طرف عند الطلب بإعادة المعلومات السرية للطرف الآخر أو حذفها.

## ٧. عدم وجود التزامات أخرى
لا تُلزم هذه الاتفاقية أي طرف بإبرام أي اتفاق لاحق.

## التوقيعات
عن فريملس (ستاندأوتا): ______________________   التاريخ: __________

عن {{client_name}}: ______________________   التاريخ: __________"""),
  ("Maintenance and support agreement", "en", """# Maintenance and Support Agreement

This agreement is made on {{date}} between Frameless, a company registered in the Arab Republic of Egypt and the owner of the Standouta brand ("Standouta"), and {{client_name}}, {{client_address}} ("the Client"), represented by {{client_rep}}.

## 1. What's covered
Standouta will maintain and support: {{system}}. Each month this includes:
{{scope}}

## 2. Response times
- Site or app down: response within 4 working hours, with work continuing until it's restored.
- Something broken but usable: response within 1 working day.
- Small changes and requests: scheduled within 5 working days.
Working hours are Sunday to Thursday, 10am to 6pm, {{timezone}}.

## 3. Hours and extra work
The fee includes up to {{hours}} hours of small changes a month. Unused hours don't carry over. Extra work is quoted before it starts.

## 4. Fees and term
The monthly fee is {{total}}, invoiced at the start of each month and due within 7 days. The agreement starts on {{start_date}} for {{minimum_term}} and then continues month to month with 30 days' written notice.

## 5. Client responsibilities
The Client keeps hosting, domain and third-party accounts active and paid, and tells Standouta before making changes itself.

## 6. Exclusions
Not included: new features, redesigns, problems caused by changes made by others, and third-party service outages.

## 7. Confidentiality and data
Standouta handles the Client's data only to provide this service and keeps it confidential.

## Signatures
For Frameless (Standouta): ______________________   Date: __________

For {{client_name}}: ______________________   Date: __________"""),
  ("اتفاقية صيانة ودعم فني", "ar", """# اتفاقية صيانة ودعم فني

أُبرمت هذه الاتفاقية بتاريخ {{date}} بين شركة فريملس، المسجلة في جمهورية مصر العربية والمالكة لعلامة ستاندأوتا ("ستاندأوتا")، و{{client_name}}، {{client_address}} ("العميل")، ويمثلها {{client_rep}}.

## ١. نطاق الخدمة
تلتزم ستاندأوتا بصيانة ودعم: {{system}}، ويشمل ذلك شهريًا:
{{scope}}

## ٢. أوقات الاستجابة
- توقف الموقع أو التطبيق: استجابة خلال ٤ ساعات عمل ومتابعة العمل حتى عودته.
- خلل لا يمنع الاستخدام: استجابة خلال يوم عمل.
- التعديلات والطلبات الصغيرة: جدولتها خلال ٥ أيام عمل.
ساعات العمل من الأحد إلى الخميس، من ١٠ صباحًا حتى ٦ مساءً، بتوقيت {{timezone}}.

## ٣. الساعات والأعمال الإضافية
تشمل الأتعاب حتى {{hours}} ساعات من التعديلات الصغيرة شهريًا، ولا تُرحَّل الساعات غير المستخدمة. وتُسعَّر الأعمال الإضافية قبل البدء بها.

## ٤. الأتعاب والمدة
الأتعاب الشهرية {{total}}، تصدر فاتورتها في بداية كل شهر وتُسدَّد خلال ٧ أيام. تبدأ الاتفاقية في {{start_date}} لمدة {{minimum_term}}، ثم تتجدد شهريًا مع إشعار كتابي قبل ٣٠ يومًا.

## ٥. التزامات العميل
يحافظ العميل على تفعيل وسداد الاستضافة والنطاق وحسابات الأطراف الثالثة، ويُبلغ ستاندأوتا قبل إجراء أي تغييرات بنفسه.

## ٦. ما لا تشمله الاتفاقية
لا تشمل: المزايا الجديدة، إعادة التصميم، المشكلات الناتجة عن تغييرات أجراها آخرون، وانقطاع خدمات الأطراف الثالثة.

## ٧. السرية والبيانات
تتعامل ستاندأوتا مع بيانات العميل لتقديم هذه الخدمة فقط وتحافظ على سريتها.

## التوقيعات
عن فريملس (ستاندأوتا): ______________________   التاريخ: __________

عن {{client_name}}: ______________________   التاريخ: __________"""),
]
