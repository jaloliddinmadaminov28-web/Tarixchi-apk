# Tarixchi 2.0

Barcha fanlar uchun o'quv platformasi (≈500 foydalanuvchi). Testlar, xatolar daftari, dinor iqtisodiyoti, Bellashuv, AI ustoz (matn + ovoz), ustoz paneli.

## Tuzilma
| Qism | Joyi | Texnologiya |
|---|---|---|
| API | `backend/` → Cloudflare Worker `tarixchi-apk` | JS + D1 (`tarixchi2`) |
| Ilova | `web/` → Cloudflare Worker (static assets): `https://tarixchi-apk.jaloliddinmadaminov28.workers.dev` | oddiy JS (build yo'q) |
| Android | `.github/workflows/build.yml` | Capacitor (saytni ochadi) |
| Eski ma'lumotni ko'chirish | `tools/convert-old-topics.mjs` | Node |

Kod `main` ga tushsa: Worker Cloudflare Builds orqali, sayt Netlify orqali o'zi yangilanadi.

## Maxfiy kalitlar (faqat Cloudflare → Worker → Settings → Variables and secrets, "Secret")
| Nomi | Nima uchun | Majburiy |
|---|---|---|
| `ADMIN_PASSWORD` | birinchi admin paroli (login: `admin`) | ha |
| `ADMIN_PANEL_PASSWORD` | Boshqaruv (admin) bo'limini ochadigan alohida parol | ha |
| `ELEVENLABS_API_KEY` | ovozli rejim | ixtiyoriy |

AI ustoz (matn) Cloudflare Workers AI da ishlaydi (`wrangler.toml` dagi `[ai]`), kalit kerak emas.

Kutubxona fayllari R2 omborida (`tarixchi2-files`) saqlanadi; bitta fayl 95 MB gacha, jami 9,5 GB.

Ixtiyoriy oddiy o'zgaruvchilar: `ADMIN_USERNAME` (admin), `PBKDF2_ITER` (parol heshi murakkabligi, 10000; Cloudflare "CPU time exceeded" xatosi chiqsa kamaytiring), `TUTOR_MODEL`, `TUTOR_DAILY_LIMIT` (20), `VOICE_DAILY_LIMIT` (20), `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL` (`eleven_v3`), `ALLOWED_ORIGIN` (vergul bilan ajratilgan saytlar ro'yxati; `wrangler.toml` da).
Kalitlarni hech qachon kodga yoki chatga yozmang. Chatga tushib qolsa, darrov yangilang (Rotate).

## Dinor iqtisodiyoti
Test: to'g'ri javob +5 (mavzu/kuniga dastlabki 3 urinish), xatolar daftari +2. Pass Key 75. O'tkazma komissiyasi 1. Bellashuv: stavka 0/10/25/50, g'olib `2×stavka − 1` oladi, durang/muddat tugasa qaytadi. Reyting faqat test va xatolar uchun topilgan dinorni hisoblaydi.

## Kirish (login + parol, Telegramsiz)
Ro'yxatdan o'tish yo'q: foydalanuvchilarni **admin** yaratadi. Admin paneli (pastki menyuda "Admin"): bitta foydalanuvchi yaratish, sinfni ism ro'yxati bo'yicha birdaniga yaratish (login va parol avtomatik, bir martalik ko'rsatiladi, nusxalash/CSV), parolni qayta berish, bloklash, rolni o'zgartirish. Foydalanuvchi o'z parolini Profil (👤) sahifasida almashtiradi. Bir loginga 8 ta xato urinishdan keyin 15 daqiqa qulflanadi.
Telegram orqali kirish kodi saqlangan, lekin o'chirilgan (`TG_LOGIN=1` bilan yoqiladi).

## Ishga tushirish ro'yxati
1. Netlify `tarixchi2`: GitHub repo ulangan, Base va Publish directory = `web`, Build command bo'sh; Visitor access (SSO) o'chirilgan.
2. Cloudflare Worker secretlari: `ADMIN_PASSWORD` (o'zingiz o'ylab toping, uzun bo'lsin), ixtiyoriy `ELEVENLABS_API_KEY`.
3. Saytda login `admin` va `ADMIN_PASSWORD` bilan kiring → birinchi kirishda admin hisobi yaratiladi. Profil (👤) sahifasida parolni almashtiring: shundan keyin faqat yangi parol ishlaydi, `ADMIN_PASSWORD` kuchini yo'qotadi.
4. Admin panelda ustoz yarating (rol: Ustoz) va o'quvchilarni qo'shing.
5. Ustoz paneli → mavzu yarating → "Savol yuklash" (Excel/CSV). Eski savollar uchun: `node tools/convert-old-topics.mjs topics.json chiqish`.
6. APK: GitHub → Actions → "Build APK" → Run workflow. Telefonda kirish va mikrofonni sinab ko'ring.

## Ma'lum cheklovlar
- Parollar bir tomonlama heshlanadi: yo'qotilgan parolni ko'rib bo'lmaydi, faqat yangisini berish mumkin.
- Hamyon kodi (o'tkazma va bellashuvga chaqirish uchun) foydalanuvchi hamyonni birinchi ochganda yaratiladi.
- Eski ilovadagi dinor/ballar ism bo'yicha saqlangan (Telegram identifikatorisiz), shuning uchun avtomatik ko'chirilmaydi.
- AI ustoz va ovoz haqiqiy kalitlar bilan hali sinalmagan; ovozning o'zbek tilidagi sifatini tinglab baholang.

## Testlar
`cd backend && npm test` (29 ta), `cd web && npm test` (6 ta).


## Fan ichidagi bo'limlar (v2.1)

Har bir fan ichida 4 bo'lim: **Topshiriqlar** (muqovali kartalar, savol soni va daqiqa), **Videodarslar** (YouTube, ko'rilganini belgilash), **Tarix** (urinishlar, xatolar) va **Universitet** (vaqtli sinov; fanda "Universitet" belgisi yoqilgan bo'lsa).
- Ustoz: Ustoz paneli → *Mavzu sozlamalari* (muqova rasmi, vaqt, mavzuni o'chirish) va *Videodarslar*.
- Admin: Boshqaruv → Fanlar → "Sertifikat" / "Universitet" belgilari.
- Til: yuqori paneldagi UZ / RU / EN. O'quvchi ekranlari tarjima qilinadi; ustoz va admin panellari hozircha o'zbekcha.
- Baza migratsiyasi: `backend/migrations_008_sections.sql`.

## Alohida bo'limlar va topshiriq turlari (v2.2)

- **Universitet** va **Milliy sertifikat** — alohida bo'limlar. Admin: Boshqaruv → Fanlar → "Qaysi bo'limga" ro'yxatidan tanlab fan qo'shadi (asosiy ro'yxatda ko'rinmaydi). Har bir bo'lim fani uchun mavzular va vaqtli sinov bor.
- **Topshiriq turlari:** test, to'g'ri/noto'g'ri (testga aylantiriladi), **moslashtirish**, **krossvord**, **Eyler-Venn**. Javoblar serverda tekshiriladi.
- **Yuklash:** Ustoz paneli → Excel dan savol yuklash → `.xlsx/.csv/.json`. JSON kalitlari: `QZ`, `TF`, `D` (juftliklar), `CW` + `CL` (krossvord), `EV` (`sets`, `items`). Namuna: shu sahifadagi "Namuna JSON" tugmasi.
- Pastki menyuda ikonalar bor. Migratsiya: `backend/migrations_009_tasks.sql`.
