// Servidor sin dependencias: solo módulos nativos de Node.js
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');
const PUBLIC = path.join(__dirname, 'public');
const TIPOS = ['recibo', 'gasto', 'ahorro'];
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };

function leer() {
  try { const d = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); d.debts = d.debts || []; return d; }
  catch { return { entries: [], incomes: {}, debts: [] }; }
}
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const totalPagado = deuda => deuda.payments.reduce((s, p) => s + p.amount, 0);
function limpiarDeuda(b) {
  const total = Number(b.total);
  if (!b.name || !String(b.name).trim() || !(total > 0) || !['tarjeta', 'prestamo', 'otro'].includes(b.kind)) return null;
  return { name: String(b.name).trim().slice(0, 80), kind: b.kind, total };
}
function guardar(d) { fs.writeFileSync(DATA_FILE, JSON.stringify(d, null, 2)); }

function body(req) {
  return new Promise((ok, fail) => {
    let s = '';
    req.on('data', c => { s += c; if (s.length > 1e5) req.destroy(); });
    req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { fail(e); } });
  });
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}
function limpiar(b) {
  const amount = Number(b.amount);
  if (!TIPOS.includes(b.type) || !b.description || !(amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return null;
  return { type: b.type, description: String(b.description).slice(0, 80), amount, date: b.date, paid: !!b.paid };
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/api/data' && req.method === 'GET') return json(res, 200, leer());

    if (p === '/api/entries' && req.method === 'POST') {
      const e = limpiar(await body(req));
      if (!e) return json(res, 400, { error: 'Datos inválidos' });
      const d = leer(); e.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      d.entries.push(e); guardar(d); return json(res, 201, e);
    }

    const m = p.match(/^\/api\/entries\/([\w-]+)$/);
    if (m) {
      const d = leer(); const i = d.entries.findIndex(x => x.id === m[1]);
      if (i < 0) return json(res, 404, { error: 'No encontrado' });
      if (req.method === 'DELETE') { d.entries.splice(i, 1); guardar(d); return json(res, 200, { ok: true }); }
      if (req.method === 'PUT') {
        const e = limpiar(await body(req));
        if (!e) return json(res, 400, { error: 'Datos inválidos' });
        d.entries[i] = { ...e, id: m[1] }; guardar(d); return json(res, 200, d.entries[i]);
      }
    }

    const inc = p.match(/^\/api\/income\/(\d{4}-\d{2})$/);
    if (inc && req.method === 'PUT') {
      const { amount } = await body(req); const d = leer();
      d.incomes[inc[1]] = Math.max(0, Number(amount) || 0); guardar(d); return json(res, 200, { ok: true });
    }

    // ---- Deudas ----
    if (p === '/api/debts' && req.method === 'POST') {
      const x = limpiarDeuda(await body(req));
      if (!x) return json(res, 400, { error: 'Datos inválidos' });
      const d = leer(); x.id = nuevoId(); x.payments = [];
      d.debts.push(x); guardar(d); return json(res, 201, x);
    }
    const dm = p.match(/^\/api\/debts\/([\w-]+)$/);
    if (dm) {
      const d = leer(); const i = d.debts.findIndex(x => x.id === dm[1]);
      if (i < 0) return json(res, 404, { error: 'Deuda no encontrada' });
      if (req.method === 'DELETE') { d.debts.splice(i, 1); guardar(d); return json(res, 200, { ok: true }); }
      if (req.method === 'PUT') {
        const x = limpiarDeuda(await body(req));
        if (!x) return json(res, 400, { error: 'Datos inválidos' });
        if (x.total < totalPagado(d.debts[i])) return json(res, 400, { error: 'El total no puede ser menor a lo que ya pagaste' });
        Object.assign(d.debts[i], x); guardar(d); return json(res, 200, d.debts[i]);
      }
    }
    const pm = p.match(/^\/api\/debts\/([\w-]+)\/payments(?:\/([\w-]+))?$/);
    if (pm) {
      const d = leer(); const deuda = d.debts.find(x => x.id === pm[1]);
      if (!deuda) return json(res, 404, { error: 'Deuda no encontrada' });
      if (req.method === 'POST' && !pm[2]) {
        const b = await body(req); const amount = Number(b.amount);
        if (!(amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return json(res, 400, { error: 'Datos inválidos' });
        if (amount > deuda.total - totalPagado(deuda) + 0.005) return json(res, 400, { error: 'El pago es mayor a lo que debes' });
        const pago = { id: nuevoId(), amount, date: b.date };
        deuda.payments.push(pago); guardar(d); return json(res, 201, pago);
      }
      if (req.method === 'DELETE' && pm[2]) {
        deuda.payments = deuda.payments.filter(x => x.id !== pm[2]); guardar(d); return json(res, 200, { ok: true });
      }
    }

    // Archivos estáticos
    const file = path.join(PUBLIC, p === '/' ? 'index.html' : p);
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); return res.end('No encontrado');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (err) { json(res, 500, { error: 'Error del servidor' }); }
}).listen(PORT, () => console.log(`Abre http://localhost:${PORT}`));
