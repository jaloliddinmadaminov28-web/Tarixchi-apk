// Test uchun sun'iy variant (haqiqiy tarix savollari emas)
exports.sample = () => ({
  title: 'Sinov varianti',
  matching: ['A1', 'B1', 'C1', 'D1', 'E1', 'F1'],
  items: Array.from({ length: 45 }, (_, i) => {
    const n = i + 1;
    if (n <= 32) return { n, q: `Savol ${n}`, options: ['a', 'b', 'c', 'd'], correct: 0, topic: n <= 10 ? 'Mavzu A' : 'Mavzu B', explanation: `Izoh ${n}` };
    if (n <= 35) return { n, q: `Moslang ${n}`, correct: n - 33, topic: 'Moslik' };
    return { n, q: `Ochiq ${n}`, parts: ['a', 'b'].map((p) => ({ q: `${p} band`, answers: [`javob${n}${p}`], topic: 'Ochiq mavzu' })) };
  }),
});
