import { existsSync, readFileSync } from 'node:fs';

const file = process.argv[2] ?? 'logs/bot.log';

if (!existsSync(file)) {
  console.log(`Tidak ada log di ${file}. Jalankan bot dulu (npm start) atau sesuaikan path.`);
  process.exit(0);
}

const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
let broken = 0;
const entries = [];
for (const line of lines) {
  try {
    entries.push(JSON.parse(line));
  } catch {
    broken++;
  }
}

const byLevel = {};
const byScope = {};
for (const e of entries) {
  byLevel[e.level] = (byLevel[e.level] ?? 0) + 1;
  byScope[e.scope] = (byScope[e.scope] ?? 0) + 1;
}

const problems = entries.filter((e) => e.level === 'warn' || e.level === 'error');
const groups = new Map();
for (const e of problems) {
  const key = `${e.scope}: ${e.msg}`;
  const g = groups.get(key) ?? { count: 0, firstTs: e.ts, lastTs: e.ts, last: e };
  g.count++;
  g.lastTs = e.ts;
  g.last = e;
  groups.set(key, g);
}
const topProblems = [...groups.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 5);

const cmdStats = new Map();
for (const e of entries.filter((x) => x.scope === 'router:command' || x.data?.name)) {
  const name = e.data?.name;
  if (!name) continue;
  const c = cmdStats.get(name) ?? { count: 0, fail: 0, totalMs: 0 };
  c.count++;
  if (e.data.ok === false) c.fail++;
  c.totalMs += e.data.latencyMs ?? 0;
  cmdStats.set(name, c);
}

const alertsSent = entries.filter((e) => e.msg === 'alert terkirim').length;
const alertsFailed = entries.filter((e) => e.msg === 'alert gagal dikirim').length;
const alertsSkipped = entries.filter((e) => e.msg === 'alert dilewati: channelId tidak tersedia').length;

console.log('===== EVALUASI LOG Muna Development Trade =====');
console.log(`File     : ${file}`);
console.log(`Baris    : ${entries.length}${broken > 0 ? ` (${broken} baris korup, dilewati)` : ''}`);
const first = entries[0]?.ts ?? '-';
const last = entries.at(-1)?.ts ?? '-';
console.log(`Rentang  : ${first} s/d ${last}`);
console.log('\n-- Level --');
for (const [level, n] of Object.entries(byLevel).sort()) console.log(`  ${level.padEnd(6)}: ${n}`);
console.log('\n-- Scope --');
for (const [scope, n] of Object.entries(byScope).sort((a, b) => b[1] - a[1]))
  console.log(`  ${scope.padEnd(24)}: ${n}`);

console.log('\n-- Statistik Command --');
if (cmdStats.size === 0) console.log('  (belum ada penggunaan command tercatat)');
for (const [name, c] of cmdStats) {
  const avg = c.count ? Math.round(c.totalMs / c.count) : 0;
  console.log(`  ${name.padEnd(10)} dipakai=${c.count} gagal=${c.fail} avg=${avg}ms`);
}

console.log('\n-- Pengiriman Alert TV -> Discord --');
console.log(`  terkirim=${alertsSent} gagal=${alertsFailed} dilewati=${alertsSkipped}`);

console.log('\n-- Top Masalah (warn/error) --');
if (topProblems.length === 0) console.log('  (bersih, tidak ada masalah tercatat)');
for (const [key, g] of topProblems) {
  console.log(`  [${g.count}x] ${key}`);
  console.log(`        terakhir: ${g.lastTs}${g.last.data?.hint ? ` | hint: ${g.last.data.hint}` : ''}`);
}

console.log('\n-- Rekomendasi Otomatis --');
const recs = [];
if (broken > 0) recs.push(`${broken} baris log korup — periksa penulisan log (append paralel?).`);
if (alertsFailed > 0)
  recs.push('Ada alert gagal dikirim — cek permission bot di channel tujuan & DISCORD_ALERT_CHANNEL_ID.');
if (alertsSkipped > 0)
  recs.push('Alert dilewati karena channel belum ketemu — invite bot ke guild / isi DISCORD_ALERT_CHANNEL_ID di .env.');
for (const [key] of topProblems) {
  if (key.includes('secret tidak valid'))
    recs.push('Webhook ditolak secret — samakan header x-tv-secret TradingView dengan TV_WEBHOOK_SECRET.');
  if (key.includes('listener gagal') || key.includes('command gagal'))
    recs.push('Ada listener/command yang crash — perbaiki handler terkait (detail di log recent di bawah).');
  if (key.includes('Tidak ada channel')) recs.push('Channel alert belum ketemu — jalankan node scripts/diag-discord.mjs.');
}
if (byLevel.debug > 0 && (byLevel.info ?? 0) > byLevel.debug * 10)
  recs.push('Banyak log debug — pertimbangkan LOG_LEVEL=info di produksi.');
if (recs.length === 0) recs.push('Sehat. Lanjutkan iterasi fitur (Task #4 PRD: snapshot chart asli).');
recs.forEach((r, i) => console.log(`  ${i + 1}. ${r}`));

console.log('\n-- 10 Masalah Terakhir (detail) --');
for (const e of problems.slice(-10)) {
  console.log(`  ${e.ts} [${e.level}] ${e.scope}: ${e.msg}`);
  if (e.data) console.log(`    ${JSON.stringify(e.data).slice(0, 300)}`);
}
