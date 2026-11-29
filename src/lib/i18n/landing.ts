import type { Lang } from "@/lib/i18n/dictionary";

/** All copy of the public landing page (/) and of the "buy this country" gate. One country = one one-time payment. */

export type LandingCopy = ReturnType<typeof buildHe>;

const price = (lang: Lang) => (lang === "en" ? "{P}" : "{P}");

function buildHe() {
  return {
    dir: "rtl" as "rtl" | "ltr",
    brand: "טראבי",
    nav: { destinations: "יעדים", features: "מה מקבלים", how: "איך זה עובד", faq: "שאלות", contact: "צור קשר", login: "התחברות", myMap: "המפה שלי" },
    hero: {
      titleA: "תנחתו כשהכל כבר מתוכנן.",
      titleB: "{P} בלבד.",
      sub: "המפה, המסלול והעוזר החכם של המדינה שלכם - במקום אחד. בלי 14 לשוניות פתוחות, בלי לחפש בקבוצות, בלי לפספס את המקום הכי טוב.",
      chips: ["{P} חד פעמי · בלי מנוי", "הגישה שלכם לתמיד", "כניסה מיד אחרי התשלום"],
      cta: "אני רוצה את המפה שלי",
    },
    promo: { text: "⚡ {P} בלבד למדינה - פחות מארוחה אחת בחו״ל. והגישה נשארת שלכם לתמיד.", cta: "בחרו מדינה" },
    loved: { title: "היעדים הכי מבוקשים ✨", buy: "קבלו את המפה", cta: "קבלו את המפה · {P}" },
    offer: {
      title: "כל מה שמקבלים ב-{P}",
      sub: "תשלום אחד. כל האפליקציה למדינה שבחרתם.",
      items: [
        "המפה המלאה: מאות נקודות מומלצות לפי קטגוריות - אוכל, אטרקציות, טבע",
        "מסלול יום-יום עם זמני הליכה ומרחקים - בלי לבזבז שעות על תכנון",
        "טראבי, העוזר החכם: שואלים בעברית, מקבלים מקום אמיתי לידכם (3 שימושי AI)",
        "שיחון בשפה המקומית עם הקראה - מסתדרים בכל מסעדה",
        "עובד גם בלי אינטרנט - המפה שמורה אצלכם במכשיר",
        "אלבום, הוצאות ורשימת ציוד - הכל במקום אחד",
      ],
      price: "{P}",
      priceNote: "תשלום חד פעמי · למדינה",
      perDay: "בטיול של שבוע זה {P7} ליום.",
      compare: "פחות מארוחת צהריים אחת בחו״ל - וזה מונע ממכם לפספס את המקום שכולם מדברים עליו.",
      trust: ["🔒 תשלום מאובטח", "♾️ גישה לתמיד", "🚫 בלי מנוי ובלי חיוב חוזר", "⚡ כניסה מיד אחרי התשלום"],
      cta: "אני רוצה את המפה שלי",
    },
    sticky: { text: "{P} · כל המדינה במקום אחד", cta: "בחרו מדינה" },
    pricing: {
      title: "כמה מדינות בטיול? ככה זה יוצא יותר זול",
      sub: "תשלום אחד לכל החבילה. כל מדינה נשארת שלכם לתמיד, עם 3 שימושי AI משלה.",
      how: "בחרו מדינות בכרטיסים למטה ולחצו על ״הוסיפו לחבילה״. המחיר מתעדכן מיד.",
      cta: "בחרו מדינות",
      badge: "הכי משתלם",
      one: "מדינה אחת",
      forOne: "לטיול ליעד אחד",
      many: ["", "", "חבילת שתי מדינות", "חבילת שלוש מדינות", "חבילת ארבע מדינות", "חבילת חמש מדינות"],
      perCountry: "למדינה",
      saveWord: "חוסכים",
      cards: [] as { count: number; name: string; price: string; per: string; save: string; badge: string; highlight: boolean }[],
    },
    bundle: {
      add: "＋ הוסיפו לחבילה",
      added: "✓ בחבילה",
      full: "החבילה מלאה",
      barCount: ["מדינה אחת בחבילה", "שתי מדינות בחבילה", "שלוש מדינות בחבילה", "ארבע מדינות בחבילה", "חמש מדינות בחבילה"],
      total: "סה״כ",
      saveWord: "חוסכים",
      nudge: "עוד מדינה אחת ב-{X} בלבד",
      cta: "לתשלום",
      clear: "ניקוי",
    },
    kinds: {
      title: "ככה נראה טיול בלי בלגן",
      sub: "שלושה דברים שישנו לכם את הטיול - וכולם כלולים.",
      cards: [
        {
          color: "#FEF3B5",
          badge: "הכי פופולרי",
          title: "המפה",
          tag: "כל מה שכדאי לראות, במקום אחד",
          bullets: ["מאות נקודות מומלצות: אטרקציות, אוכל, בתי קפה, טבע", "סינון לפי קטגוריה, תמונות וקישור ישיר לניווט", "טרקים מומלצים על המפה", "שמירה אופליין - בלי אינטרנט בחו״ל", "הוסיפו ריל או טיקטוק ששמרתם ישר למפה"],
          image: "/landing/map.jpg",
        },
        {
          color: "#CFF5DA",
          title: "המסלול",
          tag: "יום אחרי יום, בלי לבזבז זמן",
          bullets: ["בונים מסלול ימים: גוררים נקודות ומקבלים זמני הליכה ומרחקים", "בנייה בהחלקה - מאשרים/דוחים הצעות עד שהמסלול מוכן", "שיתוף המסלול עם החברים", "אלבום תמונות, הוצאות ורשימת ציוד לטיסה"],
          image: "/landing/route.jpg",
        },
        {
          color: "#CDE6FF",
          title: "טראבי - העוזר שלכם",
          tag: "שואלים בעברית ומקבלים נקודות אמיתיות",
          bullets: ["״בית קפה טוב לידי?״ - תשובה לפי המיקום שלכם", "המלצות מתוך הנקודות שבמפה, לא ממצאים", "טראבי לייב: מה לעשות עכשיו, ומזג האוויר", "שיחון בשפה המקומית עם הקראה", "3 שימושי AI כלולים בכל מדינה"],
          image: "/landing/chat.jpg",
        },
      ],
      cta: "אני רוצה את המפה שלי",
    },
    story: {
      title: "כמה זמן אתם מוכנים לבזבז על תכנון?",
      body: ["הטיול הממוצע מתחיל ב-14 לשוניות פתוחות, שלוש רשימות בווטסאפ ועוד צילומי מסך של פוסטים שהבטחתם לעצמכם לבדוק - ובסוף מגלים שפספסתם את המקום הכי טוב.", "טראבי אוספת הכל למפה אחת: מה שכדאי לראות, איפה לאכול, איך להגיע ומה לעשות היום. אתם מגיעים, פותחים - ויודעים לאן ללכת."],
      bullets: ["חוסכים שעות של חיפוש וקריאת פורומים", "לא מפספסים את המקומות שבאמת שווים", "עובד גם כשאין קליטה"],
      cta: "אני רוצה את המפה שלי",
    },
    stats: { pois: "נקודות עניין", destinations: "מדינות ויעדים", price: "חד פעמי למדינה" },
    banners: {
      live: { title: "טראבי לייב 🧭", body: "מה פתוח עכשיו, מה לידכם ומה מזג האוויר - הכל במסך אחד כשאתם בדרך.", cta: "לראות איך" },
      phrase: { title: "שיחון בשפה המקומית 🗣️", body: "המשפטים שבאמת צריך - עם הקראה בשפה של המדינה.", cta: "לבחירת מדינה" },
    },
    all: { title: "בחרו את היעד שלכם", available: "יעדים זמינים · {P} לכל אחד", more: "הצגת עוד יעדים", less: "הצגת פחות", from: "{P} חד פעמי", points: "נקודות", get: "אני רוצה את המפה" },
    missing: { title: "לא מצאתם את היעד שלכם? 🌍", body: "ספרו לנו לאן אתם נוסעים - נוסיף את היעדים שהכי מבקשים.", cta: "ספרו לנו" },
    english: { title: "טראבי זמין גם באנגלית 🇬🇧", body: "אפשר להחליף שפה בכל רגע - מתאים גם לחברים שלא קוראים עברית.", cta: "ל-English" },
    big: { title: "המדינה הכי מבוקשת", cta: "לפתוח את המפה" },
    how: {
      title: "איך זה עובד?",
      steps: [
        { icon: "🌍", title: "בוחרים מדינה", body: "עוברים על היעדים ובוחרים את זה שאתם נוסעים אליו." },
        { icon: "💳", title: "משלמים {P} פעם אחת", body: "תשלום מאובטח. בלי מנוי, בלי חיוב חודשי." },
        { icon: "🗺️", title: "נכנסים ישר למפה", body: "אחרי התשלום מועברים אוטומטית למפה של המדינה, עם המשתמש שלכם." },
      ],
    },
    features: {
      title: "ועוד כל מה שהאפליקציה יודעת לעשות",
      items: [
        { icon: "🗺️", title: "מפה אינטראקטיבית", body: "נקודות לפי קטגוריות, תמונות, שעות וקישור לניווט." },
        { icon: "🥾", title: "טרקים מומלצים", body: "מסלולי הליכה נבחרים, ישר על המפה." },
        { icon: "🗓️", title: "מסלול יום-יום", body: "בונים ימים, רואים מרחקים וזמני הליכה בין הנקודות." },
        { icon: "🤖", title: "טראבי AI", body: "שאלו בעברית וקבלו המלצות מבוססות על הנקודות שבמפה. 3 שימושים כלולים." },
        { icon: "📲", title: "שמרו מריל או טיקטוק", body: "משתפים פוסט לטראבי והמקום נוסף למפה שלכם." },
        { icon: "🗣️", title: "שיחון", body: "משפטים שימושיים בשפה המקומית, עם הקראה." },
        { icon: "📸", title: "אלבום הטיול", body: "מצלמים ושומרים רגעים במקום אחד, אפשר לשתף." },
        { icon: "💸", title: "הוצאות ותקציב", body: "מתעדים הוצאות ומחלקים בין החברים." },
        { icon: "🧳", title: "רשימת ציוד", body: "צ׳ק-ליסט לפני הטיסה, כולל מה להזמין מראש." },
        { icon: "🌦️", title: "מזג אוויר", body: "התחזית ליעד, כדי לתכנן את היום." },
        { icon: "📶", title: "עובד אופליין", body: "שומרים את המפה למכשיר ומנווטים גם בלי אינטרנט." },
        { icon: "👥", title: "תכנון משותף", body: "מוסיפים נקודות, מצביעים ומתכננים ביחד." },
      ],
    },
    chat: {
      title: "קבוצת הווטסאפ של הטיול 💬",
      sub: "המחשה: כך זה נראה לפני ואחרי טראבי",
      before: "לפני",
      after: "אחרי",
      beforeMsgs: ["מישהו יודע איפה אוכלים טוב שם?", "שמרתי ריל, רגע אני מחפש אותו...", "מה כבר סגרנו ליום שלישי?", "יש לינק למסעדה ההיא?"],
      afterMsgs: ["פתחו את הטראבי 🧭", "הכל על המפה: אוכל, אטרקציות, המסלול", "שיתפתי את הריל - הנקודה כבר במפה ✅", "יום שלישי: מסלול מוכן, 3 תחנות"],
    },
    faq: {
      title: "שאלות ותשובות",
      items: [
        { q: "כמה זה עולה?", a: "{P} למדינה, בתשלום אחד. אין מנוי ואין חיוב חוזר. בטיול של שבוע זה {P7} ליום." },
        { q: "למה זה שווה את זה?", a: "כי במקום שעות של חיפוש וקריאה, אתם מקבלים מפה מסודרת שמראה מה שווה לראות ואיפה לאכול - ולא מפספסים את הדברים שבגללם נסעתם." },
        { q: "מה כלול ב-{P}?", a: "כל האפליקציה למדינה שבחרתם: מפה, מסלול, טראבי לייב, שיחון, אלבום, הוצאות, רשימת ציוד ועוד. הגישה למדינה נשארת לתמיד." },
        { q: "מה זה ״3 שימושי AI״?", a: "כל מדינה כוללת 3 שימושים בתכונות ה-AI (שאלה לטראבי, הצעות מקומות, בניית מסלול חכמה). כל שאר האפליקציה ללא הגבלה." },
        { q: "מה קורה אחרי התשלום?", a: "מועברים אוטומטית ישר למפה של המדינה ששילמתם עליה, עם המשתמש שלכם. אפשר לחזור אליה בכל רגע." },
        { q: "אפשר לראות את האפליקציה לפני שקונים?", a: "אפשר לראות כאן את המסכים, את היעדים ואת הפיצ׳רים. הכניסה לאפליקציה עצמה נפתחת אחרי רכישת מדינה." },
        { q: "רוצים כמה מדינות?", a: "כן. {BUNDLES} אפשר גם להוסיף מדינה נוספת בכל רגע." },
        { q: "זה עובד בלי אינטרנט?", a: "כן, אפשר לשמור את המפה למכשיר ולהשתמש בה גם בלי קליטה." },
        { q: "יש בעיה או שאלה?", a: "כתבו לנו מהטופס למטה ונחזור אליכם." },
      ],
    },
    world: { title: "איזה יעדים יש לנו?", sub: "המדינות המסומנות כבר זמינות באפליקציה" },
    contact: { title: "יש לכם שאלה? נשמח לשמוע", sub: "כתבו לנו ונחזור אליכם.", name: "שם", email: "אימייל", msg: "הודעה", send: "פתיחת מייל לשליחה" },
    final: { title: "הטיול הבא שלכם יכול להיות בלי בלגן", body: "בחרו מדינה, שלמו {P} פעם אחת - ותיכנסו ישר למפה שלכם. בלי מנוי, בלי הפתעות.", cta: "אני רוצה את המפה שלי" },
    footer: { tagline: "המפה שמארגנת את הטיול שלכם.", explore: "גלו", account: "חשבון", legal: "משפטי", destinations: "יעדים", guide: "מדריך", myAccount: "החשבון שלי", delete: "מחיקת חשבון", privacy: "מדיניות פרטיות", contact: "צור קשר", rights: "כל הזכויות שמורות" },
    gate: {
      kicker: "המפה של",
      title: (name: string) => `המפה המלאה של ${name}`,
      sub: "האפליקציה נפתחת אחרי רכישה. הנה מה שמחכה לכם בפנים:",
      price: `${price("he")} חד פעמי`,
      priceNote: "תשלום אחד · בלי מנוי · גישה לתמיד · כניסה מיד",
      buy: "אני רוצה את המפה",
      buyLoggedOut: "אני רוצה את המפה - הרשמה מהירה",
      loginHint: "כבר רכשתם?",
      login: "התחברות",
      all: "לכל היעדים",
      includes: ["מפה עם מאות נקודות מומלצות", "מסלול יום-יום ושיתוף עם חברים", "טראבי AI - 3 שימושים כלולים", "שיחון, אלבום, הוצאות, רשימת ציוד, מזג אוויר", "עובד גם אופליין"],
    },
  };
}

