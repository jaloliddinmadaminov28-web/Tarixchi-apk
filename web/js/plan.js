// Kunlik reja: 4 ta Jahon + 4 ta O'zbekiston mavzusi, o'qish -> savol-javob, eslatmalar.
window.TarixPlan = function (c) {
  const { h, show, loading, setNav, A, errText, runQuiz, route } = c;
  const head = (href, title) => h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href, 'aria-label': 'Orqaga' }, '←'), h('h1', null, title));
  const col = { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:8px' };
  const L = (s) => (window.I18N && window.I18N.t ? window.I18N.t(s) : s);

  // ---------- Eslatmalar (faqat Android ilovada) ----------
  const times = () => ({ read: A.store.get('plan:read') || '08:00', quiz: A.store.get('plan:quiz') || '20:00' });
  const native = () => { const x = window.Capacitor; return x && x.nativePromise && (!x.isPluginAvailable || x.isPluginAvailable('LocalNotifications')) ? x : null; };
  async function schedule() {
    const x = native(), t = times();
    const perm = await x.nativePromise('LocalNotifications', 'requestPermissions', {});
    if (perm.display !== 'granted') return false;
    await x.nativePromise('LocalNotifications', 'cancel', { notifications: [{ id: 1 }, { id: 2 }] }).catch(() => {});
    const note = (id, at, title, body) => { const [hour, minute] = at.split(':').map(Number); return { id, title: L(title), body: L(body), schedule: { on: { hour, minute }, allowWhileIdle: true } }; };
    await x.nativePromise('LocalNotifications', 'schedule', { notifications: [
      note(1, t.read, "📖 O'qish vaqti", "Bugungi reja: 4 ta Jahon va 4 ta O'zbekiston tarixi mavzusi."),
      note(2, t.quiz, '❓ Savol-javob vaqti keldi', "O'qigan mavzularingizni tekshiramiz.")] });
    A.store.set('plan:on', '1');
    return true;
  }
  function reminders() {
    if (!native()) return h('div', col, h('b', null, '🔔 Eslatmalar'), h('div', { class: 'mu' }, "Eslatma kelishi uchun yangi APK ilovani o'rnating."));
    const msg = h('div', { class: 'mu', role: 'status' }, A.store.get('plan:on') ? 'Eslatmalar yoqilgan ✓' : 'Eslatmalar hali yoqilmagan');
    const input = (key, value, label) => h('label', { class: 'row' }, h('span', null, label), h('input', { type: 'time', class: 'inp', value, style: 'width:130px', onchange: (e) => { if (e.target.value) A.store.set(key, e.target.value); } }));
    const t = times();
    return h('div', col, h('b', null, '🔔 Eslatmalar'), input('plan:read', t.read, "O'qish vaqti"), input('plan:quiz', t.quiz, 'Savol-javob vaqti'),
      h('button', { class: 'btn', onclick: async (e) => {
        e.target.disabled = true;
        try { msg.textContent = (await schedule()) ? 'Eslatmalar yoqilgan ✓' : 'Telefon sozlamalarida bildirishnomaga ruxsat bering.'; }
        catch (x) { msg.textContent = "Eslatmani yoqib bo'lmadi."; }
        e.target.disabled = false;
      } }, 'Eslatmani saqlash'), msg);
  }

  const topicCard = (t) => h('a', { class: 'card', style: 'margin-bottom:8px', href: `#/plan/${t.id}` },
    h('span', { class: 'ico' }, t.best == null ? '📘' : t.best >= 70 ? '✅' : '🔁'),
    h('span', { class: 'grow' }, h('b', null, t.title), h('div', { class: 'mu' }, `${t.pages} · ${t.qcount} ta savol` + (t.best != null ? ` · ${t.best}%` : ''))));

  async function dayView(n) {
    const p = await A.plan();
    if (!p.days.length) return show(head('#/cert', 'Kunlik reja'), h('p', { class: 'mu' }, 'Reja hali tayyor emas.'));
    const d = p.days[(n || p.current) - 1] || p.days[p.current - 1];
    const all = [...d.jh, ...d.uz], left = all.filter((t) => t.best == null).length;
    show(head('#/cert', 'Kunlik reja'),
      h('div', { class: 'row' }, d.n > 1 ? h('a', { class: 'pill', href: `#/plan/d${d.n - 1}`, 'aria-label': 'Oldingi kun' }, '‹') : h('span', null),
        h('b', null, `${d.n}-kun / ${p.days.length}`),
        d.n < p.days.length ? h('a', { class: 'pill', href: `#/plan/d${d.n + 1}`, 'aria-label': 'Keyingi kun' }, '›') : h('span', null)),
      h('div', { class: 'note' }, left ? `Avval darslikdan o'qing, keyin savollarga javob bering. Qoldi: ${left} ta mavzu.` : 'Bu kunning rejasi bajarildi 🎉'),
      p.due ? h('a', { class: 'card', href: '#/mistakes', style: 'border-color:var(--gold)' }, h('span', { class: 'ico' }, '📓'), h('span', { class: 'grow' }, h('b', null, 'Takrorlash vaqti'), h('div', { class: 'mu' }, `${p.due} ta savol takrorlashni kutyapti`))) : null,
      d.jh.length ? h('h2', null, 'Jahon tarixi') : null, d.jh.map(topicCard),
      d.uz.length ? h('h2', null, "O'zbekiston tarixi") : null, d.uz.map(topicCard),
      reminders());
  }

  function result(t, qs, answers, r) {
    const text = new Map(qs.map((q) => [q.id, q])), mine = new Map(answers.map((a) => [a.qid, a.choice]));
    setNav('home');
    show(head('#/plan', 'Test natijasi'),
      h('section', { class: 'hero' }, h('div', { style: 'font-size:40px;font-weight:700' }, r.pct + '%'), h('div', null, `${r.score} / ${r.total} to'g'ri · +${r.reward} dinor`)),
      r.score < r.total ? h('div', { class: 'note' }, "Xato savollar 1, 3, 7 va 14 kundan keyin qayta so'raladi.") : null,
      r.review.map((x, i) => { const q = text.get(x.qid); if (!q) return null; return h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:6px;margin-bottom:8px;' + (x.ok ? '' : 'border-color:var(--bad)') },
        h('b', { style: 'white-space:pre-line' }, `${i + 1}. ${q.text}`),
        x.ok ? null : h('div', { style: 'color:var(--bad)' }, '✗ ' + q.options[mine.get(x.qid)]),
        h('div', { style: 'color:var(--ok);font-weight:600' }, '✓ ' + q.options[x.correct]),
        x.explanation ? h('div', { class: 'mu' }, '💡 ' + x.explanation) : null); }),
      h('a', { class: 'btn', href: '#/plan' }, 'Rejaga qaytish'));
  }

  async function topicView(id) {
    const t = await A.planTopic(id), qs = t.questions;
    show(head('#/plan', 'Mavzu'),
      h('div', col, h('b', null, t.title), h('div', { class: 'mu' }, `1-qadam: darslikdan o'qing (${t.pages}).`), h('a', { class: 'btn ghost', href: '#/library' }, '📚 Kutubxonani ochish')),
      h('div', col, h('div', { class: 'mu' }, `2-qadam: ${qs.length} ta savolga kitobga qaramay javob bering.`),
        h('button', { class: 'btn', onclick: () => {
          let sent = [];
          runQuiz(qs, async (answers) => { sent = answers; try { return await A.submit(t.id, answers); } catch (e) { if (e.message !== 'queued') alert(errText(e)); throw e; } }, '#/plan', (r) => result(t, qs, sent, r));
        } }, 'Savol-javobni boshlash')));
  }

  return {
    plan: async (arg) => {
      if (A.demo) return route('#/cert');
      setNav('home'); loading();
      return /^\d+$/.test(arg || '') ? topicView(arg) : dayView(Number((arg || '').slice(1)) || 0);
    },
  };
};
