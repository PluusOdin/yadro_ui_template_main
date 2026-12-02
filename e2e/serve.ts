// Стенд для ручной проверки: ядро с тестовыми данными и включённым шаблоном. Работает до Ctrl+C.
//   npm run build && node e2e/serve.ts
// Входы: admin, ivanov (флажок «Права»), kuznetsov (без флажков) — пароль печатается.
import { startTemplateStand } from './stand.ts';

const s = await startTemplateStand();
console.log(`Ядро: ${s.origin}\nШаблон: ${s.pack.app} ${s.pack.version}\nПароль: ${s.password}`);
const stop = async () => { await s.close(); process.exit(0); };
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
