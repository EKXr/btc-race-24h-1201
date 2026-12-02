import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

// Filled lots, never decisions, own ladder occupancy and entry prices.
type Lot = { level: number; qty: bigint; price: bigint; cost: bigint; bar: number };
const PARAMS = {"tranche": 200, "base": 50, "step": 25, "takeProfit": 100, "stopLoss": 200, "start": 90, "end": 1380};
const { tranche, base, step, takeProfit, stopLoss, start, end } = PARAMS;
let lots: Lot[] = [];
const highs: bigint[] = [];
let nextId = 0;
const pending = new Map<string, { level: number; all: boolean }>();

await runBars({
  onBatch(state, batch) {
    const index = state.seq - state.warmupBars;
    for (const fill of batch.fills) {
      const intent = pending.get(fill.client_id);
      pending.delete(fill.client_id);
      if (!intent || fill.status !== 'filled') continue;
      if (fill.side === 'buy') {
        lots.push({ level: intent.level, qty: BigInt(fill.qty), price: BigInt(fill.price),
          cost: BigInt(fill.notional_quote_units), bar: index });
      } else if (intent.all) lots = [];
      else lots = lots.filter(lot => lot.level !== intent.level);
    }
    const bar = batch.bars.find(b => b.symbol === 'CBBTC');
    if (!bar) return [];
    highs.push(BigInt(bar.h));
    if (highs.length > 60) highs.shift();
    if (state.warmingUp) return [];
    const close = BigInt(bar.c);
    const high = highs.reduce((a, b) => a > b ? a : b, 0n);
    const qty = lots.reduce((a, lot) => a + lot.qty, 0n);
    const cost = lots.reduce((a, lot) => a + lot.cost, 0n);
    const orders: OrderInput[] = [];
    const sell = (amount: bigint, level: number, all: boolean): void => {
      const client_id = `s${nextId++}`;
      pending.set(client_id, { level, all });
      orders.push({ side: 'sell', client_id, symbol: 'CBBTC', qty: amount, max_slippage_bps: 500 });
    };
    // Stop and time exits take priority. A liquidation reply never also buys.
    if (lots.length && (index >= end ||
        state.value('CBBTC', qty, close) * 10000n <= cost * BigInt(10000 - stopLoss) ||
        index - lots[0].bar >= 360)) { sell(qty, -1, true); return orders; }
    if (index >= end) return [];
    // Take profit is judged lot by lot against each lot's own fill price;
    // only the oldest held lot may sell, one lot per reply. A take-profit
    // reply may also carry ladder buys: the sold level stays occupied until
    // its fill confirms, so it cannot be re-bought in the same reply, while
    // other empty levels may buy on the same bar.
    const atTarget = lots.map(lot => close * 10000n >= lot.price * BigInt(10000 + takeProfit));
    if (atTarget[0]) sell(lots[0].qty, lots[0].level, false);
    if (index < start) return orders;
    let available = state.cash;
    for (let level = 0; level < 5; level++) {
      const amount = BigInt(tranche) * 1000000n;
      if (lots.some(lot => lot.level === level) || available < amount ||
          close * 10000n > high * BigInt(10000 - base - level * step)) continue;
      const client_id = `b${nextId++}`;
      pending.set(client_id, { level, all: false });
      orders.push({ side: 'buy', client_id, symbol: 'CBBTC', notional_quote_units: amount, max_slippage_bps: 500 });
      available -= amount;
    }
    return orders;
  },
});
