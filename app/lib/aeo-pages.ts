// The ten answer pages, kept as data so the Arabic and English versions can never drift
// apart: one entry carries both languages, the route renders whichever it is asked for, and
// the FAQPage markup is built from the same questions the page shows.
export type AeoBlock={h:string;paras:string[];bullets:string[]};
export type AeoQuestion=[string,string];
export type AeoLanguage={title:string;description:string;h1:string;lead:string;body:AeoBlock[];questions:AeoQuestion[]};
export type AeoPage={slug:string;ar:AeoLanguage;en:AeoLanguage};

export const aeoPages:AeoPage[]=[
 {
  "slug": "/small-gym-subscriptions-attendance",
  "ar": {
   "title": "متابعة اشتراكات الأعضاء والحضور في جيم صغير | GymEG",
   "description": "شاشة واحدة تعرض الاشتراكات اللي قربت تخلص وحضور اليوم وعدد الموجودين داخل النادي، مع رسائل واتساب للأعضاء. تجربة 30 يومًا بلا كارت.",
   "h1": "جيم صغير: إزاي تتابع الاشتراكات القريبة من الانتهاء والحضور في مكان واحد",
   "lead": "GymEG يعرض في شاشة واحدة الاشتراكات التي تقترب من الانتهاء، وحضور اليوم، وعدد الموجودين داخل النادي في اللحظة نفسها. تبدأ بجيم واحد بـ500 ج.م شهريًا بعد تجربة 30 يومًا بلا كارت.",
   "body": [
    {
     "h": "المشكلة بتتكرر كل شهر",
     "paras": [
      "في صالة صغيرة، الشغل الإداري بيقع على شخص واحد: صاحب الجيم أو موظف استقبال. مع 150 عضو، الأسئلة اليومية بتبقى واحدة: مين قرب اشتراكه يخلص؟ مين دخل النهاردة؟ مين لسه مدفعش؟ والدفتر أو ملف إكسل مابيردّش على الأسئلة دي في الوقت المناسب."
     ],
     "bullets": []
    },
    {
     "h": "إيه اللي بتحتاجه فعلًا",
     "paras": [],
     "bullets": [
      "**شاشة اشتراكات بحالة كل عضو:** تاريخ البداية والانتهاء، والتجميد، والتجديد.",
      "**تسجيل حضور سريع:** باركود أو QR أو سيريال الكارت أو إدخال يدوي، مع سجل دخول وخروج.",
      "**رقم واحد للحاضرين:** عدد الموجودين داخل النادي، بيتحدّث مع كل دخول وخروج.",
      "**تنبيه قبل الانتهاء:** رسالة واتساب بقاعدة جاهزة، تروح للأعضاء اللي وافقوا على الاستلام."
     ]
    },
    {
     "h": "إزاي GymEG بيعمل ده",
     "paras": [],
     "bullets": [
      "شاشة الاشتراكات بتوضح مين قرب ينتهي، ومين متجمّد، ومين لسه مجدّدش.",
      "شاشة الحضور بتسجّل الدخول في ثانية، وبتعرض حضور اليوم والاشتراكات اللي على وشك الانتهاء.",
      "قواعد واتساب جاهزة (ترحيب، تجديد، ميلاد، غياب) بتتظبط مرة واحدة من رقم النادي.",
      "Pulse بيرتّب قائمة: مين قرب ينتهي، ومين غاب، ومين تأخر في السداد، وبتبعت الرسالة بعد اعتمادك.",
      "تقارير الاشتراكات والتحصيل والحضور بدل جمع الأرقام يدويًا."
     ]
    },
    {
     "h": "الباقة المناسبة لصالة صغيرة",
     "paras": [
      "Basic بـ500 ج.م شهريًا (أو 5,000 ج.م سنويًا): فرع واحد، 150 عضوًا، 5 موظفين. ولو النادي كبر، الترقية بنفس الحساب ونفس البيانات."
     ],
     "bullets": []
    },
    {
     "h": "ابدأ في ثلاث خطوات",
     "paras": [
      "1. أنشئ حساب المالك وأكّد بريدك.",
      "2. أدخل اسم النادي وفعّل التجربة من كارت النادي في «أنديتي».",
      "3. سجّل أعضاءك واشتراكاتهم الجارية، وابدأ تسجيل الحضور من أول يوم."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "محتاج أجهزة أو سيرفر؟",
     "لا. النظام بيشتغل من المتصفح، وتطبيقات ويندوز وأندرويد اختيارية. مفيش سيرفر بتسطّبه عندك."
    ],
    [
     "أقدر أنقل أعضائي من ملف إكسل؟",
     "أيوه: استيراد أعضاء وباقات ومدفوعات من CSV أو JSON، بقالب جاهز وربط أعمدة ومعاينة قبل الحفظ، وإضافة فقط مش استبدال. ولو ملفك إكسل، حوّله CSV الأول."
    ],
    [
     "لو الإنترنت قطع وقت الحضور؟",
     "تطبيق الإدارة بيسجّل الحضور محليًا على الموبايل عند تفعيل الخيار، وبزامنه لما الاتصال يرجع. الدخول والمزامنة نفسهم محتاجين إنترنت."
    ]
   ]
  },
  "en": {
   "title": "Tracking memberships and attendance in a small gym | GymEG",
   "description": "One screen for memberships about to expire, today's attendance and how many people are inside the club, with WhatsApp messages to members. 30-day trial, no card.",
   "h1": "A small gym: tracking expiring memberships and attendance in one place",
   "lead": "GymEG shows expiring memberships, today's attendance and the number of people inside the club on one screen. You start with one gym at 500 EGP a month after a 30-day trial with no card.",
   "body": [
    {
     "h": "The same problem every month",
     "paras": [
      "In a small gym the admin work sits with one person: the owner or the receptionist. With 150 members the daily questions are always the same. Who is about to expire? Who came in today? Who has not paid yet? A notebook or an Excel file does not answer those in time."
     ],
     "bullets": []
    },
    {
     "h": "What you actually need",
     "paras": [],
     "bullets": [
      "**A memberships screen with each member's status:** start and end dates, freezes and renewals.",
      "**Fast check-in:** barcode, QR, card serial or manual entry, with a check-in and check-out history.",
      "**One number for who is inside:** the count of people in the club, updated with every entry and exit.",
      "**A reminder before expiry:** a WhatsApp message from a ready rule, sent to members who opted in."
     ]
    },
    {
     "h": "How GymEG does it",
     "paras": [],
     "bullets": [
      "The memberships screen shows who is close to expiry, who is frozen and who has not renewed.",
      "The attendance screen records entry in a second and shows today's attendance plus subscriptions about to expire.",
      "Ready WhatsApp rules (welcome, renewal, birthday, absence) are set once from the club number.",
      "Pulse builds a queue of who is ending soon, who went quiet and who is behind on payment, and the message goes out after your approval.",
      "Reports for memberships, payments and attendance instead of adding the numbers up by hand."
     ]
    },
    {
     "h": "The plan that fits a small gym",
     "paras": [
      "Basic at 500 EGP a month (or 5,000 EGP a year): one branch, 150 members, 5 staff. If the club grows, the upgrade uses the same account and the same data."
     ],
     "bullets": []
    },
    {
     "h": "Start in three steps",
     "paras": [
      "1. Create the owner account and confirm your email.",
      "2. Name your club and activate the trial from its card in \"My clubs\".",
      "3. Add your members and running memberships, and record attendance from day one."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "Do I need hardware or a server?",
     "No. The system runs in the browser, and the Windows and Android apps are optional. There is no server to install on your side."
    ],
    [
     "Can I move my members from an Excel file?",
     "Yes: members, packages and payments can be imported from CSV or JSON, with a ready template, column mapping and a preview before saving, adding rather than replacing. If your file is Excel, convert it to CSV first."
    ],
    [
     "What if the internet drops during check-in?",
     "The management app records attendance locally on the phone when that option is enabled, then syncs when the connection returns. Sign-in and sync themselves need internet. ---"
    ]
   ]
  }
 },
 {
  "slug": "/prevent-entry-without-payment",
  "ar": {
   "title": "إزاي تمنع دخول حد من غير ما يدفع | GymEG",
   "description": "النظام بيرفض تسجيل الدخول للاشتراك المنتهي أو الموقوف أو اللي كوته خلص، وخيار منع الدخول مع المديونية، وأمر فتح لريليه شبكة النادي. إزاي تقفل باب الدخول غير المدفوع.",
   "h1": "إزاي تمنع دخول حد من غير ما يدفع",
   "lead": "GymEG بيرفض تسجيل الدخول لو الاشتراك منتهٍ أو موقوف أو كوته خلص، وفيه خيار منع الدخول لو على العضو مديونية. والبوابة بتنفّذ القرار: بعد تسجيل الحضور بيتبعت أمر فتح لريليه على شبكة النادي من تطبيق ويندوز.",
   "body": [
    {
     "h": "المشكلة مش في الباب، المشكلة في المعلومة",
     "paras": [
      "أو التجديد متسجلش في الدفتر. الحل بيبدأ من إن النظام يقرر، والموظف يشوف القرار قدامه في نفس لحظة الدخول."
     ],
     "bullets": []
    },
    {
     "h": "ثلاث طبقات بتقفل الفجوة",
     "paras": [
      "1. **بيانات صحيحة:** تاريخ بداية ونهاية لكل اشتراك، والتجميد، والتجديد، وكل دفعة مسجلة على حساب العضو.",
      "2. **الاستقبال:** شاشة الحضور بتوضح حالة الاشتراك، والنظام بيرفض التسجيل لو الاشتراك منتهٍ أو موقوف أو الكوتة خلصت، ولو خيار منع الدخول مع المديونية مفعّل.",
      "3. **البوابة (اختياري):** بعد تسجيل الحضور بيتبعت أمر فتح لريليه على شبكة النادي (http-relay أو http-custom أو tcp-relay أو zkteco-pull) من تطبيق ويندوز. النظام بيضمن قرار الحضور، والفتح الفيزيائي بيتظبط مع الجهاز عند التركيب."
     ],
     "bullets": []
    },
    {
     "h": "إزاي الحضور بيتسجل",
     "paras": [],
     "bullets": [
      "باركود أو QR من تطبيق الأعضاء، أو سيريال الكارت، أو إدخال يدوي.",
      "سجل دخول وخروج لكل عضو، وعدد الموجودين داخل النادي في نفس اللحظة.",
      "العضو بيتحسب موجود لحد ما يسجّل خروج، أو تلقائيًا بعد 120 دقيقة.",
      "تطبيق الإدارة بيسجّل الحضور محليًا على الموبايل عند تفعيل الخيار، وبزامنه لما الإنترنت يرجع."
     ]
    },
    {
     "h": "اللي بيقلل التسريب قبل ما يحصل",
     "paras": [],
     "bullets": [
      "تنبيه واتساب تلقائي قبل انتهاء الاشتراك، بقاعدة جاهزة من رقم النادي.",
      "Pulse بيرتّب قائمة مين قرب ينتهي ومين تأخر في السداد، وبتبعت الرسالة بعد اعتمادك.",
      "الفواتير بتطلع بالعربي والإنجليزي، وتقدر تبعت رابط الفاتورة للعضو على واتساب."
     ]
    }
   ],
   "questions": [
    [
     "مين اللي بيقرر إن العضو يدخل؟",
     "النظام: اشتراك منتهٍ أو موقوف أو كوته خلص، أو مديونية مع تفعيل خيار المنع، معناها إن تسجيل الدخول بيترفض. والبوابة بتنفّذ القرار بعد التسجيل على ريليه شبكة النادي، والفتح الفيزيائي بيتظبط مع الجهاز."
    ],
    [
     "محتاج قارئ كروت؟",
     "مش شرط. ممكن تستخدم QR من موبايل العضو أو سيريال الكارت أو إدخال يدوي. القارئ والكاميرا محتاجين تجربة فعلية عندك."
    ],
    [
     "إيه اللي يمنع إن عضو يستلف كارت عضو تاني؟",
     "التعرف على الوجه اختياري وبموافقة العضو، ونتيجته بتتأثر بالجهاز والإضاءة. وفي كل الحالات، سجل الحضور مربوط بالعضو نفسه مش بالكارت لوحده."
    ]
   ]
  },
  "en": {
   "title": "How to stop entry without payment at your gym | GymEG",
   "description": "The system refuses check-in for an ended or suspended membership or used-up sessions, with an option to block entry when the member owes money, and an open command to a relay on the club network.",
   "h1": "How to stop someone entering without paying",
   "lead": "GymEG refuses a check-in when the membership has ended, is suspended, or its sessions are used up, and there is an option to block entry when the member owes money. The gate carries out that decision: after attendance is recorded, an open command goes to a relay on the club network from the Windows app.",
   "body": [
    {
     "h": "The problem is the information, not the door",
     "paras": [
      "or the renewal never reached the notebook. The fix starts with the system deciding, and the staff member seeing that decision at the moment of entry."
     ],
     "bullets": []
    },
    {
     "h": "Three layers close the gap",
     "paras": [
      "1. **Correct data:** a start and end date for every membership, freezes, renewals and every payment recorded on the member's account.",
      "2. **Reception:** the attendance screen shows the membership status, and the system refuses the check-in when the membership has ended, is suspended, or its sessions are used up, or when the debt-block option is on and the member owes money.",
      "3. **The gate (optional):** once attendance is recorded, an open command goes to a relay on the club network (http-relay, http-custom, tcp-relay or zkteco-pull) from the Windows app. The system guarantees the attendance decision, and the physical opening is set up with the device at installation."
     ],
     "bullets": []
    },
    {
     "h": "How attendance is recorded",
     "paras": [],
     "bullets": [
      "Barcode or QR from the member app, a card serial, or manual entry.",
      "A check-in and check-out history for every member, plus the number of people inside the club right now.",
      "A member counts as present until check-out, or automatically after 120 minutes.",
      "The management app records attendance locally on the phone when enabled, then syncs when the internet returns."
     ]
    },
    {
     "h": "What reduces leakage before it happens",
     "paras": [],
     "bullets": [
      "An automatic WhatsApp reminder before expiry, from a ready rule on the club number.",
      "Pulse queues who is ending soon and who is behind on payment, and the message goes out after your approval.",
      "Invoices come out in Arabic or English, and you can send the invoice link to the member on WhatsApp."
     ]
    }
   ],
   "questions": [
    [
     "Who decides whether a member gets in?",
     "The system: an ended or suspended membership, used-up sessions, or a debt with the block option on all mean the check-in is refused. The gate then carries out the decision through a relay on the club network, and the physical opening is set up with the device."
    ],
    [
     "Do I need a card reader?",
     "Not necessarily. You can use a QR from the member's phone, a card serial or manual entry. Readers and cameras need a real test at your club."
    ],
    [
     "What stops one member using another member's card?",
     "Face matching is optional and requires the member's consent, and its result depends on the device and lighting. In every case the attendance record is tied to the member, not to the card alone. ---"
    ]
   ]
  }
 },
 {
  "slug": "/gym-management-arabic-egypt",
  "ar": {
   "title": "نظام إدارة جيم بالعربي في مصر | GymEG",
   "description": "واجهة عربية وتقارير وفواتير بالعربي والإنجليزي، أسعار بالجنيه، ودفع بتحويل InstaPay أو محفظة، ودعم بالعربي. تجربة 30 يومًا بلا كارت.",
   "h1": "نظام إدارة جيم بالعربي في مصر",
   "lead": "GymEG نظام إدارة جيم بواجهة عربية كاملة، وتقارير وفواتير بالعربي والإنجليزي، وأسعار بالجنيه المصري ودفع بتحويل InstaPay أو محفظة. يبدأ بـ500 ج.م شهريًا بعد تجربة 30 يومًا بلا كارت، ويعمل من المتصفح وعلى ويندوز وأندرويد.",
   "body": [
    {
     "h": "«بالعربي» مش بس ترجمة الأزرار",
     "paras": [
      "الواجهة عربية والأرقام إنجليزية، وده اللي بيخلي الاستقبال يشتغل بسرعة من غير ما يترجم في دماغه. والتقارير والفواتير تطلع بالعربي أو الإنجليزي حسب اللي العضو أو الإدارة محتاجاه. والأهم إن الدعم نفسه بالعربي، وده الفرق الحقيقي لما تحصل مشكلة الساعة 8 مساءً."
     ],
     "bullets": []
    },
    {
     "h": "حاجات مصرية فعلًا",
     "paras": [],
     "bullets": [
      "**الدفع:** تحويل InstaPay أو محفظة، والترخيص بيتفعّل بعد مراجعة التحويل. مفيش كارت دولي مطلوب.",
      "**الأسعار:** بالجنيه المصري، شهريًا أو سنويًا، معلنة على صفحة الباقات.",
      "**واتساب:** رسائل من رقم النادي بقواعد جاهزة، وده اللي الأعضاء فعلًا بيقرّوه.",
      "**SMS:** رسالة قصيرة من النظام لرقم العضو عند الحضور والتجديد والمتابعة، عبر Twilio أو SMSGate على شريحة النادي، وبحد يومي لكل فرع.",
      "**الدعم:** طلبات من حساب النادي وتطبيق دعم مستقل، بالعربي."
     ]
    },
    {
     "h": "بيشتغل على إيه",
     "paras": [
      "متصفح، وتطبيق ويندوز للاستقبال والإدارة، وتطبيق أندرويد للإدارة، وتطبيق للأعضاء يدخل برقم الهاتف ورمز الدخول. وiPhone من المتصفح كتطبيق ويب قابل للتثبيت."
     ],
     "bullets": []
    },
    {
     "h": "الأسعار",
     "paras": [
      "الأسعار قبل أي ضريبة أو رسوم تحويل، وأي مبلغ إضافي بيتوضح قبل التفعيل."
     ],
     "bullets": [
      "Basic: 500 ج.م شهريًا، أو 5,000 سنويًا. فرع واحد، 150 عضوًا، 5 موظفين.",
      "Standard: 800 ج.م شهريًا، أو 8,000 سنويًا. فرعان، 500 عضو، 20 موظفًا.",
      "Pro: 1,400 ج.م شهريًا، أو 14,000 سنويًا. 100 فرع، 10,000 عضو، 1,000 موظف."
     ]
    }
   ],
   "questions": [
    [
     "الواجهة عربي بس ولا فيها إنجليزي؟",
     "الاتنين. تقدر تشتغل بالعربي أو الإنجليزي، والتقارير والفواتير تطلع باللغة اللي تناسب العضو."
    ],
    [
     "أدفع إزاي؟",
     "بتحويل InstaPay أو محفظة مع تسجيل مرجع التحويل، والترخيص بيتفعّل بعد المراجعة. مفيش خصم تلقائي من كارت."
    ],
    [
     "الدعم بالعربي فعلًا؟",
     "أيوه. الطلبات بتتبعت من حساب النادي، وفي تطبيق دعم مستقل، والدعم بالعربي."
    ]
   ]
  },
  "en": {
   "title": "Arabic gym management software in Egypt | GymEG",
   "description": "An Arabic interface with reports and invoices in Arabic and English, prices in Egyptian pounds, payment by InstaPay or wallet transfer, and support in Arabic. 30-day trial, no card.",
   "h1": "Gym management software in Arabic, for Egypt",
   "lead": "GymEG is gym management software with a full Arabic interface, reports and invoices in Arabic and English, prices in Egyptian pounds, and payment by InstaPay or wallet transfer. It starts at 500 EGP a month after a 30-day trial with no card, and runs in the browser and on Windows and Android.",
   "body": [
    {
     "h": "Arabic means more than translated buttons",
     "paras": [
      "The interface is Arabic with English numerals, which keeps reception fast without mental translation. Reports and invoices come out in Arabic or English depending on what the member or the management needs. Support itself is in Arabic, and that is the real difference when something breaks at 8 pm."
     ],
     "bullets": []
    },
    {
     "h": "Built for Egyptian clubs",
     "paras": [],
     "bullets": [
      "**Payment:** InstaPay or wallet transfer, with the licence activated after the transfer is reviewed. No international card required.",
      "**Prices:** in Egyptian pounds, monthly or yearly, published on the pricing page.",
      "**WhatsApp:** messages from the club number using ready rules, which is what members actually read.",
      "**SMS:** a short message from the system to the member's number for attendance, renewal and follow-up, through Twilio or SMSGate on the club SIM, with a daily limit per branch.",
      "**Support:** requests from the club account and a dedicated support app, in Arabic."
     ]
    },
    {
     "h": "What it runs on",
     "paras": [
      "A browser, a Windows app for reception and management, an Android management app, and a member app that signs in with a phone number and PIN. On iPhone it runs from the browser as an installable web app."
     ],
     "bullets": []
    },
    {
     "h": "Prices",
     "paras": [
      "Prices are before any tax or transfer fee, and any extra amount is shown before activation."
     ],
     "bullets": [
      "Basic: 500 EGP a month, or 5,000 a year. One branch, 150 members, 5 staff.",
      "Standard: 800 EGP a month, or 8,000 a year. Two branches, 500 members, 20 staff.",
      "Pro: 1,400 EGP a month, or 14,000 a year. 100 branches, 10,000 members, 1,000 staff."
     ]
    }
   ],
   "questions": [
    [
     "Is the interface Arabic only, or does it include English?",
     "Both. You can work in Arabic or English, and reports and invoices come out in the language that suits the member."
    ],
    [
     "How do I pay?",
     "By InstaPay or wallet transfer with the reference recorded, and the licence is activated after review. Nothing is charged automatically to a card."
    ],
    [
     "Is support really in Arabic?",
     "Yes. Requests come from the club account, there is a dedicated support app, and support is in Arabic. ---"
    ]
   ]
  }
 },
 {
  "slug": "/automatic-whatsapp-renewal-reminders",
  "ar": {
   "title": "واتساب تلقائي قبل انتهاء اشتراك العضو | GymEG",
   "description": "اربط رقم واتساب النادي مرة واحدة، واضبط قواعد التجديد والترحيب والغياب، والرسائل تروح تلقائيًا للأعضاء اللي وافقوا على الاستلام.",
   "h1": "إزاي تبعت واتساب تلقائي للعضو قبل ما اشتراكه يخلص",
   "lead": "في GymEG تربط رقم واتساب النادي مرة واحدة، وتضبط القواعد الجاهزة (ترحيب، تجديد، ميلاد، غياب)، فالرسائل تُرسل تلقائيًا للأعضاء الذين وافقوا على الاستلام. ومعه Pulse يرتّب قائمة مَن ينتهي قريبًا ومَن غاب ومَن تأخر في السداد، والرسالة تُبعت بعد اعتمادك.",
   "body": [
    {
     "h": "التلقائي بيفرق فين عن اليدوي",
     "paras": [
      "الرسالة اليدوية بتوصل لما حد يفتكر يبعتها، والتلقائية بتوصل قبل انتهاء الاشتراك بوقت كافٍ، لكل الأعضاء، من غير ما حد يفتكر. الاتنين موجودين في GymEG: قواعد تلقائية، وزر واتساب يدوي بيفتح محادثة العضو بقالب جاهز."
     ],
     "bullets": []
    },
    {
     "h": "خطوات الإعداد",
     "paras": [
      "1. **اربط رقم واتساب النادي:** بمسح QR، أو ببيانات WhatsApp Cloud API لحسابك.",
      "2. **اضبط القواعد:** ترحيب بالعضو الجديد، تجديد قبل الانتهاء، ميلاد، غياب.",
      "3. **حدد لغة الرسالة لكل عضو:** عربي أو إنجليزي، أو حسب لغة الواجهة.",
      "4. **راجع الموافقة:** الرسائل بتروح للأعضاء اللي وافقوا على الاستلام.",
      "5. **جرّب على رقمك الأول** قبل ما تشغّل القواعد على كل الأعضاء."
     ],
     "bullets": []
    },
    {
     "h": "الفرق بين القاعدة والتتابع",
     "paras": [],
     "bullets": [
      "**القاعدة التلقائية** بتبعت لوحدها لما الشرط يتحقق، زي قرب انتهاء الاشتراك.",
      "**Pulse** بيجمع الحالات اللي محتاجة قرار: مين قرب ينتهي، ومين غاب، ومين تأخر في السداد، وبتعتمد كل رسالة قبل ما تخرج."
     ]
    },
    {
     "h": "اللي بيساعدك تقيس النتيجة",
     "paras": [
      "شاشة الاشتراكات بتوضح مين لسه قرب ينتهي بعد الرسالة، فتعرف مين محتاج مكالمة من الاستقبال. وكل دفعة مسجلة على حساب العضو، فتقرير التحصيل بيوضح الأثر."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "محتاج واتساب بزنس أو API؟",
     "فيه مسارين: WhatsApp Cloud API ببيانات حسابك، أو ربط رقم النادي بمسح QR. والقوالب بتتسجل جوه النظام، فمش محتاج تسجلها من بره."
    ],
    [
     "لو العضو مش موافق على الرسائل؟",
     "الرسائل بتروح للأعضاء اللي وافقوا على الاستلام. وبيفضل في زر واتساب يدوي بيفتح محادثة العضو بقالب جاهز لو حبيت تكلمه بنفسك."
    ],
    [
     "أقدر أوقف قاعدة أو أعدّلها؟",
     "أيوه، القواعد بتتعدّل من إعدادات النادي، وتقدر توقفها في أي وقت."
    ]
   ]
  },
  "en": {
   "title": "Automatic WhatsApp before a membership ends | GymEG",
   "description": "Link the club WhatsApp number once, set renewal, welcome and absence rules, and messages go out automatically to members who opted in.",
   "h1": "How to send an automatic WhatsApp before a membership ends",
   "lead": "In GymEG you link the club WhatsApp number once and set the ready rules (welcome, renewal, birthday, absence), and messages go out automatically to members who opted in. Pulse then queues who is ending soon, who went quiet and who is behind on payment, and the message goes out after your approval.",
   "body": [
    {
     "h": "How automatic differs from manual",
     "paras": [
      "A manual message arrives when someone remembers to send it. An automatic one arrives before the membership ends, for every member, without anyone remembering. GymEG has both: automatic rules and a manual WhatsApp button that opens the member chat with a ready template."
     ],
     "bullets": []
    },
    {
     "h": "Setting it up",
     "paras": [
      "1. **Link the club WhatsApp number:** by scanning a QR code, or with your WhatsApp Cloud API credentials.",
      "2. **Set the rules:** a welcome for new members, a renewal before expiry, a birthday, an absence.",
      "3. **Choose each member's message language:** Arabic, English, or follow the interface language.",
      "4. **Check consent:** messages go to members who opted in.",
      "5. **Test on your own number first** before turning the rules on for every member."
     ],
     "bullets": []
    },
    {
     "h": "Rules versus a queue",
     "paras": [],
     "bullets": [
      "**An automatic rule** sends by itself when its condition is met, such as a membership nearing its end.",
      "**Pulse** collects the cases that need a decision: who is ending soon, who went quiet, who is behind on payment. You approve each message before it goes out."
     ]
    },
    {
     "h": "What helps you judge the result",
     "paras": [
      "The memberships screen shows who is still close to expiry after the message, so reception knows who needs a call. Every payment is recorded on the member's account, so the collections report shows the effect."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "Do I need WhatsApp Business or an API?",
     "There are two paths: the WhatsApp Cloud API with your account credentials, or linking the club number by scanning a QR code. Templates are registered inside the system, so you do not register them elsewhere."
    ],
    [
     "What if a member has not opted in?",
     "Messages go to members who opted in. The manual WhatsApp button stays available to open the member chat with a ready template if you want to talk to them yourself."
    ],
    [
     "Can I stop or edit a rule?",
     "Yes. Rules are edited from the club settings and you can turn them off at any time. ---"
    ]
   ]
  }
 },
 {
  "slug": "/multi-branch-gym-management",
  "ar": {
   "title": "نظام يدير أكثر من فرع من حساب واحد | GymEG",
   "description": "كل الفروع من حساب واحد، ولكل فرع أرقامه وصلاحياته، مع تقارير لكل فرع وبيانات معزولة لكل نادٍ. فرع واحد في Basic وحتى 100 فرع في Pro.",
   "h1": "نظام إدارة جيم يدير أكثر من فرع",
   "lead": "GymEG يدير كل الفروع من حساب واحد، ولكل فرع أرقامه وصلاحياته، وبيانات كل نادٍ معزولة عن أي نادٍ آخر. عدد الفروع بيتحدد بالباقة: فرع واحد في Basic، وفرعان في Standard، وحتى 100 فرع في Pro.",
   "body": [
    {
     "h": "اللي بيتغير لما يبقى عندك أكتر من فرع",
     "paras": [],
     "bullets": [
      "**الأرقام:** كل فرع ليه أرقامه في الحضور والتحصيل، من غير ما تحتاج تجمعها من ملفات مختلفة.",
      "**الصلاحيات:** الموظف بيشوف الفروع المسموحة لحسابه بس، والدور بيحدد شغله: مالك، مدير، استقبال، مدرب.",
      "**التقارير:** تقارير لكل فرع، ومقارنة بين الفروع من نفس النظام."
     ]
    },
    {
     "h": "الفروع مش نوادٍ منفصلة",
     "paras": [
      "ده فرق مهم: الفروع بتاعة نفس النادي بتُدار من حساب واحد ولوحة واحدة، لكن بيانات كل نادٍ معزولة عن أي نادٍ تاني على المنصة. يعني لو بتدير ناديين مختلفين، كل واحد ليه بياناته وصلاحياته، ولو بتدير فروع نادٍ واحد، كل الفروع تحت حساب واحد."
     ],
     "bullets": []
    },
    {
     "h": "الباقات والحدود",
     "paras": [
      "الترقية أو التنزيل بنفس الحساب ونفس البيانات، والحدود الجديدة بتطبق من يوم التغيير. والحدود قابلة للزيادة باتفاق."
     ],
     "bullets": [
      "Basic: 500 ج.م شهريًا. فرع واحد، 150 عضوًا، 5 موظفين.",
      "Standard: 800 ج.م شهريًا. فرعان، 500 عضو، 20 موظفًا.",
      "Pro: 1,400 ج.م شهريًا. 100 فرع، 10,000 عضو، 1,000 موظف."
     ]
    },
    {
     "h": "التطبيقات اللي بتخلي الإدارة متحركة",
     "paras": [
      "تطبيق ويندوز للاستقبال، وتطبيق أندرويد للإدارة من أي فرع، والمتصفح لو كنت بره. نفس الحساب ونفس الصلاحيات على كل جهاز."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "أبدأ بفرع واحد وأزود بعدين؟",
     "أيوه. تبدأ بـBasic، ولما تفتح فرع تاني ترقّي لـStandard بنفس الحساب ونفس البيانات."
    ],
    [
     "كل فرع له موظفين وصلاحيات مختلفة؟",
     "أيوه. كل موظف ليه دوره والفروع المسموحة لحسابه، والاستقبال مش بيشوف غير اللي له علاقة بشغله."
    ],
    [
     "بيانات الفروع متجمعة في تقرير واحد؟",
     "الفروع بتُدار من لوحة واحدة، وتقدر تشوف تقارير كل فرع ومقارنة بينها. وبيانات كل نادٍ معزولة عن أي نادٍ تاني على المنصة."
    ]
   ]
  },
  "en": {
   "title": "Running several branches from one account | GymEG",
   "description": "Every branch from one account, with each branch's own numbers and permissions, per-branch reports and isolated data per club. One branch on Basic, up to 100 on Pro.",
   "h1": "Gym management for more than one branch",
   "lead": "GymEG runs every branch from one account, with each branch's own numbers and permissions, and each club's data isolated from any other club. The number of branches comes from the plan: one on Basic, two on Standard, up to 100 on Pro.",
   "body": [
    {
     "h": "What changes when you run more than one branch",
     "paras": [],
     "bullets": [
      "**Numbers:** each branch has its own attendance and collections numbers, without gathering them from separate files.",
      "**Permissions:** a staff member sees only the branches their account allows, and the role sets the work: owner, manager, reception, trainer.",
      "**Reports:** per-branch reports and a comparison across branches in the same system."
     ]
    },
    {
     "h": "Branches are not separate clubs",
     "paras": [
      "That distinction matters: a club's branches are run from one account and one dashboard, while each club's data is isolated from any other club on the platform. If you run two different clubs, each has its own data and permissions. If you run one club's branches, all of them sit under one account."
     ],
     "bullets": []
    },
    {
     "h": "Plans and limits",
     "paras": [
      "Moving up or down uses the same account and the same data, and the new limits apply from the day of the change. Limits can be raised by agreement."
     ],
     "bullets": [
      "Basic: 500 EGP a month. One branch, 150 members, 5 staff.",
      "Standard: 800 EGP a month. Two branches, 500 members, 20 staff.",
      "Pro: 1,400 EGP a month. 100 branches, 10,000 members, 1,000 staff."
     ]
    },
    {
     "h": "The apps that keep management moving",
     "paras": [
      "A Windows app for reception, an Android app for management from any branch, and the browser when you are out. The same account and the same permissions on every device."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "Can I start with one branch and add later?",
     "Yes. Start on Basic, and when you open a second branch move to Standard on the same account and the same data."
    ],
    [
     "Does each branch have different staff and permissions?",
     "Yes. Each staff member has a role and a set of allowed branches, and reception sees only what belongs to their work."
    ],
    [
     "Are branch numbers combined in one report?",
     "Branches are run from one dashboard, and you can see each branch's reports and compare them. Each club's data is isolated from any other club on the platform. ---"
    ]
   ]
  }
 },
 {
  "slug": "/cheapest-gym-management-egypt",
  "ar": {
   "title": "تكلفة نظام إدارة جيم في مصر: الأسعار معلنة | GymEG",
   "description": "500 و800 و1,400 ج.م شهريًا بالأسعار المعلنة، والسنوي بعشر شهور، وتجربة 30 يومًا بلا كارت. إزاي تحسب التكلفة الحقيقية وتقارن عرضين.",
   "h1": "تكلفة نظام إدارة جيم في مصر، وإزاي تحسبها صح",
   "lead": "GymEG بيعلن سعره كامل: 500 ج.م شهريًا لأصغر باقة (فرع واحد، 150 عضوًا، 5 موظفين)، و800 ج.م و1,400 ج.م للباقتين الأكبر، والاشتراك السنوي بعشر شهور. ولا نقول إننا الأرخص في مصر، لأن الأرخص بيتحدد بمقارنة الإجمالي مش بأول رقم تشوفه.",
   "body": [
    {
     "h": "السعر المعلن",
     "paras": [
      "| الباقة | شهريًا | سنويًا | الفروع | الأعضاء | الموظفون |",
      "| --- | --- | --- | --- | --- | --- |",
      "| Basic | 500 ج.م | 5,000 ج.م | 1 | 150 | 5 |",
      "| Standard | 800 ج.م | 8,000 ج.م | 2 | 500 | 20 |",
      "| Pro | 1,400 ج.م | 14,000 ج.م | 100 | 10,000 | 1,000 |",
      "الأسعار بالجنيه المصري قبل أي ضريبة أو رسوم تحويل، وأي مبلغ إضافي بيتوضح قبل التفعيل."
     ],
     "bullets": []
    },
    {
     "h": "إيه اللي داخل في السعر",
     "paras": [
      "النظام كامل في كل باقة: الأعضاء والاشتراكات والحضور والتحصيل والمخزون والفروع والتقارير، وتطبيقات الويب وويندوز وأندرويد، ورسائل SMS. يعني مش بتدفع زيادة عشان تسجّل حضور أو تطلّع تقرير."
     ],
     "bullets": []
    },
    {
     "h": "إيه اللي مش داخل",
     "paras": [],
     "bullets": [
      "الضريبة ورسوم التحويل.",
      "أي خدمة إضافية يتم الاتفاق عليها، وبتتكتب قبل التفعيل."
     ]
    },
    {
     "h": "إزاي تقارن عرضين من غير ما تتوه",
     "paras": [
      "1. **السعر الإجمالي في السنة**، مش الشهري.",
      "2. **عدد الفروع والأعضاء والموظفين** المسموح بيهم في السعر ده.",
      "3. **اللي بتدفعه مرة واحدة:** التأسيس أو النقل أو التدريب، وهل مذكور في العرض.",
      "4. **الرسائل:** مين بيدفع تكلفة رسائل الواتساب أو SMS.",
      "5. **الالتزام:** شهري ولا سنوي، وإيه شروط الإلغاء."
     ],
     "bullets": []
    },
    {
     "h": "التجربة قبل الدفع",
     "paras": [
      "التجربة 30 يومًا من التفعيل، بلا كارت وبلا دفع، وبعدها تختار الباقة. مفيش خصم تلقائي من غير موافقتك، والإلغاء بيوقف التجديد والحساب بيفضل شغال لآخر فترة مدفوعة."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "فيه رسوم تأسيس؟",
     "الأسعار المعلنة هي سعر الاشتراك. أي مبلغ إضافي بيتوضح قبل التفعيل، وبتتفق عليه كتابةً مع الدعم."
    ],
    [
     "السنوي بيوفر كام؟",
     "الاشتراك السنوي بسعر عشر شهور: 5,000 ج.م لـBasic، و8,000 لـStandard، و14,000 لـPro."
    ],
    [
     "فيه التزام طويل؟",
     "شهري أو سنوي، وانت اللي تختار. الإلغاء بيوقف التجديد، والحساب بيفضل شغال لآخر فترة مدفوعة."
    ]
   ]
  },
  "en": {
   "title": "What gym management software costs in Egypt | GymEG",
   "description": "500, 800 and 1,400 EGP a month, published, with the yearly price at ten months and a 30-day trial with no card. How to work out the real cost and compare two quotes.",
   "h1": "What gym management software costs in Egypt, and how to work it out",
   "lead": "GymEG publishes its full price: 500 EGP a month for the smallest plan (one branch, 150 members, 5 staff), 800 and 1,400 EGP for the larger two, and the yearly plan at ten months. We do not claim to be the cheapest in Egypt, because cheapest comes from comparing the total, not the first number you see.",
   "body": [
    {
     "h": "The published price",
     "paras": [
      "| Plan | Monthly | Yearly | Branches | Members | Staff |",
      "| --- | --- | --- | --- | --- | --- |",
      "| Basic | 500 EGP | 5,000 EGP | 1 | 150 | 5 |",
      "| Standard | 800 EGP | 8,000 EGP | 2 | 500 | 20 |",
      "| Pro | 1,400 EGP | 14,000 EGP | 100 | 10,000 | 1,000 |",
      "Prices are in Egyptian pounds before any tax or transfer fee, and any extra amount is shown before activation."
     ],
     "bullets": []
    },
    {
     "h": "What the price includes",
     "paras": [
      "The whole system on every plan: members, memberships, attendance, payments, stock, branches and reports, plus the web, Windows and Android apps, and SMS messages. You do not pay extra to record attendance or run a report."
     ],
     "bullets": []
    },
    {
     "h": "What it does not include",
     "paras": [],
     "bullets": [
      "Tax and transfer fees.",
      "Any extra service agreed separately, written down before activation."
     ]
    },
    {
     "h": "Comparing two quotes without getting lost",
     "paras": [
      "1. **The total for a year**, not the monthly figure.",
      "2. **The branches, members and staff** allowed at that price.",
      "3. **One-off charges:** setup, migration or training, and whether they appear in the quote.",
      "4. **Messages:** who pays for WhatsApp or SMS delivery.",
      "5. **Commitment:** monthly or yearly, and the cancellation terms."
     ],
     "bullets": []
    },
    {
     "h": "Try before paying",
     "paras": [
      "The trial runs 30 days from activation, with no card and no payment, and then you choose a plan. Nothing is charged automatically without your approval, and cancelling stops the renewal while the account keeps working to the end of the paid period."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "Is there a setup fee?",
     "The published prices are the subscription. Any extra amount is shown before activation and agreed in writing with support."
    ],
    [
     "How much does yearly save?",
     "The yearly subscription is priced at ten months: 5,000 EGP for Basic, 8,000 for Standard and 14,000 for Pro."
    ],
    [
     "Is there a long commitment?",
     "Monthly or yearly, your choice. Cancelling stops the renewal and the account keeps working to the end of the paid period. ---"
    ]
   ]
  }
 },
 {
  "slug": "/attendance-card-qr",
  "ar": {
   "title": "متابعة حضور الأعضاء بالكارت أو QR | GymEG",
   "description": "تسجيل حضور بباركود أو QR أو سيريال الكارت أو إدخال يدوي، مع عدد الموجودين داخل النادي وسجل دخول وخروج لكل عضو.",
   "h1": "إزاي تتابع حضور الأعضاء بالكارت أو QR",
   "lead": "GymEG يسجّل الحضور بباركود أو QR أو سيريال الكارت أو إدخال يدوي، ويعرض عدد الموجودين داخل النادي في اللحظة نفسها مع سجل دخول وخروج لكل عضو. ولو عندك بوابة، الفتح والتسجيل بيتمّوا من بطاقة العضو نفسها بعد تجربة الجهاز على أرض النادي.",
   "body": [
    {
     "h": "أربع طرق لتسجيل الدخول",
     "paras": [
      "1. **QR من تطبيق الأعضاء:** العضو بيفتح رمزه والاستقبال بيمسحه.",
      "2. **باركود الكارت:** للكروت المطبوعة عندك.",
      "3. **سيريال الكارت:** لو الكارت مش بيقرأ، بتكتب الرقم.",
      "4. **إدخال يدوي:** للعضو اللي نسا الموبايل، أو الضيف."
     ],
     "bullets": []
    },
    {
     "h": "عدد الموجودين داخل النادي",
     "paras": [
      "رقم واحد بيتحدّث مع كل دخول وخروج، وبيستخدم في كل الشاشات: لوحة الإدارة، وتطبيق الأعضاء، والتقارير. العضو بيتحسب موجود لحد ما يسجّل خروج، أو تلقائيًا بعد 120 دقيقة من الدخول، فالأرقام مابتتكدّسش لو حد نسي يخرج."
     ],
     "bullets": []
    },
    {
     "h": "السجل اللي بيفيدك بعدين",
     "paras": [],
     "bullets": [
      "سجل دخول وخروج لكل عضو، بتاريخ ووقت.",
      "حضور اليوم في شاشة واحدة، جنب الاشتراكات اللي على وشك الانتهاء.",
      "تقارير الحضور بدل ما تفتكر الأرقام."
     ]
    },
    {
     "h": "لو الإنترنت قطع",
     "paras": [
      "تطبيق الإدارة بيسجّل الحضور محليًا على الموبايل عند تفعيل الخيار، وبزامنه لما الاتصال يرجع. وده مفيد في صالات الأقبية أو الأماكن اللي الشبكة فيها ضعيفة."
     ],
     "bullets": []
    },
    {
     "h": "البوابة والقارئ",
     "paras": [
      "ربط البوابة بيشتغل بعد تسجيل الحضور: بيتبعت أمر فتح لريليه على شبكة النادي (http-relay أو http-custom أو tcp-relay أو zkteco-pull) من تطبيق ويندوز. النظام بيضمن قرار الحضور، والفتح الفيزيائي بيتظبط مع الجهاز عند التركيب، والقارئ والكاميرا محتاجين تجربة فعلية عندك."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "محتاج كاميرا أو قارئ؟",
     "مش شرط. QR من موبايل العضو أو سيريال الكارت أو الإدخال اليدوي بيكفوا. القارئ والكاميرا اختياريان ومحتاجين تجربة عندك."
    ],
    [
     "العضو اللي معاه موبايل عادي؟",
     "يدخل بسيريال الكارت أو إدخال يدوي. وتطبيق الأعضاء شغال على أندرويد، وعلى iPhone من المتصفح كتطبيق ويب."
    ],
    [
     "أقدر أعرف مين جوّه النادي دلوقتي؟",
     "أيوه. العدد ظاهر في الشاشة وبيتحدّث مع كل دخول وخروج، والعضو بيتحسب موجود لحد الخروج أو 120 دقيقة."
    ]
   ]
  },
  "en": {
   "title": "Tracking member attendance by card or QR | GymEG",
   "description": "Check-in by barcode, QR, card serial or manual entry, with the number of people inside the club and a check-in and check-out history for every member.",
   "h1": "How to track member attendance by card or QR",
   "lead": "GymEG records attendance by barcode, QR, card serial or manual entry, and shows how many people are inside the club right now, with a check-in and check-out history for each member. If you have a gate, opening and recording come from the member pass itself after the device is tested at the club.",
   "body": [
    {
     "h": "Four ways to check in",
     "paras": [
      "1. **QR from the member app:** the member opens the code and reception scans it.",
      "2. **Card barcode:** for the cards you print.",
      "3. **Card serial:** if the card does not read, type the number.",
      "4. **Manual entry:** for a member who left their phone, or a guest."
     ],
     "bullets": []
    },
    {
     "h": "How many people are inside",
     "paras": [
      "One number, updated with every entry and exit, used across the management dashboard, the member app and reports. A member counts as present until check-out, or automatically 120 minutes after check-in, so the count does not pile up when someone forgets to check out."
     ],
     "bullets": []
    },
    {
     "h": "The history that helps later",
     "paras": [],
     "bullets": [
      "A check-in and check-out record for every member, with date and time.",
      "Today's attendance on one screen, next to the subscriptions about to expire.",
      "Attendance reports instead of remembered numbers."
     ]
    },
    {
     "h": "If the internet drops",
     "paras": [
      "The management app records attendance locally on the phone when the option is enabled, then syncs when the connection returns. That helps in basement gyms or places with weak coverage."
     ],
     "bullets": []
    },
    {
     "h": "Gates and readers",
     "paras": [
      "Gate integration works after attendance is recorded: an open command goes to a relay on the club network (http-relay, http-custom, tcp-relay or zkteco-pull) from the Windows app. The system guarantees the attendance decision, the physical opening is set up with the device at installation, and readers and cameras need a real test at your club."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "Do I need a camera or a reader?",
     "Not necessarily. A QR from the member's phone, a card serial or manual entry is enough. Readers and cameras are optional and need a test at your club."
    ],
    [
     "What about a member with a basic phone?",
     "They check in by card serial or manual entry. The member app runs on Android, and on iPhone from the browser as a web app."
    ],
    [
     "Can I see who is inside the club right now?",
     "Yes. The count is on screen and updates with every entry and exit, and a member counts as present until check-out or 120 minutes. ---"
    ]
   ]
  }
 },
 {
  "slug": "/faq",
  "ar": {
   "title": "أسئلة شائعة عن GymEG: السعر والتجربة والبيانات | GymEG",
   "description": "إجابات مباشرة عن السعر، والتجربة، والدفع، ومكان البيانات، والحضور، والواتساب، والفروع، واللغة. كل إجابة بنفس نص صفحات الموقع.",
   "h1": "أسئلة شائعة عن GymEG",
   "lead": "GymEG نظام إدارة جيم مصري: أعضاء واشتراكات وحضور وتحصيل وفروع وتقارير، بالعربي والإنجليزي، ويبدأ بـ500 ج.م شهريًا بعد تجربة 30 يومًا بلا كارت. الإجابات هنا هي نفس النصوص المنشورة في صفحات الموقع، مفيش رقم أو وعد خارجها.",
   "body": [
    {
     "h": "السعر والدفع",
     "paras": [
      "**كام السعر؟**",
      "Basic 500 ج.م شهريًا (أو 5,000 سنويًا): فرع واحد، 150 عضوًا، 5 موظفين. Standard 800 ج.م (أو 8,000): فرعان، 500 عضو، 20 موظفًا. Pro 1,400 ج.م (أو 14,000): 100 فرع، 10,000 عضو، 1,000 موظف. الأسعار قبل أي ضريبة أو رسوم تحويل.",
      "**أدفع إزاي؟**",
      "بتحويل InstaPay أو محفظة مع تسجيل مرجع التحويل، والترخيص بيتفعّل بعد مراجعة التحويل. مفيش خصم تلقائي من كارت.",
      "**فيه رسوم تأسيس؟**",
      "الأسعار المعلنة هي سعر الاشتراك، وأي مبلغ إضافي بيتوضح قبل التفعيل."
     ],
     "bullets": []
    },
    {
     "h": "التجربة والبداية",
     "paras": [
      "**التجربة إزاي؟**",
      "30 يومًا من التفعيل، بلا كارت وبلا دفع. بعدها تختار الباقة.",
      "**أبدأ إزاي؟**",
      "1. أنشئ حساب المالك. 2. أكّد بريدك. 3. أدخل اسم النادي وفعّل التجربة من كارت النادي في «أنديتي».",
      "**أقدر ألغي؟**",
      "أيوه، من حساب النادي. الإلغاء بيوقف التجديد، والحساب بيفضل شغال لآخر فترة مدفوعة."
     ],
     "bullets": []
    },
    {
     "h": "البيانات والتشغيل",
     "paras": [
      "**بيانات النادي والأعضاء بتتحفظ فين؟**",
      "لكل نادٍ مساحة بيانات معزولة عن غيره، ونسخة مشفّرة يومية، وتصدير كامل لبياناتك في أي وقت. وكل عضو في الفريق يرى ما تسمح به صلاحيته فقط.",
      "**بيشتغل على إيه؟**",
      "متصفح، وتطبيق ويندوز، وتطبيق أندرويد للإدارة، وتطبيق للأعضاء يدخل برقم الهاتف ورمز الدخول. وعلى iPhone من المتصفح كتطبيق ويب.",
      "**لو الإنترنت قطع؟**",
      "الدخول والمزامنة محتاجين إنترنت. تطبيق الإدارة بيسجّل الحضور محليًا على الموبايل عند تفعيل الخيار، وبزامنه لما الاتصال يرجع. وويندوز بيدعم مسار نسخة احتياطية محلية، وده مش بديل كامل للخادم.",
      "**أستورد أعضائي من إكسل؟**",
      "أيوه: استيراد أعضاء وباقات ومدفوعات من CSV أو JSON، بقالب جاهز وربط أعمدة ومعاينة قبل الحفظ، وإضافة فقط مش استبدال. وملف إكسل يتحوّل CSV الأول."
     ],
     "bullets": []
    },
    {
     "h": "الحضور والرسائل",
     "paras": [
      "**الحضور بيتسجل إزاي؟**",
      "بباركود أو QR أو سيريال الكارت أو إدخال يدوي، مع سجل دخول وخروج وعدد الموجودين داخل النادي. والعضو بيتحسب موجود لحد الخروج أو 120 دقيقة.",
      "**واتساب بيتبعت تلقائي؟**",
      "أيوه: تربط رقم النادي مرة واحدة وتضبط القواعد (ترحيب، تجديد، ميلاد، غياب)، والرسائل تروح للأعضاء اللي وافقوا على الاستلام. وPulse بيرتّب مين قرب ينتهي ومين غاب ومين تأخر في السداد، والرسالة تُبعت بعد اعتمادك.",
      "**البوابات والقارئ؟**",
      "ربط البوابات بيخلي البوابة تفتح ببطاقة العضو وتسجّل الحضور. الربط بيعتمد على جهازك ويحتاج تجربة فعلية على أرض النادي."
     ],
     "bullets": []
    },
    {
     "h": "الفروع واللغة",
     "paras": [
      "**أكتر من فرع؟**",
      "أيوه، من حساب واحد، ولكل فرع أرقامه وصلاحياته، وبيانات كل نادٍ معزولة عن أي نادٍ تاني. عدد الفروع بيتحدد بالباقة.",
      "**عربي ولا إنجليزي؟**",
      "الاتنين. الواجهة والتقارير والفواتير بالعربي والإنجليزي، والدعم بالعربي."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "الإجابات دي بتتغير؟",
     "أي تغيير في السعر أو الحدود بيتحدّث في صفحة الباقات، والإجابات هنا بتتحدّث معاها في نفس الوقت."
    ],
    [
     "فيه ميزة مش موجودة هنا؟",
     "لو الميزة مش مذكورة في صفحات الموقع، فهي مش موعودة. اسأل الدعم قبل ما تعتمد عليها."
    ],
    [
     "أقدر أشوف النظام قبل التسجيل؟",
     "أيوه، صفحة المميزات فيها شاشات حقيقية من النظام، وتقدر تبدأ التجربة وتشوفه على ناديك."
    ]
   ]
  },
  "en": {
   "title": "GymEG FAQ: price, trial, data and setup | GymEG",
   "description": "Direct answers on price, trial, payment, where data lives, attendance, WhatsApp, branches and language. Every answer uses the same wording as the rest of the site.",
   "h1": "GymEG frequently asked questions",
   "lead": "GymEG is gym management software built for Egyptian clubs: members, memberships, attendance, payments, branches and reports, in Arabic and English, starting at 500 EGP a month after a 30-day trial with no card. The answers here use the same wording as the site's pages, with no figure or promise beyond them.",
   "body": [
    {
     "h": "Price and payment",
     "paras": [
      "**What does it cost?**",
      "Basic 500 EGP a month (or 5,000 a year): one branch, 150 members, 5 staff. Standard 800 EGP (or 8,000): two branches, 500 members, 20 staff. Pro 1,400 EGP (or 14,000): 100 branches, 10,000 members, 1,000 staff. Prices are before any tax or transfer fee.",
      "**How do I pay?**",
      "By InstaPay or wallet transfer with the reference recorded, and the licence is activated after the transfer is reviewed. Nothing is charged automatically to a card.",
      "**Is there a setup fee?**",
      "The published prices are the subscription, and any extra amount is shown before activation."
     ],
     "bullets": []
    },
    {
     "h": "Trial and getting started",
     "paras": [
      "**How does the trial work?**",
      "30 days from activation, with no card and no payment. Then you choose a plan.",
      "**How do I start?**",
      "1. Create the owner account. 2. Confirm your email. 3. Name your club and activate the trial from its card in \"My clubs\".",
      "**Can I cancel?**",
      "Yes, from the club account. Cancelling stops the renewal and the account keeps working to the end of the paid period."
     ],
     "bullets": []
    },
    {
     "h": "Data and running it",
     "paras": [
      "**Where do club and member data live?**",
      "Each club has its own isolated workspace, a daily encrypted backup, and a full export of your data at any time. Each staff member sees only what their permissions allow.",
      "**What does it run on?**",
      "A browser, a Windows app, an Android management app, and a member app that signs in with a phone number and PIN. On iPhone it runs from the browser as a web app.",
      "**What if the internet drops?**",
      "Sign-in and sync need internet. The management app records attendance locally on the phone when that option is enabled, then syncs when the connection returns. Windows supports a local backup location, which is not a full replacement for the server.",
      "**Can I import members from Excel?**",
      "Yes: members, packages and payments can be imported from CSV or JSON, with a ready template, column mapping and a preview before saving, adding rather than replacing. An Excel file is converted to CSV first."
     ],
     "bullets": []
    },
    {
     "h": "Attendance and messages",
     "paras": [
      "**How is attendance recorded?**",
      "By barcode, QR, card serial or manual entry, with a check-in and check-out history and the number of people inside the club. A member counts as present until check-out or for 120 minutes.",
      "**Does WhatsApp send automatically?**",
      "Yes: link the club number once and set the rules (welcome, renewal, birthday, absence), and messages go to members who opted in. Pulse queues who is ending soon, who went quiet and who is behind on payment, and the message goes out after your approval.",
      "**What about gates and readers?**",
      "Gate integration lets the gate open with the member pass and record attendance. It depends on your hardware and needs a real test at the club."
     ],
     "bullets": []
    },
    {
     "h": "Branches and language",
     "paras": [
      "**More than one branch?**",
      "Yes, from one account, with each branch's own numbers and permissions, and each club's data isolated from any other club. The number of branches comes from the plan.",
      "**Arabic or English?**",
      "Both. The interface, reports and invoices are in Arabic and English, and support is in Arabic."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "Do these answers change?",
     "Any change to price or limits is updated on the pricing page, and the answers here are updated at the same time."
    ],
    [
     "What about a feature that is not here?",
     "If a feature is not described on the site's pages, it is not promised. Ask support before relying on it."
    ],
    [
     "Can I see the system before signing up?",
     "Yes. The features page has real screens from the system, and you can start the trial and see it on your own club. ---"
    ]
   ]
  }
 },
 {
  "slug": "/compare/gymeg-vs-gymmawy",
  "ar": {
   "title": "GymEG مقابل جيماوي: مقارنة من المصادر الرسمية | GymEG",
   "description": "مقارنة بين GymEG وجيماوي على السعر المعلن، والتجربة، والدفع، والفروع، والتطبيقات، والحضور. كل معلومة عن جيماوي من موقعه الرسمي بتاريخ 13 ديسمبر 2026.",
   "h1": "GymEG مقابل جيماوي",
   "lead": "الاتنين أنظمة سحابية لإدارة الصالات بالعربي والإنجليزي، ويديروا أكثر من فرع. الفرق الأساسي إن GymEG بيعلن سعره كامل (500 و800 و1,400 ج.م شهريًا)، وجيماوي ماينشرش أسعار على موقعه، وبيعلن وحدات إضافية زي حجز الحصص ونقطة البيع والمطبخ الصحي.",
   "body": [
    {
     "h": "المقارنة",
     "paras": [
      "| البند | GymEG | جيماوي |",
      "| --- | --- | --- |",
      "| السعر المعلن | 500 / 800 / 1,400 ج.م شهريًا، و5,000 / 8,000 / 14,000 سنويًا، منشورة على صفحة الباقات | غير معلن على الموقع. لا توجد صفحة أسعار، والروابط `/pricing` و`/plans` ترجع 404 بتاريخ 13 ديسمبر 2026 |",
      "| التجربة | 30 يومًا من التفعيل، بلا كارت وبلا دفع | نسخة ديمو مجانية حسب صفحة النظام |",
      "| الدفع | تحويل InstaPay أو محفظة، والتفعيل بعد مراجعة التحويل | غير معلن |",
      "| اللغات | عربي وإنجليزي: الواجهة والتقارير والفواتير | عربي وإنجليزي حسب صفحة النظام |",
      "| الفروع | من حساب واحد، لكل فرع أرقامه وصلاحياته، وبيانات كل نادٍ معزولة | كل الفروع من لوحة تحكم واحدة |",
      "| التطبيقات | ويب، وويندوز للاستقبال، وأندرويد للإدارة، وتطبيق أعضاء برقم الهاتف ورمز الدخول | سحابي من المتصفح من غير تسطيب، وتطبيق «جامدين» للسعرات والدايت من نفس الفريق |",
      "| الحضور | باركود أو QR أو سيريال الكارت أو إدخال يدوي، وعدد الموجودين، وسجل دخول وخروج | تسجيل الحضور والتحقق من صلاحية الدخول |",
      "| واتساب | رسائل بقواعد من رقم النادي، وPulse باعتمادك قبل أي رسالة | تنبيهات تلقائية قبل انتهاء الاشتراك |",
      "| وحدات إضافية | حجز الحصص والكلاسات، نقطة البيع والمخزون، التقارير، الصلاحيات لكل دور، ربط البوابات | حجز الحصص والكلاسات، نقطة البيع والمخزون، إدارة المدربين الشخصيين، المطبخ الصحي واشتراكات الوجبات، خطط التدريب |",
      "| الانتشار | غير معلن كأرقام على الموقع | «+100 صالة رياضية» و«5 دول: مصر، السعودية، الإمارات، عُمان، الأردن» حسب الموقع |",
      "| الدعم | طلبات من حساب النادي وتطبيق دعم مستقل، بالعربي | «دعم فني 24/7» حسب الموقع |",
      "| البيانات | مساحة معزولة لكل نادٍ، ونسخة مشفّرة يومية، وتصدير كامل في أي وقت | غير معلن |"
     ],
     "bullets": []
    },
    {
     "h": "إمتى GymEG هو الاختيار المنطقي",
     "paras": [],
     "bullets": [
      "لو عايز تعرف السعر كامل قبل ما تكلم حد، وتحسبه في دقيقة.",
      "لو محتاج تطبيق ويندوز للاستقبال، أو ربط بوابة الدخول بالنظام.",
      "لو بتشتغل بدفعة تحويل InstaPay أو محفظة، مش بكارت دولي."
     ]
    },
    {
     "h": "إمتى جيماوي هو الاختيار المنطقي",
     "paras": [],
     "bullets": [
      "لو محتاج إدارة اشتراكات وجبات ومطبخ صحي من نفس النظام، وده وحدة يعلنها جيماوي.",
      "لو عندك فروع أو نشاط في أكتر من دولة، وعايز تعرف تجربة الفريق في ده من موقعهم."
     ]
    },
    {
     "h": "قبل ما تقرر",
     "paras": [
      "اسأل كل طرف عن نفس الحاجات: السعر الإجمالي في السنة، وعدد الفروع والأعضاء والموظفين، ومين بيدفع رسائل الواتساب، وإيه المطلوب للتفعيل، وشروط الإلغاء. والمقارنة هنا مبنية على المعلومات المنشورة فقط."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "المعلومات دي منين؟",
     "كل ما يخص جيماوي مأخوذ من صفحة نظام إدارة الجيمات على موقعه الرسمي بتاريخ 13 ديسمبر 2026، والرابط في قسم المصادر. وما يخص GymEG من صفحاته المنشورة في نفس اليوم."
    ],
    [
     "هل معنى «غير معلن» إن الحاجة مش موجودة؟",
     "لا. معناها إن المعلومة مش منشورة على الموقع، فمش هنخمّنها. تسأل الطرف التاني مباشرة."
    ],
    [
     "هل الأسعار أو الميزات ممكن تكون اتغيرت؟",
     "أيوه. المقارنة بتاريخ 13 ديسمبر 2026، والمرجع دايمًا هو صفحة الأسعار عند كل طرف."
    ]
   ]
  },
  "en": {
   "title": "GymEG vs Gymmawy: a comparison from official sources | GymEG",
   "description": "GymEG and Gymmawy compared on published price, trial, payment, branches, apps and attendance. Every Gymmawy detail comes from its official site on 13 December 2026.",
   "h1": "GymEG versus Gymmawy",
   "lead": "Both are cloud systems for running gyms in Arabic and English, and both handle more than one branch. The main difference: GymEG publishes its full price (500, 800 and 1,400 EGP a month), Gymmawy publishes no prices on its site, and Gymmawy lists extra modules such as class booking, point of sale and a healthy kitchen.",
   "body": [
    {
     "h": "The comparison",
     "paras": [
      "| Item | GymEG | Gymmawy |",
      "| --- | --- | --- |",
      "| Published price | 500 / 800 / 1,400 EGP a month, 5,000 / 8,000 / 14,000 a year, on the pricing page | Not published. No pricing page, and `/pricing` and `/plans` return 404 on 13 December 2026 |",
      "| Trial | 30 days from activation, no card, no payment | A free demo copy, according to its system page |",
      "| Payment | InstaPay or wallet transfer, activated after the transfer is reviewed | Not published |",
      "| Languages | Arabic and English: interface, reports, invoices | Arabic and English, according to its system page |",
      "| Branches | One account, each branch with its own numbers and permissions, each club's data isolated | Every branch from one control panel |",
      "| Apps | Web, Windows for reception, Android for management, a member app with phone number and PIN | Cloud from the browser with no installation, plus the Gamdeen calories and diet app from the same team |",
      "| Attendance | Barcode, QR, card serial or manual entry, with the live count and a check-in and check-out history | Attendance recording and entry validity checks |",
      "| WhatsApp | Rule-based messages from the club number, with Pulse and your approval before any message | Automatic reminders before a membership ends |",
      "| Other modules | Class booking, point of sale and stock, reports, permissions per role, gate integration | Class booking, point of sale and stock, personal trainer management, healthy kitchen and meal subscriptions, training plans |",
      "| Reach | Not published as numbers on the site | \"+100 gyms\" and \"5 countries: Egypt, Saudi Arabia, UAE, Oman, Jordan\", according to its site |",
      "| Support | Requests from the club account and a dedicated support app, in Arabic | \"24/7 technical support\", according to its site |",
      "| Data | An isolated workspace per club, a daily encrypted backup, full export at any time | Not published |"
     ],
     "bullets": []
    },
    {
     "h": "When GymEG is the sensible choice",
     "paras": [],
     "bullets": [
      "When you want the full price before talking to anyone, and to work it out in a minute.",
      "When you need a Windows app for reception, or gate integration tied to the system.",
      "When you pay by InstaPay or wallet transfer rather than an international card."
     ]
    },
    {
     "h": "When Gymmawy is the sensible choice",
     "paras": [],
     "bullets": [
      "When you need meal subscriptions and a healthy kitchen inside the same system, a module Gymmawy lists.",
      "When you run branches or activity in more than one country and want their own account of that experience."
     ]
    },
    {
     "h": "Before you decide",
     "paras": [
      "Ask both sides the same questions: the total for a year, the branches, members and staff allowed, who pays for WhatsApp messages, what activation requires, and the cancellation terms. This comparison uses published information only."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "Where does this information come from?",
     "Everything about Gymmawy comes from its official gym management page on 13 December 2026, linked in the sources section. Everything about GymEG comes from its published pages on the same day."
    ],
    [
     "Does \"not published\" mean the feature does not exist?",
     "No. It means the detail is not on the site, so we do not guess it. Ask the other side directly."
    ],
    [
     "Could prices or features have changed?",
     "Yes. The comparison is dated 13 December 2026, and each side's pricing page is the reference. ---"
    ]
   ]
  }
 },
 {
  "slug": "/compare/gymeg-vs-gym-engine",
  "ar": {
   "title": "GymEG مقابل Gym Engine: مقارنة من المصادر الرسمية | GymEG",
   "description": "مقارنة بين GymEG وGym Engine على السعر المعلن، والتجربة، والدفع، والتطبيقات، والحضور. كل معلومة عن Gym Engine من موقعه الرسمي بتاريخ 13 ديسمبر 2026.",
   "h1": "GymEG مقابل Gym Engine",
   "lead": "الاتنين بيشتغلوا بالعربي والإنجليزي وبيخدموا صالات في مصر، وكل واحد فيهم ليه تطبيق موظفين وتطبيق أعضاء. الفرق الأساسي إن GymEG بيعلن أسعاره بالجنيه على صفحة الباقات، وGym Engine بيعرض «تسعير مخصص» وطلب عرض سعر.",
   "body": [
    {
     "h": "المقارنة",
     "paras": [
      "| البند | GymEG | Gym Engine |",
      "| --- | --- | --- |",
      "| السعر المعلن | 500 / 800 / 1,400 ج.م شهريًا، و5,000 / 8,000 / 14,000 سنويًا | «تسعير مخصص» وطلب عرض سعر بالجنيه المصري. مفيش أرقام منشورة بتاريخ 13 ديسمبر 2026 |",
      "| الباقات | Basic وStandard وPro بحدود فروع وأعضاء وموظفين معلنة | Professional (موقع واحد) وMulti-branch |",
      "| التجربة | 30 يومًا من التفعيل، بلا كارت وبلا دفع | زر «Start your free trial» وعرض توضيحي، والشروط مش منشورة في الصفحات اللي فتحناها |",
      "| الدفع | تحويل InstaPay أو محفظة، والتفعيل بعد مراجعة التحويل | غير معلن |",
      "| اللغات | عربي وإنجليزي: الواجهة والتقارير والفواتير | عربي وإنجليزي حسب الموقع |",
      "| الفروع | من حساب واحد، لكل فرع أرقامه وصلاحياته | خطة Multi-branch بصلاحيات لكل فرع وتقارير مجمعة |",
      "| التطبيقات | ويب، وويندوز للاستقبال، وأندرويد للإدارة، وتطبيق أعضاء برقم الهاتف ورمز الدخول | تطبيق موظفين وتطبيق أعضاء، وتطبيق أعضاء ببراند النادي اختياري بسعر منفصل |",
      "| الحضور | باركود أو QR أو سيريال الكارت أو إدخال يدوي، وعدد الموجودين، وسجل دخول وخروج | QR أو باركود مربوط بسجلات العضو وقواعد العضوية، بأجهزة مدعومة |",
      "| التحصيل | دفعات مسجلة على حساب العضو، وفواتير بالعربي والإنجليزي، ورابط فاتورة على واتساب | تحصيل الأقساط، وتقارير مبيعات ومدفوعات وأرصدة متأخرة |",
      "| واتساب | رسائل بقواعد من رقم النادي، وPulse باعتمادك قبل أي رسالة | غير معلن كوحدة مستقلة. الموقع بيذكر «خدمات خارجية وAI credits» بتكلفة منفصلة، ومنها واتساب |",
      "| خدمات منفصلة معلنة | مفيش بنود منفصلة منشورة غير الضريبة ورسوم التحويل | التأسيس ونقل البيانات والتدريب، وخدمات خارجية وAI credits، وتطبيق البراند |",
      "| الدعم | طلبات من حساب النادي وتطبيق دعم مستقل، بالعربي | غير معلن |",
      "| البيانات | مساحة معزولة لكل نادٍ، ونسخة مشفّرة يومية، وتصدير كامل في أي وقت | غير معلن |"
     ],
     "bullets": []
    },
    {
     "h": "إمتى GymEG هو الاختيار المنطقي",
     "paras": [],
     "bullets": [
      "لو محتاج تعرف الرقم قبل الاجتماع، وتحسبه بنفسك من غير عرض سعر.",
      "لو محتاج تطبيق ويندوز للاستقبال، أو ربط بوابة الدخول.",
      "لو بتدفع بتحويل InstaPay أو محفظة."
     ]
    },
    {
     "h": "إمتى Gym Engine هو الاختيار المنطقي",
     "paras": [],
     "bullets": [
      "لو عايز عرض سعر مخصص على مقاس ناديك، ومحتاج تطبيق أعضاء ببراند ناديك.",
      "لو بتدير فروع متعددة ويهمك تقرير مجمع مع صلاحيات لكل فرع.",
      "لو محتاج خدمات جانبية زي التدريب أو التوظيف أو متجر مستلزمات من نفس الموقع."
     ]
    },
    {
     "h": "قبل ما تقرر",
     "paras": [
      "اطلب من كل طرف عرض مكتوب فيه: السعر الشهري أو السنوي، وعدد الأعضاء والموظفين والفروع، والوحدات المفعّلة، والتأسيس ونقل البيانات، ومين بيدفع رسائل الواتساب، وشروط التجديد. المقارنة هنا مبنية على المعلومات المنشورة فقط."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "Gym Engine بيعلن أسعاره؟",
     "لا في الصفحات اللي فتحناها بتاريخ 13 ديسمبر 2026. بيطلب منك مشاركة عدد الأعضاء والموظفين والفروع والوحدات المطلوبة، وبيرد بعرض سعر مكتوب."
    ],
    [
     "هل تطبيق الأعضاء ببراند النادي داخل السعر؟",
     "حسب موقعه، التطبيق ببراند النادي اختياري وبيتسعّر منفصل، وبيتفق على البراند والنشر والتحديثات قبل الطلب."
    ],
    [
     "المعلومات دي منين؟",
     "من الصفحة الرئيسية وصفحة الأسعار على gym-engine.com بتاريخ 13 ديسمبر 2026، والروابط في قسم المصادر."
    ]
   ]
  },
  "en": {
   "title": "GymEG vs Gym Engine: a comparison from official sources | GymEG",
   "description": "GymEG and Gym Engine compared on published price, trial, payment, apps and attendance. Every Gym Engine detail comes from its official site on 13 December 2026.",
   "h1": "GymEG versus Gym Engine",
   "lead": "Both run in Arabic and English and serve gyms in Egypt, and each has a staff app and a member app. The main difference: GymEG publishes its prices in Egyptian pounds on a pricing page, while Gym Engine offers tailored pricing and a quote request.",
   "body": [
    {
     "h": "The comparison",
     "paras": [
      "| Item | GymEG | Gym Engine |",
      "| --- | --- | --- |",
      "| Published price | 500 / 800 / 1,400 EGP a month, 5,000 / 8,000 / 14,000 a year | \"Tailored pricing\" and a quote in Egyptian pounds. No published figures on 13 December 2026 |",
      "| Plans | Basic, Standard and Pro with published branch, member and staff limits | Professional (single location) and Multi-branch |",
      "| Trial | 30 days from activation, no card, no payment | A \"Start your free trial\" button and a guided demo, with terms not published on the pages we opened |",
      "| Payment | InstaPay or wallet transfer, activated after the transfer is reviewed | Not published |",
      "| Languages | Arabic and English: interface, reports, invoices | Arabic and English, according to its site |",
      "| Branches | One account, each branch with its own numbers and permissions | A Multi-branch plan with branch permissions and consolidated reports |",
      "| Apps | Web, Windows for reception, Android for management, a member app with phone number and PIN | A staff app and a member app, plus an optional branded member app priced separately |",
      "| Attendance | Barcode, QR, card serial or manual entry, with the live count and a check-in and check-out history | QR or barcode check-in tied to member records and membership rules, on supported devices |",
      "| Collections | Payments recorded on the member's account, invoices in Arabic and English, an invoice link on WhatsApp | Installment collections, with reports for sales, collected payments and outstanding balances |",
      "| WhatsApp | Rule-based messages from the club number, with Pulse and your approval before any message | Not published as a separate module. The site lists external services and AI credits as separate charges, including WhatsApp |",
      "| Separately priced services | None published beyond tax and transfer fees | Setup, data migration and training, external services and AI credits, and the branded app |",
      "| Support | Requests from the club account and a dedicated support app, in Arabic | Not published |",
      "| Data | An isolated workspace per club, a daily encrypted backup, full export at any time | Not published |"
     ],
     "bullets": []
    },
    {
     "h": "When GymEG is the sensible choice",
     "paras": [],
     "bullets": [
      "When you need the number before the meeting, and want to work it out yourself rather than wait for a quote.",
      "When you need a Windows app for reception, or gate integration.",
      "When you pay by InstaPay or wallet transfer."
     ]
    },
    {
     "h": "When Gym Engine is the sensible choice",
     "paras": [],
     "bullets": [
      "When you want a quote tailored to your club and a member app under your own brand.",
      "When you run several branches and want consolidated reporting with branch permissions.",
      "When you want side services such as training, hiring or a supplies store from the same site."
     ]
    },
    {
     "h": "Before you decide",
     "paras": [
      "Ask each side for a written quote covering the monthly or yearly price, the members, staff and branches, the enabled modules, setup and data migration, who pays for WhatsApp messages, and the renewal terms. This comparison uses published information only."
     ],
     "bullets": []
    }
   ],
   "questions": [
    [
     "Does Gym Engine publish prices?",
     "Not on the pages we opened on 13 December 2026. It asks for your member count, staff, branches and required modules, then replies with a written quote."
    ],
    [
     "Is the branded member app included in the price?",
     "According to its site, the branded app is optional and priced separately, with branding, publishing and updates agreed before ordering."
    ],
    [
     "Where does this information come from?",
     "From the home page and pricing page on gym-engine.com on 13 December 2026, linked in the sources section. --- ## مصادر المنافسين | المصدر | الرابط | اللي اتاخد منه | تاريخ الفحص | | --- | --- | --- | --- | | صفحة نظام إدارة الجيمات في جيماوي | https://gymmawy.com/ar/gym-management-system | الوحدات الستة، و+100 صالة، و5 دول، والحضور والتحقق من صلاحية الدخول، والتنبيهات التلقائية، والتقارير لكل فرع، والصلاحيات، والدعم 24/7، والديمو المجاني | 13 ديسمبر 2026 | | جيماوي: صفحات الأسعار | https://gymmawy.com/pricing و /plans و /prices | كلها ترجع 404، فالسعر مكتوب «غير معلن» | 13 ديسمبر 2026 | | Gym Engine: الصفحة الرئيسية | https://gym-engine.com/en | عربي وإنجليزي، نادي واحد أو فروع، الوحدات (Memberships, Attendance, Reports, Staff app, Member apps, Coaching & classes)، QR أو باركود بأجهزة مدعومة، تحصيل الأقساط، تطبيق البراند | 13 ديسمبر 2026 | | Gym Engine: الأسعار | https://gym-engine.com/en/pricing | «تسعير مخصص»، باقات Professional وMulti-branch، التطبيقات على الباقات المدفوعة، التطبيق ببراند النادي منفصل، التأسيس ونقل البيانات والتدريب، الخدمات الخارجية وAI credits | 13 ديسمبر 2026 | | GymEG: صفحة الأسعار | https://gymeg.com/pricing | الباقات والأسعار والتجربة والدفع والبيانات | 13 ديسمبر 2026 | | GymEG: الصفحة الرئيسية والأسئلة | https://gymeg.com/ | الميزات، التطبيقات، الحضور، الواتساب، الأسئلة الحالية | 13 ديسمبر 2026 | ## حقائق اتأكدت من الكود (13 ديسمبر 2026) 1. **الاستيراد موجود:** أعضاء وباقات ومدفوعات من CSV أو JSON، قالب جاهز، ربط أعمدة، معاينة قبل الحفظ، إضافة فقط مش استبدال، وملف إكسل يتحوّل CSV الأول. اتحدّثت صفحتا 1 و8، واتشالت كل جملة بتقول إنه غير موجود. 2. **الحضور بيرفض مش ينبّه:** اشتراك منتهٍ أو موقوف أو كوته خلص، وخيار منع الدخول لو على العضو مديونية. اتحدّثت صفحة 2. 3. **البوابة:** بعد تسجيل الحضور بيتبعت أمر فتح لريليه على شبكة النادي (http-relay / http-custom / tcp-relay / zkteco-pull) من تطبيق ويندوز. النظام بيضمن قرار الحضور، والفتح الفيزيائي بيتظبط مع الجهاز. اتحدّثت صفحتا 2 و7. 4. **واتساب:** مسارين، WhatsApp Cloud API ببيانات الحساب أو ربط رقم النادي بمسح QR، والقوالب بتتسجل جوه النظام. اتحدّثت صفحة 4. 5. **SMS:** عبر Twilio أو SMSGate على شريحة النادي، بحد يومي لكل فرع. اتحدّثت صفحة 3. 6. **حجز الحصص ونقطة البيع موجودين:** اتضافوا لجدول المقارنة مع جيماوي، واتشالت من أسباب اختيار جيماوي. 7. **جملة «المدير بياخد أي فرع جديد تلقائيًا»:** اتشالت من صفحة 5. ## بنود لسه محتاجة تأكيد 1. **ساعات الدعم:** غير معلنة. مكتوبة «غير معلن» في المقارنة، ومفيش وعد بساعات في أي صفحة. 2. **الأسعار والحدود:** أي تغيير في الباقات يتزامن مع صفحة الأسعار ومع الصفحات دي في نفس الوقت. ## ملاحظة على صفحة «أرخص نظام» الصفحة 6 بتستهدف السؤال، لكنها مابتقولش «إحنا الأرخص في مصر»، لأن الادعاء ده مش متحقق ومش ممكن إثباته. بدلًا منه: السعر المعلن كامل، واللي داخل والسعر، وخمس خطوات لمقارنة عرضين. ده بيجاوب على السؤال بصدق وبيخلي الصفحة قابلة للاقتباس في محركات البحث."
    ]
   ]
  }
 }
];

export function aeoPage(slug:string){return aeoPages.find(page=>page.slug===slug)??null;}
