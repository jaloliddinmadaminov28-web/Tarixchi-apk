# Tarixchi 2.0

Barcha fanlar uchun o'quv platformasi (≈500 foydalanuvchi). Testlar, xatolar daftari, dinor iqtisodiyoti, Bellashuv, AI ustoz (matn + ovoz), ustoz paneli.

## Tuzilma
| Qism | Joyi | Texnologiya |
|---|---|---|
| API | `backend/` → Cloudflare Worker `tarixchi-apk` | JS + D1 (`tarixchi2`) |
| Ilova | `web/` → Netlify `tarixchi2.netlify.app` | oddiy JS (build yo'q) |
| Android | `.github/workflows/build.yml` | Capacitor (saytni ochadi) |
| Eski ma'lumotni ko'chirish | `tools/convert-old-topics.mjs` | Node |

Kod `main` ga tushsa: Worker Cloudflare Builds orqali, sayt Netlify orqali o'zi yangilanadi.

## Maxfiy kalitlar (faqat Cloudflare → Worker → Settings → Variables and secrets, "Secret")
| Nomi | Nima uchun | Majburiy |
|---|---|---|
| `BOT_TOKEN` | Telegram bilan kirishni tekshirish | ha |
| `ADMIN_TG_ID` | admin bo'ladigan Telegram ID | ha |
| `GEMINI_API_KEY` | AI ustoz (matn) | AI ustoz uchun |
| `ELEVENLABS_API_KEY` | ovozli rejim | ixtiyoriy |

Ixtiyoriy oddiy o'zgaruvchilar: `GEMINI_MODEL`, `TUTOR_DAILY_LIMIT` (20), `VOICE_DAILY_LIMIT` (20), `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL` (`eleven_v3`), `ALLOWED_ORIGIN` (vergul bilan ajratilgan saytlar ro'yxati; `wrangler.toml` da).
Kalitlarni hech qachon kodga yoki chatga yozmang. Chatga tushib qolsa, darrov yangilang (Rotate).

## Dinor iqtisodiyoti
Test: to'g'ri javob +5 (mavzu/kuniga dastlabki 3 urinish), xatolar daftari +2. Pass Key 75. O'tkazma komissiyasi 1. Bellashuv: stavka 0/10/25/50, g'olib `2×stavka − 1` oladi, durang/muddat tugasa qaytadi. Reyting faqat test va xatolar uchun topilgan dinorni hisoblaydi.

## Ishga tushirish ro'yxati
1. @BotFather → `/setdomain` → `@Tarixchimiz558_bot` → `tarixchi2.netlify.app`.
2. Netlify `tarixchi2`: GitHub repo ulangan, Base va Publish directory = `web`, Build command bo'sh; Visitor access (SSO) o'chirilgan.
3. Cloudflare Worker secretlari (yuqoridagi jadval). `ADMIN_TG_ID` — o'zingizning Telegram ID'ingiz.
4. Telegram bilan kiring → admin bo'lasiz. Ustoz qo'shish: admin paneldan rolni `teacher` qiling.
5. Ustoz paneli → mavzu yarating → "Savol yuklash" (Excel/CSV). Eski savollar uchun: `node tools/convert-old-topics.mjs topics.json chiqish`.
6. APK: GitHub → Actions → "Build APK" → Run workflow (sayt manzili standart bo'yicha yangi sayt). Telefonda Telegram kirishi va mikrofonni sinab ko'ring.

## Ma'lum cheklovlar
- Telegram kirish vidjeti eski usul (legacy); Telegram uni yangi OIDC bilan almashtirishi mumkin.
- Android WebView ichida Telegram kirish oynasi (popup) ba'zi telefonlarda ochilmasligi mumkin: APKda albatta sinang.
- Eski ilovadagi dinor/ballar ism bo'yicha saqlangan (Telegram identifikatorisiz), shuning uchun avtomatik ko'chirilmaydi.
- AI ustoz va ovoz haqiqiy kalitlar bilan hali sinalmagan; ovozning o'zbek tilidagi sifatini tinglab baholang.

## Testlar
`cd backend && npm test` (27 ta), `node --test web/test` (6 ta).
