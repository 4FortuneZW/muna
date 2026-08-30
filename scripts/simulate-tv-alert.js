import 'dotenv/config';

const port = Number(process.env.TV_WEBHOOK_PORT ?? 8788);
const secret = process.env.TV_WEBHOOK_SECRET ?? 'dev-secret';
const symbol = process.env.TV_CHART_SYMBOL ?? 'BTCUSDT';
const interval = process.env.TV_CHART_INTERVAL ?? '15';

const args = process.argv.slice(2);
const message = args.length > 0 ? args.join(' ') : 'Simulasi alert: harga menembus level test';

const res = await fetch(`http://127.0.0.1:${port}/webhook/tv`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-tv-secret': secret },
  body: JSON.stringify({ symbol, interval, message }),
});

console.log('status:', res.status, await res.text());
process.exit(res.ok ? 0 : 1);