function buildEn(): LandingCopy {
  return {
    dir: "ltr",
    brand: "Travi",
    nav: { destinations: "Destinations", features: "What you get", how: "How it works", faq: "FAQ", contact: "Contact", login: "Log in", myMap: "My map" },
    hero: {
      titleA: "Land with the trip already planned.",
      titleB: "Just {P}.",
      sub: "The map, the route and the smart assistant for your country - in one place. No 14 open tabs, no digging through group chats, no missing the best spot.",
      chips: ["{P} one-time · no subscription", "Yours forever", "Instant access after payment"],
      cta: "I want my map",
    },
    promo: { text: "⚡ Just {P} per country - less than one meal abroad. And it's yours forever.", cta: "Choose a country" },
    loved: { title: "The most requested destinations ✨", buy: "Get the map", cta: "Get the map · {P}" },
    offer: {
      title: "Everything you get for {P}",
      sub: "One payment. The whole app for the country you pick.",
      items: [
        "The full map: hundreds of recommended spots by category - food, sights, nature",
        "A day-by-day route with walking times and distances - no hours lost planning",
        "Travi, the smart assistant: ask in plain language, get a real place near you (3 AI uses)",
        "A phrasebook in the local language with audio - order in any restaurant",
        "Works offline - the map is saved on your device",
        "Album, expenses and a packing list - all in one place",
      ],
      price: "{P}",
      priceNote: "One-time payment · per country",
      perDay: "On a one-week trip that's {P7} a day.",
      compare: "Less than one lunch abroad - and it keeps you from missing the spot everyone talks about.",
      trust: ["🔒 Secure payment", "♾️ Yours forever", "🚫 No subscription, no recurring charge", "⚡ Instant access after payment"],
      cta: "I want my map",
    },
    sticky: { text: "{P} · a whole country in one place", cta: "Choose a country" },
    pricing: {
      title: "Several countries on the trip? It gets cheaper",
      sub: "One payment for the whole bundle. Every country stays yours forever, with its own 3 AI uses.",
      how: "Pick countries on the cards below and tap \"Add to bundle\". The price updates instantly.",
      cta: "Pick countries",
      badge: "Best value",
      one: "One country",
      forOne: "for a single destination",
      many: ["", "", "Two country bundle", "Three country bundle", "Four country bundle", "Five country bundle"],
      perCountry: "per country",
      saveWord: "Save",
      cards: [] as { count: number; name: string; price: string; per: string; save: string; badge: string; highlight: boolean }[],
    },
    bundle: {
      add: "＋ Add to bundle",
      added: "✓ In bundle",
      full: "Bundle full",
      barCount: ["1 country in your bundle", "2 countries in your bundle", "3 countries in your bundle", "4 countries in your bundle", "5 countries in your bundle"],
      total: "Total",
      saveWord: "You save",
      nudge: "One more country for just {X}",
      cta: "Checkout",
      clear: "Clear",
    },
    kinds: {
      title: "What a trip without the chaos looks like",
      sub: "Three things that change your trip - all included.",
      cards: [
        {
          color: "#FEF3B5",
          badge: "Most popular",
          title: "The map",
          tag: "Everything worth seeing, in one place",
          bullets: ["Hundreds of recommended spots: sights, food, cafés, nature", "Filter by category, photos and one-tap navigation", "Recommended trails on the map", "Offline saving - no data needed abroad", "Add a Reel or TikTok you saved straight to the map"],
          image: "/landing/map.jpg",
        },
        {
          color: "#CFF5DA",
          title: "The route",
          tag: "Day after day, no wasted time",
          bullets: ["Build day routes: drag spots and get walking times and distances", "Swipe builder - accept/skip suggestions until the route is ready", "Share the route with your friends", "Photo album, expenses and a packing list"],
          image: "/landing/route.jpg",
        },
        {
          color: "#CDE6FF",
          title: "Travi - your assistant",
          tag: "Ask in plain language, get real places",
          bullets: ["\"A good café near me?\" - answered from your location", "Recommendations come from the spots on the map", "Travi Live: what to do now, plus the weather", "A phrasebook in the local language with audio", "3 AI uses included in every country"],
          image: "/landing/chat.jpg",
        },
      ],
      cta: "I want my map",
    },
    story: {
      title: "How much time are you willing to waste on planning?",
      body: ["The average trip starts with 14 open tabs, three WhatsApp lists and screenshots of posts you promised yourself you'd check - and you still end up missing the best spot.", "Travi gathers it all into one map: what to see, where to eat, how to get there and what to do today. You arrive, open it - and know where to go."],
      bullets: ["Saves hours of searching and reading forums", "You don't miss the places that are really worth it", "Works even with no signal"],
      cta: "I want my map",
    },
    stats: { pois: "points of interest", destinations: "countries & destinations", price: "one-time per country" },
    banners: {
      live: { title: "Travi Live 🧭", body: "What's open now, what's near you and the weather - all on one screen while you're out.", cta: "See how" },
      phrase: { title: "A phrasebook in the local language 🗣️", body: "The phrases you really need - with audio in the country's language.", cta: "Choose a country" },
    },
    all: { title: "Choose your destination", available: "destinations available · {P} each", more: "Show more destinations", less: "Show fewer", from: "{P} one-time", points: "spots", get: "I want the map" },
    missing: { title: "Can't find your destination? 🌍", body: "Tell us where you're headed - we add the most requested ones.", cta: "Tell us" },
    english: { title: "Travi also speaks Hebrew 🇮🇱", body: "Switch language any time - great for friends who prefer another language.", cta: "עברית" },
    big: { title: "The most requested country", cta: "Open the map" },
    how: {
      title: "How does it work?",
      steps: [
        { icon: "🌍", title: "Pick a country", body: "Browse the destinations and choose the one you're travelling to." },
        { icon: "💳", title: "Pay {P} once", body: "Secure payment. No subscription, no monthly charge." },
        { icon: "🗺️", title: "Jump straight into the map", body: "After paying you're taken automatically to that country's map, signed in as you." },
      ],
    },
    features: {
      title: "Plus everything else the app can do",
      items: [
        { icon: "🗺️", title: "Interactive map", body: "Spots by category, photos, hours and a navigation link." },
        { icon: "🥾", title: "Recommended trails", body: "Hand-picked walking routes, right on the map." },
        { icon: "🗓️", title: "Day-by-day route", body: "Build days, see distances and walking times between spots." },
        { icon: "🤖", title: "Travi AI", body: "Ask in plain language and get recommendations grounded in the map's spots. 3 uses included." },
        { icon: "📲", title: "Save from Reels & TikTok", body: "Share a post to Travi and the place is added to your map." },
        { icon: "🗣️", title: "Phrasebook", body: "Useful phrases in the local language, with audio." },
        { icon: "📸", title: "Trip album", body: "Capture and keep moments in one place, shareable." },
        { icon: "💸", title: "Expenses & budget", body: "Log expenses and split them among friends." },
        { icon: "🧳", title: "Packing list", body: "A pre-flight checklist, including what to book ahead." },
        { icon: "🌦️", title: "Weather", body: "The forecast for your destination, to plan the day." },
        { icon: "📶", title: "Works offline", body: "Save the map to your device and navigate with no internet." },
        { icon: "👥", title: "Plan together", body: "Add spots, vote and plan with your friends." },
      ],
    },
    chat: {
      title: "The trip's WhatsApp group 💬",
      sub: "An illustration: before and after Travi",
      before: "Before",
      after: "After",
      beforeMsgs: ["Does anyone know where to eat well there?", "I saved a reel, hold on let me find it...", "What did we settle on for Tuesday?", "Is there a link to that restaurant?"],
      afterMsgs: ["Open Travi 🧭", "It's all on the map: food, sights, the route", "I shared the reel - the spot is already on the map ✅", "Tuesday: route ready, 3 stops"],
    },
    faq: {
      title: "Questions & answers",
      items: [
        { q: "How much does it cost?", a: "{P} per country, in a single payment. There's no subscription and no recurring charge. On a one-week trip that's {P7} a day." },
        { q: "Why is it worth it?", a: "Because instead of hours of searching and reading, you get an organised map of what's worth seeing and where to eat - so you don't miss the things you travelled for." },
        { q: "What's included in {P}?", a: "The whole app for the country you pick: map, route, Travi Live, phrasebook, album, expenses, packing list and more. Access to that country stays forever." },
        { q: "What are the \"3 AI uses\"?", a: "Each country includes 3 uses of the AI features (asking Travi, place suggestions, the smart route builder). Everything else in the app is unlimited." },
        { q: "What happens after I pay?", a: "You're taken automatically to the map of the country you paid for, signed in as you. You can come back any time." },
        { q: "Can I see the app before buying?", a: "You can see the screens, the destinations and the features here. The app itself opens after you buy a country." },
        { q: "Want several countries?", a: "Yes. {BUNDLES} You can also add another country any time." },
        { q: "Does it work without internet?", a: "Yes - save the map to your device and use it with no signal." },
        { q: "A problem or a question?", a: "Write to us with the form below and we'll get back to you." },
      ],
    },
    world: { title: "Which destinations do we have?", sub: "Highlighted countries are already available in the app" },
    contact: { title: "Have a question? We'd love to hear it", sub: "Write to us and we'll get back to you.", name: "Name", email: "Email", msg: "Message", send: "Open email to send" },
    final: { title: "Your next trip can be chaos-free", body: "Pick a country, pay {P} once - and step straight into your map. No subscription, no surprises.", cta: "I want my map" },
    footer: { tagline: "The map that organises your trip.", explore: "Explore", account: "Account", legal: "Legal", destinations: "Destinations", guide: "Guide", myAccount: "My account", delete: "Delete account", privacy: "Privacy policy", contact: "Contact", rights: "All rights reserved" },
    gate: {
      kicker: "The map of",
      title: (name: string) => `The full map of ${name}`,
      sub: "The app opens after purchase. Here's what's waiting inside:",
      price: `${price("en")} one-time`,
      priceNote: "One payment · no subscription · yours forever · instant access",
      buy: "I want the map",
      buyLoggedOut: "I want the map - quick sign-up",
      loginHint: "Already bought it?",
      login: "Log in",
      all: "All destinations",
      includes: ["A map with hundreds of recommended spots", "Day-by-day route, shareable with friends", "Travi AI - 3 uses included", "Phrasebook, album, expenses, packing list, weather", "Works offline too"],
    },
  };
}

