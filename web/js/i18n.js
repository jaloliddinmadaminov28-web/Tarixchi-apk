// Til almashtirish: UZ (asl) / RU / EN. O'quvchi ko'radigan ekranlar tarjima qilinadi.
// Ustoz va administrator panellari tarjimasi i18n-ui.js faylida.
(function () {
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const norm = (s) => s.replace(/[\u2018\u2019\u02BB\u02BC`]/g, "'");
  let lang = ['uz', 'ru', 'en'].includes(store.get('lang')) ? store.get('lang') : 'uz';

  // Kalit: o'zbekcha matn (to'g'ri tirnoq bilan). Qiymat: [ruscha, inglizcha]
  const D = {
    'Yuklanmoqda…': ['Загрузка…', 'Loading…'], 'Yuklanmoqda...': ['Загрузка...', 'Loading...'],
    'Bosh sahifaga': ['На главную', 'To home'], 'Xatolik yuz berdi.': ['Произошла ошибка.', 'Something went wrong.'],
    "Xatolik yuz berdi. Qayta urinib ko'ring.": ['Произошла ошибка. Попробуйте ещё раз.', 'Something went wrong. Please try again.'],
    'Bosh': ['Главная', 'Home'], 'Fanlar': ['Предметы', 'Subjects'], 'Bellashuv': ['Дуэль', 'Duel'], 'AI ustoz': ['ИИ-репетитор', 'AI tutor'],
    'Natijalar': ['Результаты', 'Results'], 'Ustoz': ['Учитель', 'Teacher'], 'Tungi/kunduzgi rejim': ['Тёмная / светлая тема', 'Dark / light mode'],
    'Keyingi savol': ['Следующий вопрос', 'Next question'], 'Yakunlash': ['Завершить', 'Finish'], 'Chiqish': ['Выйти', 'Exit'],
    'Orqaga': ['Назад', 'Back'], 'Sinov natijasi': ['Результат пробы', 'Practice result'], "A'lo daraja": ['Отлично', 'Excellent'],
    'Yaxshi': ['Хорошо', 'Good'], 'Qoniqarli': ['Удовлетворительно', 'Satisfactory'], "Ko'proq tayyorlanish kerak": ['Нужно больше подготовки', 'More practice needed'],
    'Vaqt tugagan edi: natija baribir hisoblandi.': ['Время истекло: результат всё равно засчитан.', 'Time was up: the result still counts.'],
    'Xatolar daftari': ['Тетрадь ошибок', 'Mistakes notebook'], 'Yana urinish': ['Ещё раз', 'Try again'], 'Savollar tahlili': ['Разбор вопросов', 'Question review'],
    'Javob berilmagan': ['Нет ответа', 'No answer'], 'Assalomu alaykum,': ['Здравствуйте,', 'Hello,'], 'Profil': ['Профиль', 'Profile'],
    "Demo rejim: ma'lumotlar namunaviy.": ['Демо-режим: данные примерные.', 'Demo mode: sample data.'], 'Demo rejim: javoblar namunaviy.': ['Демо-режим: ответы примерные.', 'Demo mode: sample answers.'],
    'Milliy sertifikatga tayyorlov': ['Подготовка к нац. сертификату', 'National certificate prep'], 'Milliy sertifikat': ['Национальный сертификат', 'National certificate'],
    'Vaqtli sinov imtihoni, xatolar tahlili': ['Пробный экзамен на время, разбор ошибок', 'Timed practice exam, mistake review'],
    "Do'st bilan bilim poygasi, stavka bilan": ['Состязание знаний с другом, со ставкой', 'Knowledge race with a friend, with a stake'],
    'BUGUNGI REJA': ['ПЛАН НА СЕГОДНЯ', "TODAY'S PLAN"], 'Fan tanlang': ['Выберите предмет', 'Pick a subject'], 'Davom etish': ['Продолжить', 'Continue'],
    'Barchasi': ['Все', 'See all'], 'Barcha fanlar': ['Все предметы', 'All subjects'], "O'zlashtirish": ['Освоение', 'Progress'],
    "Mavzular tez orada qo'shiladi.": ['Темы скоро появятся.', 'Topics coming soon.'], 'Boshlanmagan': ['Не начато', 'Not started'],
    'Oldingi mavzudan 70% kerak': ['Нужно 70% по предыдущей теме', 'Need 70% on the previous topic'], 'Pass Key bilan ochilgan': ['Открыто через Pass Key', 'Unlocked with Pass Key'],
    'Savollar tez orada': ['Вопросы скоро', 'Questions soon'], "Bu mavzuda hali savol yo'q.": ['В этой теме пока нет вопросов.', 'No questions in this topic yet.'],
    "Takrorlash uchun savol yo'q": ['Нет вопросов для повторения', 'Nothing to review'], 'Xato qilingan savollar ertasi kuni qaytadi.': ['Вопросы с ошибками вернутся на следующий день.', 'Questions you missed come back the next day.'],
    'Seriya': ['Серия', 'Streak'], "To'g'ri javob": ['Верных ответов', 'Correct'], 'Yechilgan test': ['Решено тестов', 'Tests taken'],
    "Hamyon, o'tkazma, Pass Key": ['Кошелёк, переводы, Pass Key', 'Wallet, transfers, Pass Key'], "Qiyin mavzuni so'rang, tushuntirib beradi": ['Спросите о сложной теме — объяснит', 'Ask about a hard topic and it will explain'],
    "Eng ko'p dinor topganlar": ['Больше всех заработали динор', 'Top dinor earners'], 'Reyting': ['Рейтинг', 'Ranking'], 'Hamyon': ['Кошелёк', 'Wallet'],
    'Hozircha takrorlash vaqti kelmagan': ['Время повторения ещё не пришло', 'Nothing due for review yet'], "Xato yo'q": ['Ошибок нет', 'No mistakes'],
    'Xatolar ustida ishlash': ['Работа над ошибками', 'Review mistakes'], 'Boshlash': ['Начать', 'Start'], 'Zaif mavzular': ['Слабые темы', 'Weak topics'],
    "Hali test yechilmagan.": ['Тесты ещё не решались.', 'No tests taken yet.'], 'Oxirgi testlar': ['Последние тесты', 'Recent tests'],
    'Takrorlash natijasi': ['Результат повторения', 'Review result'], 'Test natijasi': ['Результат теста', 'Test result'],
    'Hamma savol takrorlandi! 🎉': ['Все вопросы повторены! 🎉', 'All questions reviewed! 🎉'], 'Keyingi mavzuni ochish uchun 70% kerak.': ['Для открытия следующей темы нужно 70%.', 'You need 70% to unlock the next topic.'],
    '🎉 Keyingi mavzu ochildi!': ['🎉 Следующая тема открыта!', '🎉 Next topic unlocked!'], 'Fanlarga qaytish': ['К предметам', 'Back to subjects'], 'Natijalarga': ['К результатам', 'To results'],
    "Do'stona (dinorsiz)": ['Дружеская (без динор)', 'Friendly (no dinor)'], '⌛ Muddati tugadi': ['⌛ Срок истёк', '⌛ Expired'], "❌ Mag'lubiyat": ['❌ Поражение', '❌ Defeat'],
    '🤝 Durang': ['🤝 Ничья', '🤝 Draw'], '⏳ Raqib kutilmoqda': ['⏳ Ждём соперника', '⏳ Waiting for opponent'], "⏳ Raqib o'ynayapti": ['⏳ Соперник играет', '⏳ Opponent is playing'],
    '▶️ Sizning navbatingiz': ['▶️ Ваш ход', '▶️ Your turn'], '⚔️ Bellashuv': ['⚔️ Дуэль', '⚔️ Duel'], '＋ Yangi bellashuv': ['＋ Новая дуэль', '＋ New duel'],
    'Chaqiriqlar': ['Вызовы', 'Challenges'], 'Qabul qilish': ['Принять', 'Accept'], 'Mening bellashuvlarim': ['Мои дуэли', 'My duels'], "Hali bellashuv yo'q. Birinchisini boshlang!": ['Дуэлей пока нет. Начните первую!', 'No duels yet. Start your first one!'],
    'Yangi bellashuv': ['Новая дуэль', 'New duel'], 'Mavzu': ['Тема', 'Topic'], 'Stavka': ['Ставка', 'Stake'], "Do'st kodi (ixtiyoriy)": ['Код друга (необязательно)', 'Friend code (optional)'], "Do'stni chaqirish": ['Пригласить друга', 'Invite a friend'],
    'Tekin': ['Бесплатно', 'Free'], 'Chaqiriq yuborish': ['Отправить вызов', 'Send challenge'], "Raqib hali qo'shilmagan": ['Соперник ещё не присоединился', 'Opponent has not joined yet'],
    "Bir xil 5 ta savol: ko'p to'g'ri javob bergan yutadi, teng bo'lsa tezroq javob bergan. Stavka bo'lsa g'olib ikkalasini oladi (1 dinor komissiya).": ['Одни и те же 5 вопросов: побеждает тот, кто ответил верно чаще, при равенстве — кто быстрее. Если есть ставка, победитель забирает обе (комиссия 1 динор).', 'Same 5 questions: the most correct answers wins; ties go to the faster player. With a stake, the winner takes both (1 dinor fee).'],
    "Bellashuv uchun kamida 3 ta savoli bor ochiq mavzu kerak. Avval biror mavzuda test yeching.": ['Для дуэли нужна открытая тема минимум с 3 вопросами. Сначала решите тест по какой-нибудь теме.', 'A duel needs an unlocked topic with at least 3 questions. Take a test on some topic first.'],
    "Boshlaganingizda vaqt hisoblana boshlaydi. Tez va to'g'ri javob bering.": ['Время пойдёт сразу после начала. Отвечайте быстро и верно.', 'The timer starts when you begin. Answer fast and correctly.'],
    'Siz allaqachon boshlagansiz: vaqt ketmoqda!': ['Вы уже начали: время идёт!', 'You have already started: the clock is running!'], '▶️ Boshlash': ['▶️ Начать', '▶️ Start'],
    "🏆 G'alaba!": ['🏆 Победа!', '🏆 Victory!'], "Mag'lubiyat": ['Поражение', 'Defeat'], 'Stavkangiz qaytarildi.': ['Ваша ставка возвращена.', 'Your stake was returned.'],
    "Natijangiz saqlandi. Raqib o'ynagach natija shu yerda chiqadi.": ['Ваш результат сохранён. Когда соперник сыграет, итог появится здесь.', 'Your result is saved. It will appear here once your opponent plays.'],
    "Raqib qo'shilishini kuting.": ['Дождитесь соперника.', 'Wait for an opponent to join.'], 'Siz': ['Вы', 'You'], 'Raqib': ['Соперник', 'Opponent'], 'Bellashuvlarga qaytish': ['К дуэлям', 'Back to duels'],
    'Savolingizni yozing…': ['Напишите вопрос…', 'Type your question…'], 'Yuborish': ['Отправить', 'Send'], 'Gapirib yozish': ['Диктовать', 'Dictate'], 'Mikrofonga ruxsat berilmadi.': ['Нет доступа к микрофону.', 'Microphone access denied.'],
    "Bu mavzuni sodda tushuntir": ['Объясни эту тему просто', 'Explain this topic simply'], "Meni sinab ko'r": ['Проверь меня', 'Quiz me'], 'Xatolarimni tushuntirib ber': ['Объясни мои ошибки', 'Explain my mistakes'],
    'Matematikada qiynalyapman': ['Мне трудно с математикой', "I'm struggling with math"], "Qanday yaxshi o'qiyman?": ['Как лучше учиться?', 'How can I study better?'], 'Tarixdan yordam kerak': ['Нужна помощь по истории', 'I need help with history'],
    "AI xato qilishi mumkin: muhim sana va faktlarni darslikdan tekshiring. Ism, telefon kabi shaxsiy ma'lumot yozmang.": ['ИИ может ошибаться: важные даты и факты проверяйте по учебнику. Не пишите личные данные — имя, телефон.', 'AI can make mistakes: check key dates and facts in your textbook. Do not write personal data such as name or phone.'],
    '🤖 AI ustoz': ['🤖 ИИ-репетитор', '🤖 AI tutor'], 'Yuklash': ['Загрузить', 'Upload'],
    'Salom! Men AI ustozman. Qaysi fan yoki mavzuda qiynalyapsiz? Savolingizni yozing.': ['Привет! Я ИИ-репетитор. По какому предмету или теме трудности? Напишите вопрос.', "Hi! I'm your AI tutor. Which subject or topic is hard for you? Type your question."],
    'Salom! Men AI ustozman. Shu mavzuda nima qiyin tuyuldi? Qaysi joyini tushunmadingiz?': ['Привет! Я ИИ-репетитор. Что в этой теме показалось сложным? Что не поняли?', "Hi! I'm your AI tutor. What felt hard in this topic? What didn't you understand?"],
    '🔊 Tinglash': ['🔊 Слушать', '🔊 Listen'], '🔊 Qayta tinglash': ['🔊 Послушать снова', '🔊 Listen again'], '⏳ Yuklanmoqda…': ['⏳ Загрузка…', '⏳ Loading…'],
    'BALANS': ['БАЛАНС', 'BALANCE'], 'Nusxalash': ['Копировать', 'Copy'], 'Nusxalandi ✓': ['Скопировано ✓', 'Copied ✓'], 'Dinor yuborish': ['Отправить динор', 'Send dinor'],
    'Qabul qiluvchi kodi': ['Код получателя', 'Recipient code'], 'Miqdor (dinor)': ['Сумма (динор)', 'Amount (dinor)'], 'Miqdor': ['Сумма', 'Amount'], 'Tarix': ['История', 'History'],
    "Kod va butun son kiriting.": ['Введите код и целое число.', 'Enter a code and a whole number.'], "Hali amal yo'q.": ['Операций пока нет.', 'No transactions yet.'],
    'Bu hafta': ['Эта неделя', 'This week'], 'Hamma vaqt': ['За всё время', 'All time'], "Reytingda hali yo'qsiz": ['Вас пока нет в рейтинге', "You're not in the ranking yet"],
    "Reyting topilgan dinor bo'yicha tuziladi. Sarflash o'rningizni tushirmaydi.": ['Рейтинг строится по заработанным динор. Траты не снижают место.', 'Ranking is based on dinor earned. Spending does not lower your place.'],
    'Kirish →': ['Войти →', 'Sign in →'], 'Login': ['Логин', 'Login'], 'Parol': ['Пароль', 'Password'], 'Testlar, AI ustoz va bilim poygasi': ['Тесты, ИИ-репетитор и состязание знаний', 'Tests, AI tutor and knowledge race'],
    "Login va parolni o'qituvchingiz yoki administrator beradi.": ['Логин и пароль выдаёт ваш учитель или администратор.', 'Your teacher or administrator gives you a login and password.'],
    "Login yoki parol noto'g'ri.": ['Неверный логин или пароль.', 'Wrong login or password.'], "Juda ko'p urinish. 15 daqiqadan keyin qayta urining.": ['Слишком много попыток. Повторите через 15 минут.', 'Too many attempts. Try again in 15 minutes.'],
    "Hisobingiz bloklangan. Administratorga murojaat qiling.": ['Ваш аккаунт заблокирован. Обратитесь к администратору.', 'Your account is blocked. Contact the administrator.'],
    "Parolni ko'rsatish": ['Показать пароль', 'Show password'],
    "Kutubxona": ["Библиотека", "Library"],
    "Darsliklar, badiiy adabiyot, audiokitoblar": ["Учебники, художественная литература, аудиокниги", "Textbooks, fiction, audiobooks"],
    "Sinf darsliklari": ["Школьные учебники", "School textbooks"],
    "Badiiy adabiyot": ["Художественная литература", "Fiction"],
    "Audiokitoblar": ["Аудиокниги", "Audiobooks"],
    "Hali javon yo'q.": ["Пока нет полок.", "No shelves yet."],
    "Bu javonda hali kitob yo'q.": ["На этой полке пока нет книг.", "No books on this shelf yet."],
    "Fayl hali yuklanmagan.": ["Файл ещё не загружен.", "No file uploaded yet."],
    "O'qish": ["Читать", "Read"],
    "Qismlar": ["Части", "Parts"],
    "Audioni ijro etib bo'lmadi. Sahifani yangilab ko'ring.": ["Не удалось воспроизвести аудио. Обновите страницу.", "Couldn't play the audio. Reload the page."],
    "Kitob ochilmoqda…": ["Книга открывается…", "Opening the book…"],
    "Brauzerda ochish": ["Открыть в браузере", "Open in browser"],
    "Kitobni ochib bo'lmadi. Sahifani yangilab ko'ring.": ["Не удалось открыть книгу. Обновите страницу.", "Couldn't open the book. Reload the page."],
    "Yuklab olinganlar": ["Загруженные", "Downloads"],
    "Internetsiz ishlaydi": ["Работает без интернета", "Works offline"],
    "✓ Saqlangan": ["✓ Сохранено", "✓ Saved"],
    "Internetsiz tinglash": ["Слушать без интернета", "Listen offline"],
    "Tinglash": ["Слушать", "Listen"],
    "Internet yo'q. Saqlangan kitoblar ishlayveradi.": ["Нет интернета. Сохранённые книги работают.", "No internet. Saved books still work."],
    "Hali hech narsa yuklab olinmagan.": ["Пока ничего не загружено.", "Nothing downloaded yet."],
    "Telefonda joy yetmadi.": ["Недостаточно места на телефоне.", "Not enough space on the phone."],
    "📥 Javoblaringiz saqlandi": ["📥 Ответы сохранены", "📥 Your answers are saved"],
    "Internet qaytgach avtomatik yuboriladi va tekshiriladi.": ["Отправятся и проверятся автоматически, когда вернётся интернет.", "They will be sent and checked automatically when you're back online."],
    "✅ Saqlangan javoblar yuborildi": ["✅ Сохранённые ответы отправлены", "✅ Saved answers sent"],
    "⚠️ Ayrim javoblar qabul qilinmadi": ["⚠️ Часть ответов не принята", "⚠️ Some answers were not accepted"],
    "📥 Yuborilishi kutilayotgan javoblar bor": ["📥 Есть неотправленные ответы", "📥 Some answers are waiting to be sent"],
    "Internet yo'q": ["Нет интернета", "No internet"],
    "Bu sahifa hali telefonda saqlanmagan. Internet bilan bir marta ochsangiz, keyin oflayn ishlaydi.": ["Эта страница ещё не сохранена. Откройте её один раз с интернетом, потом она будет работать офлайн.", "This page isn't saved yet. Open it once online and it will work offline."],
    "Yuklab olish": ["Скачать", "Download"],
    "⬇ Yuklab olish": ["⬇ Скачать", "⬇ Download"],
    "Bu sinfga hali fan qo'shilmagan.": ["В этом классе пока нет предметов.", "No subjects for this grade yet."],
    'Parolni almashtirish': ['Смена пароля', 'Change password'], 'Joriy parol': ['Текущий пароль', 'Current password'], 'Yangi parol (kamida 6 belgi)': ['Новый пароль (минимум 6 символов)', 'New password (at least 6 characters)'],
    'Yangi parolni takrorlang': ['Повторите новый пароль', 'Repeat new password'], 'Saqlash': ['Сохранить', 'Save'], 'Yangi parollar bir xil emas.': ['Новые пароли не совпадают.', 'New passwords do not match.'],
    'Parol almashtirildi.': ['Пароль изменён.', 'Password changed.'], 'Joriy parol noto\'g\'ri.': ['Текущий пароль неверен.', 'Current password is wrong.'], "Parol kamida 6 belgi bo'lsin.": ['Пароль — минимум 6 символов.', 'Password must be at least 6 characters.'],
    'Boshqaruv': ['Управление', 'Management'], 'Alohida parol bilan ochiladi': ['Открывается отдельным паролем', 'Opens with a separate password'],
    'Dinor yetarli emas': ['Недостаточно динор', 'Not enough dinor'], "Bunday kodli foydalanuvchi topilmadi": ['Пользователь с таким кодом не найден', 'No user with that code'], "O'zingizga yubora olmaysiz": ['Нельзя отправить самому себе', "You can't send to yourself"],
    "Bugungi limit tugadi. Ertaga davom etamiz!": ['Лимит на сегодня исчерпан. Продолжим завтра!', "Today's limit is used up. See you tomorrow!"], 'AI ustoz hozircha ishlamayapti.': ['ИИ-репетитор сейчас недоступен.', 'AI tutor is unavailable right now.'],
    "AI ustoz javob bera olmadi. Birozdan keyin urinib ko'ring.": ['ИИ-репетитор не смог ответить. Попробуйте чуть позже.', 'AI tutor could not answer. Try again shortly.'],
    "Ovozli rejim hali yoqilmagan.": ['Голосовой режим ещё не включён.', 'Voice mode is not enabled yet.'], "Ovoz ishlamadi. Qayta urinib ko'ring.": ['Голос не сработал. Попробуйте ещё раз.', 'Voice failed. Please try again.'],
    "Ovoz eshitilmadi. Yana gapirib ko'ring.": ['Голос не слышно. Скажите ещё раз.', 'Could not hear you. Please speak again.'], 'Mavzu qulflangan': ['Тема закрыта', 'Topic is locked'],
    'Bu mavzu allaqachon ochiq': ['Эта тема уже открыта', 'This topic is already open'], 'Bu imtihon allaqachon topshirilgan.': ['Этот экзамен уже сдан.', 'This exam was already submitted.'],
    // yangi bo'limlar
    'Topshiriqlar': ['Задания', 'Tasks'], 'Videodarslar': ['Видеоуроки', 'Video lessons'], 'Universitet': ['Университет', 'University'],
    'Hamyon': ['Кошелёк', 'Wallet'], 'Tez orada': ['Скоро', 'Coming soon'], 'Bajarildi': ['Выполнено', 'Done'], 'Natijalar va xatolar': ['Результаты и ошибки', 'Results and mistakes'],
    'Bu fan bo\'yicha hali topshiriq yo\'q.': ['По этому предмету пока нет заданий.', 'No tasks for this subject yet.'],
    'Videodarslar tez orada qo\'shiladi.': ['Видеоуроки скоро появятся.', 'Video lessons are coming soon.'], '✓ Ko\'rildi': ['✓ Просмотрено', '✓ Watched'], 'Ko\'rilmagan': ['Не просмотрено', 'Not watched'],
    'Ko\'rildi deb belgilash': ['Отметить как просмотренное', 'Mark as watched'], 'Videoni ochish': ['Открыть видео', 'Open video'], '▶ Ko\'rish': ['▶ Смотреть', '▶ Watch'],
    'Hali bajarilgan topshiriq yo\'q. Natijalaringiz va xatolaringiz shu yerda ko\'rinadi.': ['Заданий пока нет. Здесь появятся ваши результаты и ошибки.', 'No completed tasks yet. Your results and mistakes will appear here.'],
    'Oxirgi urinishlar': ['Последние попытки', 'Recent attempts'], 'Xatolarni takrorlash': ['Повторить ошибки', 'Review mistakes'], 'Xato yo\'q. Ajoyib!': ['Ошибок нет. Отлично!', 'No mistakes. Great!'],
    'UNIVERSITET FANLARI': ['УНИВЕРСИТЕТСКИЕ ПРЕДМЕТЫ', 'UNIVERSITY SUBJECTS'], 'Vaqtli sinov, abituriyentlar uchun': ['Пробный тест на время для абитуриентов', 'Timed practice for applicants'],
    'Hozircha universitet bo\'limiga fan qo\'shilmagan. Administrator fanni shu bo\'limga qo\'shadi.': ['В раздел университета пока не добавлены предметы. Их добавит администратор.', 'No subjects have been added to the university section yet. The administrator will add them.'],
    'Bosh sahifa': ['Главная', 'Home'], 'Til': ['Язык', 'Language'],
    'Test': ['Тест', 'Test'], '📝 Mavzular': ['📝 Темы', '📝 Topics'], 'Topshirish': ['Сдать', 'Submit'], 'Aniq topshirasizmi? Yana bosing': ['Точно сдать? Нажмите ещё раз', 'Submit for sure? Press again'],
    'Mavzuga qaytish': ['К теме', 'Back to topic'], 'Tahlil': ['Разбор', 'Review'], '— sohani tanlang —': ['— выберите область —', '— choose a region —'], 'Hech biriga kirmaydi': ['Не входит ни в одно', 'Belongs to none'],
    'Moslashtirish': ['Сопоставление', 'Matching'], 'Krossvord': ['Кроссворд', 'Crossword'], 'Eyler-Venn': ['Круги Эйлера', 'Euler-Venn'], 'Gorizontal →': ['По горизонтали →', 'Across →'], 'Vertikal ↓': ['По вертикали ↓', 'Down ↓'],
    "Bu mavzuda hali topshiriq yo'q.": ['В этой теме пока нет заданий.', 'No tasks in this topic yet.'], 'Qoniqarli': ['Удовлетворительно', 'Satisfactory'],
  };
  // Raqamli iboralar: [regex, ruscha, inglizcha]
  const R = [
    [/^Savol (\d+) \/ (\d+)$/, 'Вопрос $1 / $2', 'Question $1 / $2'], [/^(\d+) \/ (\d+) to'g'ri$/, '$1 / $2 верно', '$1 / $2 correct'],
    [/^(\d+) ta fan$/, '$1 предметов', '$1 subjects'], [/^(\d+)-mavzu\. /, '$1-я тема. ', 'Topic $1. '], [/^Eng yaxshi natija: (\d+)%$/, 'Лучший результат: $1%', 'Best result: $1%'],
    [/^(\d+) ta savol$/, '$1 вопросов', '$1 questions'], [/^(\d+) ta savol qoldi$/, 'Осталось вопросов: $1', '$1 questions left'], [/^(\d+) ta savol takrorlashni kutyapti$/, '$1 вопросов ждут повторения', '$1 questions due for review'],
    [/^Takrorlash uchun yana (\d+) ta savol qoldi\.$/, 'Для повторения осталось вопросов: $1.', '$1 more questions to review.'], [/^(\d+)-savol: To'g'ri ✅$/, 'Вопрос $1: верно ✅', 'Question $1: correct ✅'], [/^(\d+)-savol: Noto'g'ri ❌$/, 'Вопрос $1: неверно ❌', 'Question $1: wrong ❌'],
    [/^(\d+) \/ (\d+) to'g'ri · \+(\d+) dinor$/, '$1 / $2 верно · +$3 динор', '$1 / $2 correct · +$3 dinor'], [/^(\d+) kunlik seriya$/, 'Серия: $1 дн.', '$1-day streak'],
    [/^🔥 (\d+) kunlik seriya$/, '🔥 Серия: $1 дн.', '🔥 $1-day streak'], [/^(\d+) dinor topilgan$/, 'Заработано динор: $1', '$1 dinor earned'], [/^Sizning o'rningiz: (\d+)$/, 'Ваше место: $1', 'Your place: $1'],
    [/^🔑 Pass Key bilan ochish · (\d+) dinor$/, '🔑 Открыть через Pass Key · $1 динор', '🔑 Unlock with Pass Key · $1 dinor'], [/^🪙 (\d+) dinor$/, '🪙 $1 динор', '🪙 $1 dinor'], [/^🏆 G'alaba \+(\d+)$/, '🏆 Победа +$1', '🏆 Victory +$1'],
    [/^\+(\d+) dinor hamyoningizda$/, '+$1 динор в вашем кошельке', '+$1 dinor in your wallet'], [/^Raqib: (.+)$/, 'Соперник: $1', 'Opponent: $1'], [/^Login: (.+)$/, 'Логин: $1', 'Login: $1'], [/^Mening kodim: (.+)$/, 'Мой код: $1', 'My code: $1'],
    [/^Komissiya: (\d+) dinor\.$/, 'Комиссия: $1 динор.', 'Fee: $1 dinor.'], [/^🔑 Pass Key: (\d+) dinor\. Qulflangan mavzuni 70% natijasiz ochadi\.$/, '🔑 Pass Key: $1 динор. Открывает закрытую тему без 70% результата.', '🔑 Pass Key: $1 dinor. Opens a locked topic without 70%.'],
    [/^(\d+) topshiriq$/, '$1 заданий', '$1 tasks'], [/^(\d+) savol · (\d+) daqiqa$/, '$1 вопр. · $2 мин', '$1 questions · $2 min'], [/^(\d+) savol$/, '$1 вопр.', '$1 questions'], [/^(\d+) daqiqa$/, '$1 мин', '$1 min'],
    [/^Bajarildi (\d+)%$/, 'Выполнено $1%', 'Done $1%'], [/^(\d+)\/(\d+) ta video ko'rilgan$/, '$1/$2 видео просмотрено', '$1/$2 videos watched'], [/^(\d+) ta video$/, '$1 видео', '$1 videos'],
    [/^(\d+) ta urinish$/, 'Попыток: $1', '$1 attempts'], [/^Xatolar: (\d+) ta$/, 'Ошибок: $1', 'Mistakes: $1'], [/^(\d+) ta savol bazada$/, '$1 вопросов в базе', '$1 questions in the bank'],
    [/^Imtihon uchun savollar yetarli emas/, 'Недостаточно вопросов для экзамена', 'Not enough questions for the exam'], [/^ · eng yaxshi: (\d+)%$/, ' · лучший: $1%', ' · best: $1%'],
    [/^(\d+) ta kitob$/, '$1 книг', '$1 books'], [/^(\d+)-sinf$/, '$1-й класс', 'Grade $1'],
    [/^Faqat: (.+)$/, 'Только: $1', 'Only: $1'], [/^Kesishma: (.+)$/, 'Пересечение: $1', 'Overlap: $1'], [/^Sizning javobingiz: (.+)$/, 'Ваш ответ: $1', 'Your answer: $1'], [/^To'g'ri javob: (.+)$/, 'Правильный ответ: $1', 'Correct answer: $1'],
    [/^(\d+) savol \+ (\d+) topshiriq · (\d+) daqiqa$/, '$1 вопр. + $2 зад. · $3 мин', '$1 questions + $2 tasks · $3 min'], [/^(\d+) ta savol$/, '$1 вопросов', '$1 questions'],
  ];
  const T = {};
  for (const [k, v] of Object.entries(D)) T[norm(k)] = v;
  const idx = () => (lang === 'ru' ? 0 : 1);
  const W = {}, P = []; // qo'shimcha lug'at: aniq matnlar va ‹0› shablonlari
  // Fan va javon nomlari: katta-kichik harf va ortiqcha bo'shliqqa qaramaydi
  const SUB = {
    'ona tili va adabiyot': ['Родной язык и литература', 'Mother tongue and literature'],
    'ona tili': ['Родной язык', 'Mother tongue'], 'adabiyot': ['Литература', 'Literature'],
    'sivilizatsiyalar tarixi': ['История цивилизаций', 'History of civilizations'],
    'jahon tarixi': ['Всемирная история', 'World history'], "o'zbekiston tarixi": ['История Узбекистана', 'History of Uzbekistan'],
    'matematika': ['Математика', 'Mathematics'], 'algebra': ['Алгебра', 'Algebra'], 'geometriya': ['Геометрия', 'Geometry'], 'fizika': ['Физика', 'Physics'],
    'kimyo': ['Химия', 'Chemistry'], 'biologiya': ['Биология', 'Biology'], 'geografiya': ['География', 'Geography'], 'ingliz tili': ['Английский язык', 'English'],
    'rus tili': ['Русский язык', 'Russian'], 'informatika': ['Информатика', 'Computer science'], 'huquq': ['Право', 'Law'],
    'tarixiy asar': ['Историческая литература', 'Historical works'],
    'tarix jahon. seritifikat': ['Всемирная история (сертификат)', 'World history (certificate)'],
    'tarix uzb. seeitifikat': ['История Узбекистана (сертификат)', 'History of Uzbekistan (certificate)'],
  };
  const subKey = (s) => norm(String(s)).toLowerCase().replace(/\s+/g, ' ');
  // data-notr bilan chiqariladigan javon nomlari uchun: faqat tanish fan nomlari tarjima qilinadi
  function subject(s) {
    if (lang === 'uz') return s;
    const hit = SUB[subKey(s)];
    return hit ? hit[idx()] : s;
  }
  function add(dict) {
    for (const k in dict) {
      if (!k.includes('‹')) { W[k] = dict[k]; continue; }
      const order = [], short = k.replace(/‹\d›/g, '').trim().length < 7; // qisqa shablon faqat songa mos keladi
      const re = new RegExp('^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/‹(\d)›/g, (_, n) => { order.push(+n); return short ? '([\\d+]+)' : '([\\s\\S]*?)'; }) + '$');
      P.push({ re, order, out: dict[k], size: k.replace(/‹\d›/g, '').length });
    }
    P.sort((a, b) => b.size - a.size);
    if (lang !== 'uz' && document.body) node(document.body);
  }
  function t(s) {
    if (lang === 'uz' || typeof s !== 'string' || !s) return s;
    const full = norm(s.trim());
    const bare = full.replace(/^[^\p{L}]+/u, ''); // "📖 Ona tili..." kabi belgili sarlavhalar
    if (SUB[subKey(bare)]) return s.replace(s.trim(), () => full.slice(0, full.length - bare.length) + SUB[subKey(bare)][idx()]);
    if (W[full]) return s.replace(s.trim(), () => W[full][idx()]);
    for (const p of P) {
      const m2 = full.match(p.re);
      if (m2) return p.out[idx()].replace(/‹(\d)›/g, (_, n) => t(m2[p.order.indexOf(+n) + 1] || ''));
    }
    const m = s.match(/^([^\p{L}\p{N}]*)([\s\S]*?)(\s*)$/u); const pre = m[1], core = m[2], post = m[3];
    if (!core) return s;
    const n = norm(core), hit = T[n] || T[norm(pre + core)];
    if (hit) return (T[n] ? pre : '') + hit[idx()] + post;
    for (const [re, ru, en] of R) { if (re.test(n)) return pre + n.replace(re, lang === 'ru' ? ru : en) + post; }
    // "Xxx · Yyy" ko'rinishidagi qo'shma matn: bo'laklab tarjima
    if (n.includes(' · ')) { const parts = n.split(' · '); const out = parts.map((p) => { const h = T[p]; if (h) return h[idx()]; for (const [re, ru, en] of R) if (re.test(p)) return p.replace(re, lang === 'ru' ? ru : en); return p; }); if (out.some((x, i) => x !== parts[i])) return pre + out.join(' · ') + post; }
    return s;
  }
  const ATTRS = ['placeholder', 'aria-label', 'title'];
  function node(n) {
    if (n.nodeType === 3) { const v = n.nodeValue, r = t(v); if (r !== v) n.nodeValue = r; return; }
    if (n.nodeType !== 1 || n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.hasAttribute('data-notr')) return;
    for (const a of ATTRS) { const v = n.getAttribute(a); if (v) { const r = t(v); if (r !== v) n.setAttribute(a, r); } }
    n.childNodes.forEach(node);
  }
  const mo = new MutationObserver((ms) => { if (lang === 'uz') return; for (const m of ms) { if (m.type === 'characterData') node(m.target); else m.addedNodes.forEach(node); } });
  function start() { mo.observe(document.body, { childList: true, subtree: true, characterData: true }); document.documentElement.lang = lang; if (lang !== 'uz') node(document.body); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  // alert / confirm / prompt ham tarjima qilinadi
  for (const f of ['alert', 'confirm', 'prompt']) { const o = window[f].bind(window); window[f] = (m, ...r) => o(t(String(m)), ...r); }
  window.I18N = {
    get lang() { return lang; }, t, add, subject, locale: () => (lang === 'ru' ? 'ru-RU' : lang === 'en' ? 'en-GB' : 'uz-UZ'),
    set(l) { if (!['uz', 'ru', 'en'].includes(l) || l === lang) return false; lang = l; store.set('lang', l); document.documentElement.lang = l; return true; },
  };
})();
