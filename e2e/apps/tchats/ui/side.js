// Список чатов (место чатов main, ui.chats.side): выбор чата — смена внутреннего пути; открытый — подсвечен.
import { connectScreen } from '/core/yadro.js';

const cur = document.querySelector('#cur');
const show = (p) => {
  cur.textContent = `Открыт: ${p}`;
  for (const b of document.querySelectorAll('button[data-path]')) b.setAttribute('aria-current', String(b.dataset.path === p));
};
const y = connectScreen({ onPath: show, autoHeight: false });
show(y.startPath);
for (const b of document.querySelectorAll('button[data-path]')) b.addEventListener('click', () => { y.path(b.dataset.path); show(b.dataset.path); });
