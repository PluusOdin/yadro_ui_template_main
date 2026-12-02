// «Настроить меню»: сотрудник скрывает лишние объекты из меню (решение 3А, 02.12). Хранится в личных настройках
// шаблона; скрытые объекты остаются на главной — до них всегда можно дойти.
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../state.tsx';
import { menuGroups } from './menu.ts';

export function MenuSettings({ onClose }: { onClose: () => void }) {
  const { model, apps, settings, saveSettings } = useApp();
  const [hidden, setHidden] = useState<string[]>(settings.hidden ?? []);
  const { groups, directories } = menuGroups(model.objects, apps);
  const all = [...groups, ...(directories.length ? [{ key: 'dir', title: 'Справочники', list: directories }] : [])];
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const flip = (key: string, on: boolean) => setHidden((h) => (on ? h.filter((x) => x !== key) : [...h, key]));
  const save = () => { saveSettings({ hidden: hidden.filter((k) => model.objects.some((o) => o.key === k)) }); onClose(); };
  return (
    <>
      <div className="scrim top-layer" onClick={onClose} />
      <div className="dialog wide" role="dialog" aria-modal="true" aria-label="Настроить меню">
        <div className="row-flex"><h2>Объекты в меню</h2><span className="sp" /><button className="btn icon ghost" aria-label="Закрыть" onClick={onClose}><X /></button></div>
        <p className="muted small">Снимите флажок, чтобы убрать объект из меню. Все объекты остаются на главной.</p>
        <div className="menu-tune">
          {all.map((g) => (
            <fieldset key={g.key}>
              <legend>{g.title}</legend>
              {g.list.map((o) => (
                <label key={o.key} className="switch"><input type="checkbox" checked={!hidden.includes(o.key)} onChange={(e) => flip(o.key, e.target.checked)} />{o.title}</label>
              ))}
            </fieldset>
          ))}
        </div>
        <div className="row-flex end">
          {hidden.length > 0 && <button className="btn ghost" onClick={() => setHidden([])}>Показать все</button>}
          <span className="sp" />
          <button className="btn ghost" onClick={onClose}>Отмена</button>
          <button className="btn pri" onClick={save}>Сохранить</button>
        </div>
      </div>
    </>
  );
}
