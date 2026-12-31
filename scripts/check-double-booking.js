// Checks that two people can never get the same time.
// Each round sends several bookings for ONE free time at the same moment.
// Exactly one of them must win.
//
// Use:  node scripts/check-double-booking.js <n8n address> <your Gmail address> [rounds] [people per round]
// Like: node scripts/check-double-booking.js http://localhost:5678 you@gmail.com 3 2
//
// Every person is a "+" version of your own address (you+race...@gmail.com),
// so all emails come to you and nobody else gets anything.

const [base, email, rounds = '3', people = '2'] = process.argv.slice(2);
if (!base || !/^[^@\s]+@[^@\s]+$/.test(email || '')) {
  console.error('Use: node scripts/check-double-booking.js <n8n address> <your Gmail address> [rounds] [people]');
  process.exit(2);
}

async function call(path, fields) {
  const answer = await fetch(`${base.replace(/\/$/, '')}/webhook/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });
  const text = await answer.text();
  try {
    return JSON.parse(text);
  } catch {
    return { ok: false, code: `http_${answer.status}`, message: text.slice(0, 120) };
  }
}

async function nextFreeTime() {
  const first = await call('free-times', { date: '' });
  if (!first.ok) throw new Error(`Cannot read free times: ${first.message}`);
  for (const date of [...first.data.dates].reverse()) {
    const day = await call('free-times', { date });
    if (day.ok && day.data.times.length) return { date, start_time: day.data.times[0] };
  }
  throw new Error('No free time left. Clear some test bookings first.');
}

(async () => {
  const [name, domain] = email.split('@');
  const run = Date.now().toString(36).slice(-4); // new addresses each run, because one person may hold only 3 bookings
  let good = 0;
  for (let round = 1; round <= Number(rounds); round += 1) {
    const slot = await nextFreeTime();
    const answers = await Promise.all(
      Array.from({ length: Number(people) }, (_, i) =>
        call('book', {
          ...slot,
          customer_name: `Race Test ${i + 1}`,
          email: `${name.split('+')[0]}+race${run}${round}x${i + 1}@${domain}`,
          phone: '03000000000',
        }),
      ),
    );
    const winners = answers.filter((a) => a.ok).length;
    const losers = answers.filter((a) => a.code === 'taken').length;
    const pass = winners === 1 && losers === answers.length - 1;
    if (pass) good += 1;
    console.log(`Round ${round}: ${slot.date} ${slot.start_time} -> ${winners} booked, ${losers} refused ${pass ? 'PASS' : `FAIL ${JSON.stringify(answers)}`}`);
  }
  console.log(`${good} of ${rounds} rounds passed`);
  process.exit(good === Number(rounds) ? 0 : 1);
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
