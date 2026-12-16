// Переписка (место чатов main, ui.chats.main): показывает открытый чат; переход к другому чату — своим путём,
// к экрану другого приложения — y.navigate.
import { connectScreen } from '/core/yadro.js';

const el = document.querySelector('#path');
const show = (p) => { el.textContent = `Чат: ${p}`; };
const y = connectScreen({ onPath: show, autoHeight: false });
show(y.startPath);
document.querySelector('#to2').addEventListener('click', () => { y.path('/c/2'); show('/c/2'); });
document.querySelector('#tkit').addEventListener('click', () => y.navigate('/a/tkit/'));
