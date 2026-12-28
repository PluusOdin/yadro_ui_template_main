// Поля «дата и время» с признаком data-record-date (kit.js): ошибку ввода хранит само поле, в значение React она не попадает.

/**
 * Можно ли брать значения дат внутри root. Неверная дата — курсор в неё; календарь ещё открыт — сообщение.
 * Без этой проверки набранное, но не принятое полем, молча терялось бы.
 */
export function datesReady(root: HTMLElement | null, toast: (text: string, error?: boolean) => void): boolean {
  const bad = root?.querySelector<HTMLInputElement>('.y-datetime > input:invalid');
  if (bad) {
    bad.focus();
    bad.scrollIntoView({ block: 'center' });
    return false;
  }
  // С клавиатуры кнопку можно нажать без pointerdown, пока календарь ещё открыт.
  if (root?.querySelector('.y-datetime[aria-expanded="true"]')) {
    toast('Примените дату в календаре или закройте его', true);
    return false;
  }
  return true;
}
