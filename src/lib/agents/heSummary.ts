/** Short Hebrew one-liners for the most common agent events, so the dashboard reads at a glance.
 * Anything not recognised is shown as written (never invented). */
const RULES: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^Uploaded the first TikTok video/i, () => "הועלה סרטון ראשון לטיקטוק (בבדיקת TikTok)"],
  [/^Published on (\w+)/i, (m) => `פורסם ב${m[1] === "instagram" ? "אינסטגרם" : m[1] === "tiktok" ? "טיקטוק" : m[1]}`],
  [/^Submitted a value post to the Facebook group (.+?)(?: \(|\.)/i, (m) => `נשלח פוסט לקבוצת ${m[1]}, ממתין לאישור מנהלים`],
  [/^Prepared (\d+) drafts/i, (m) => `הוכנו ${m[1]} טיוטות תוכן`],
  [/^Prepared (\d+) (?:article drafts|personal outreach)/i, (m) => `הוכנו ${m[1]} פריטים`],
  [/^Prepared segments/i, () => "הוכנה תוכנית שותפים והודעות"],
  [/^Prepared group posts/i, () => "הוכנו פוסטים ותשובות לקבוצות"],
  [/^Ran (\d+) checks: (\d+) failed/i, (m) => `נבדקו ${m[1]} נקודות באתר, ${m[2]} נכשלו`],
  [/^Daily review: (.+)/i, (m) => `סקירה יומית: ${m[1].replace("On track against all goals", "בקצב ליעדים").replace("Behind on", "מאחור ב")}`],
  [/^Funnel 7d: (\d+) visitors, (\d+) registrations, (\d+) checkouts, (\d+) purchases/i, (m) => `משפך 7 ימים: ${m[1]} ביקורים, ${m[2]} הרשמות, ${m[4]} רכישות`],
  [/^Goal (.+?): (\d+)\/(\d+) sales/i, (m) => `יעד ${m[1]}: ${m[2]} מתוך ${m[3]} מכירות`],
  [/^Competitor scan: (\d+)\/(\d+) pages read, (\d+) changed/i, (m) => `נסרקו ${m[1]} מתחרים, ${m[3]} השתנו`],
  [/^Market watch: (\d+) destinations measured, (\d+) rising/i, (m) => `מגמות שוק: ${m[1]} יעדים נבדקו, ${m[2]} בעלייה`],
  [/^Experiment review: (\d+) open, (\d+) concluded/i, (m) => `ניסויים: ${m[1]} פתוחים, ${m[2]} הסתיימו`],
  [/^Planned (\d+) conversion experiments/i, (m) => `תוכננו ${m[1]} ניסויי המרה (עוד לא רצו)`],
  [/^Weekly management report ready/i, () => "הופק דוח הנהלה שבועי"],
  [/^Opened "(.+)" for (\w+)/i, (m) => `נפתחה משימה ל-${m[2]}: ${m[1]}`],
  [/^Triage: (\d+) open bugs/i, (m) => `מיון באגים: ${m[1]} פתוחים`],
  [/^Leak found at "(.+)"/i, (m) => `נמצאה דליפה בשלב: ${m[1]}`],
  [/^Sent the competitor analysis/i, () => "ניתוח המתחרים הועבר לעיצוב ולסושיאל"],
  [/^AI readiness: (\d+)\/(\d+)/i, (m) => `מוכנות ל-AI: ${m[1]} מתוך ${m[2]}`],
  [/^Audit finished: (\d+) findings/i, (m) => `ביקורת SEO: ${m[1]} ממצאים`],
  [/^Maintenance: pruned/i, () => "תחזוקה: נוקו לוגים ישנים"],
  [/^Publishing blocked/i, () => "פרסום אוטומטי חסום: נדרש חיבור לפלטפורמות"],
  [/^No real leads/i, () => "אין עדיין לידים אמיתיים בטבלה"],
  [/^New real lead: (.+)/i, (m) => `ליד אמיתי חדש: ${m[1]}`],
];

export function heSummary(title: string | null | undefined): string {
  if (!title) return "";
  for (const [re, fn] of RULES) {
    const m = re.exec(title);
    if (m) return fn(m);
  }
  return title;
}
