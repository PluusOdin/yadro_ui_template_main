import { call } from './api/client.ts';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
type Row = { object: string; trash: boolean; values: Record<string, unknown> };
type Button = { id: string; title: string; paused: boolean };

function confirmRun(title: string, names: string[], frame: HTMLIFrameElement) {
  const dialog = document.createElement('dialog');
  dialog.className = 'manual-run';
  dialog.innerHTML = `<div class="y-dialog">
    <div class="y-dialog__head"><h2 class="y-dialog__title"></h2></div>
    <div class="y-dialog__body"><p></p><ol></ol></div>
    <div class="y-dialog__foot"><button autofocus class="y-btn">Отмена</button>
    <button class="y-btn y-btn--primary">Запустить</button></div></div>`;
  dialog.querySelector('h2')!.textContent = title;
  dialog.querySelector('p')!.textContent = 'Запустить робота от вашего имени? Записей: ' + names.length;
  const list = dialog.querySelector('ol')!;
  for (const name of names) {
    const li = document.createElement('li');
    li.textContent = name;
    list.append(li);
  }
  document.body.append(dialog);
  return new Promise<boolean>((resolve) => {
    const watch = new MutationObserver(() => { if (!frame.isConnected) dialog.close(); });
    watch.observe(document.body, { childList: true, subtree: true });
    dialog.onclose = () => {
      watch.disconnect();
      dialog.remove();
      resolve(dialog.returnValue === 'run' && frame.isConnected);
    };
    const [cancel, run] = dialog.querySelectorAll('button');
    cancel!.onclick = () => dialog.close();
    run!.onclick = (ev) => { if (ev.isTrusted) dialog.close('run'); };
    dialog.showModal();
  });
}

let busy = false;
// Только запрос на подтверждение. Название, записи и список кнопок получает сама оболочка.
window.addEventListener('message', async (event) => {
  const m = event.data;
  if (m?.type !== 'crm.manual.v1' || event.origin !== 'null' || !event.source) return;
  const frame = [...document.querySelectorAll<HTMLIFrameElement>('iframe.y-frame[src^="/apps/crm/ui/"]')]
    .find(f => f.contentWindow === event.source);
  const port = event.ports[0];
  if (!frame || !port) return;
  port.postMessage({ ready: true });
  const robot = m.robot;
  const ids: string[] = m.ids;
  if (busy || typeof robot !== 'string' || !uuid.test(robot) || !Array.isArray(ids) || !ids.length ||
      ids.some(id => typeof id !== 'string' || !uuid.test(id)) || new Set(ids).size !== ids.length) {
    port.postMessage({ error: busy ? 'Дождитесь завершения запуска' : 'Проверьте выбранные записи' });
    port.close();
    return;
  }
  busy = true;
  try {
    let object = '';
    const names: string[] = [];
    for (let i = 0; i < ids.length; i += 8) {
      if (!frame.isConnected) return;
      const rows = await Promise.all(ids.slice(i, i + 8).map(id => call<Row>('GET', '/records/' + id)));
      for (const row of rows) {
        object ||= row.object;
        if (row.trash || row.object !== object) throw new Error('Выберите действующие записи одного типа');
        const v = row.values;
        names.push(String(v.title || v.full_name || [v.last_name,v.first_name,v.middle_name].filter(Boolean).join(' ') || ids[names.length]));
      }
    }
    const buttons = await call<{ items: Button[] }>('GET', '/robots/buttons?object=' + encodeURIComponent(object));
    const btn = buttons.items.find(x => x.id === robot && !x.paused);
    if (!btn) throw new Error('Робот недоступен для выбранных записей');
    if (!frame.isConnected || !await confirmRun(btn.title, names, frame)) {
      port.postMessage({ cancelled: true });
      return;
    }
    let done = 0, skipped = 0, errors = 0, reason = '';
    for (const record of ids) {
      try {
        const res = await call<{ state: string }>('POST', '/robots/' + robot + '/run', { body: { record } });
        if (res.state === 'done') done++; else skipped++;
      } catch (e) {
        errors++;
        reason ||= e instanceof Error ? e.message : 'Ошибка выполнения';
      }
    }
    port.postMessage({ done, skipped, errors, reason });
  } catch (e) {
    port.postMessage({ error: e instanceof Error ? e.message : 'Ошибка подготовки запуска' });
  } finally { busy = false; port.close(); }
});
