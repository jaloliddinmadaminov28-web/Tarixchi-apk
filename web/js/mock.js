// Demo ma'lumotlar: API_URL bo'sh bo'lganda ishlatiladi. Haqiqiy API bilan bir xil interfeys.
(function () {
  const subjects = [
    ['uz-tarix', "O'zbekiston tarixi", '🏛️', 1], ['jahon-tarix', 'Jahon tarixi', '🌍', 1],
    ['sivilizatsiya', 'Sivilizatsiyalar tarixi', '🔺', 1], ['ona-tili', 'Ona tili va adabiyot', '📖', 1],
    ['matematika', 'Matematika', '📐', 1], ['fizika', 'Fizika', '⚛️', 1], ['biologiya', 'Biologiya', '🌱', 1],
    ['ingliz-tili', 'Ingliz tili', '💬', 1], ['geografiya', 'Geografiya', '📍', 1], ['kimyo', 'Kimyo', '⚗️', 0],
  ].map(([slug, title, icon, active]) => ({ slug, title, icon, active }));
  const topics = { 'uz-tarix': [[1, 'Qadimgi davlatlar'], [2, "Ilk o'rta asrlar"], [3, 'Amir Temur davri'], [4, 'Temuriylar davri']] };
  const Q = {
    1: [["Buyuk Ipak yo'li qaysi shahar orqali o'tgan?", ['Samarqand', 'London', 'Rim yo‘li', 'Moskva'], 0, "Samarqand Buyuk Ipak yo'lining eng muhim markazlaridan biri bo'lgan."],
        ["Xorazmiy qaysi fanning asoschilaridan biri hisoblanadi?", ['Algebra', 'Kimyo', 'Biologiya', 'Geografiya'], 0, "Al-Xorazmiy algebra fanining asoschisi sifatida tan olingan."]],
    2: [["Boburnoma muallifi kim?", ['Zahiriddin Muhammad Bobur', 'Alisher Navoiy', 'Ulug‘bek', 'Amir Temur'], 0, "Boburnoma Bobur qalamiga mansub xotira asari."]],
    3: [["Amir Temur qaysi yilda tug'ilgan?", ['1336-yil', '1370-yil', '1405-yil', '1219-yil'], 0, "Amir Temur 1336-yil 9-aprelda Kesh (Shahrisabz) yaqinida tug'ilgan. 1370 — taxtga chiqqan yil."],
        ["Ulug'bek rasadxonasi qaysi shaharda qurilgan?", ['Samarqand', 'Buxoro', 'Xiva', 'Toshkent'], 0, "Ulug'bek rasadxonasi Samarqandda 1420-yillarda qurilgan."]],
  };
  const best = {}; let dinor = 120; const delay = (v) => new Promise((r) => setTimeout(() => r(v), 80));
  window.MockApi = {
    me: () => delay({ id: 0, name: 'Sardor', role: 'student', dinor, streak: 3 }),
    subjects: () => delay(subjects),
    topics: (slug) => {
      let prevOk = true;
      return delay((topics[slug] || []).map(([id, title]) => {
        const t = { id, title, best: best[id] ?? null, unlocked: prevOk, hasQuestions: !!Q[id] };
        prevOk = (best[id] ?? 0) >= 70; return t;
      }));
    },
    questions: (id) => delay((Q[id] || []).map((q, i) => ({ id: id * 100 + i, text: q[0], options: q[1] }))),
    submit: (id, answers) => {
      const review = answers.map((a) => { const q = Q[id][a.qid - id * 100]; return { qid: a.qid, ok: a.choice === q[2], correct: q[2], explanation: q[3] }; });
      const score = review.filter((r) => r.ok).length, total = review.length, pct = Math.round(100 * score / total);
      best[id] = Math.max(best[id] ?? 0, pct); dinor += score * 5;
      return delay({ score, total, pct, reward: score * 5, review });
    },
  };
})();