import { DEFAULT_PRICING, GUARDRAILS, formatIlsShort, maxCount, priceForCount, priceTokens, savingsForCount, type PricingData } from "@/lib/pricingCore";

function fill<T>(v: T, tokens: Record<string, string>): T {
  if (typeof v === "string") {
    let s: string = v;
    for (const [k, val] of Object.entries(tokens)) s = s.split(k).join(val);
    return s as unknown as T;
  }
  if (Array.isArray(v)) return v.map((x) => fill(x, tokens)) as unknown as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, fill(x, tokens)])) as T;
  return v; // functions and numbers stay as they are
}

/** Landing copy with the LIVE pricing (from the database, changeable by the agents) and any copy overrides they set. */
export function getLandingCopy(lang: Lang, pricing: PricingData = DEFAULT_PRICING): LandingCopy {
  const base = lang === "en" ? buildEn() : buildHe();
  const tokens = priceTokens(pricing);
  const he = lang !== "en";
  const names = base.pricing.many;
  const bundlesText = pricing.tiers
    .map((x) => (he ? `${names[x.count]?.replace("חבילת ", "") ?? x.count + " מדינות"} ב-${formatIlsShort(x.cents)} (${formatIlsShort(Math.round(x.cents / x.count))} למדינה)` : `${x.count} countries for ${formatIlsShort(x.cents)} (${formatIlsShort(Math.round(x.cents / x.count))} each)`))
    .join(he ? ", " : ", ");
  tokens["{BUNDLES}"] = he ? `אפשר לקנות חבילות: ${bundlesText}.` : `Bundles available: ${bundlesText}.`;
  tokens["{MAX}"] = String(maxCount(pricing));
  const copy = fill(base, tokens);

  const tiers = [1, ...pricing.tiers.map((x) => x.count).sort((a, b) => a - b)];
  copy.pricing.cards = tiers.map((n) => ({
    count: n,
    name: n === 1 ? copy.pricing.one : copy.pricing.many[n] ?? `${n}`,
    price: formatIlsShort(priceForCount(pricing, n)),
    per: n === 1 ? copy.pricing.forOne : `${formatIlsShort(Math.round(priceForCount(pricing, n) / n))} ${copy.pricing.perCountry}`,
    save: n === 1 ? "" : `${copy.pricing.saveWord} ${formatIlsShort(savingsForCount(pricing, n))}`,
    badge: n === pricing.highlightCount ? copy.pricing.badge : "",
    highlight: n === pricing.highlightCount,
  }));

  const o = pricing.copy?.[he ? "he" : "en"];
  if (o?.heroA) copy.hero.titleA = fill(o.heroA, tokens);
  if (o?.heroB) copy.hero.titleB = fill(o.heroB, tokens);
  if (o?.heroSub) copy.hero.sub = fill(o.heroSub, tokens);
  if (o?.promo) copy.promo.text = fill(o.promo, tokens);
  void GUARDRAILS;
  return copy;
}
