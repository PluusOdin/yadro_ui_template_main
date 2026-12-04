// @ts-nocheck
// Раздел «Чаты» — МАКЕТ из прототипа интерфейса ядра (yadro-ui/web/chats.js, владелец 22.11.2026), перенесён как есть:
// данные демонстрационные, ничего не уходит наружу. Обёртка для шаблона: S, go, renderSide, ic, esc, toast — ниже;
// список рисуется в #chside (левое меню, вкладка «Чаты»), переписка — в #chview (область содержимого).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Archive, ArrowLeft, BellOff, Briefcase, Building2, Check, CheckCheck, ClipboardList, Contact, Copy, CornerDownLeft, Download, FileSpreadsheet, FileText, Forward, Image, ListFilter, Mail, MessagesSquare, Mic, MoreHorizontal, MoreVertical, Paperclip, Pause, Pin, Play, Plus, Reply, Search, Sparkles, SquareCheck, TextQuote, UserRound, Users, X } from 'lucide-react';
const LUCIDE = { Archive, ArrowLeft, BellOff, Briefcase, Building2, Check, CheckCheck, ClipboardList, Contact, Copy, CornerDownLeft, Download, FileSpreadsheet, FileText, Forward, Image, ListFilter, Mail, MessagesSquare, Mic, MoreHorizontal, MoreVertical, Paperclip, Pause, Pin, Play, Plus, Reply, Search, Sparkles, SquareCheck, TextQuote, UserRound, Users, X };

export const S = { view: 'chat', chat: null as string | null };
let onGo: (id: string | null) => void = () => {};
let onToast: (t: string) => void = () => {};
export function bindChats(o: { go: (id: string | null) => void; toast: (t: string) => void }) { onGo = o.go; onToast = o.toast; }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pascal = (n) => n.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const SVG = {};
const ic = (n) => {
  if (!(n in SVG)) { const I = LUCIDE[pascal(n)]; SVG[n] = I ? renderToStaticMarkup(createElement(I, { size: 16, strokeWidth: 1.8 })) : ''; }
  return `<span class="ic">${SVG[n]}</span>`;
};
const icons = () => {};
const toast = (t) => onToast(t);
function go(view, extra) { S.chat = extra?.chat ?? null; onGo(S.chat); chPaint(); }
export function renderSide() { const el = document.getElementById('chside'); if (el) el.innerHTML = chatsSide(); }

// Раздел «Чаты» ядра — МАКЕТ (владелец 22.11.2026): данные демонстрационные, ничего не уходит наружу.
// Левое меню «Чаты»: поиск (по названиям и тексту сообщений, как в Telegram) + фильтр кнопкой, список чатов.
// Контентная часть: переписка на всю ширину, как в Окне Rabot (без панели клиента справа).

// ---------- демо-данные ----------
const CH_NOW = new Date();
function chAt(daysAgo, hm) { const d = new Date(CH_NOW); d.setDate(d.getDate() - daysAgo); const [h, m] = hm.split(":").map(Number); d.setHours(h, m, 0, 0); return d; }
const CH_KINDS = { client: "Клиенты", staff: "Сотрудники", group: "Группы", ai: "ИИ-помощники" };
const CH_CHANNELS = { tg: "Telegram", wa: "WhatsApp", max: "MAX", in: "Внутренний чат", ai: "ИИ-помощник" };
const CH_FILTERS = [["all", "Все чаты", "messages-square"], ["unread", "Непрочитанные", "mail"], ["client", "Клиенты", "user-round"], ["staff", "Сотрудники", "contact"], ["group", "Группы", "users"], ["ai", "ИИ-помощники", "sparkles"]];
let chSeq = 0;
const m = (d, hm, from, text, x = {}) => ({ id: "m" + (++chSeq), t: chAt(d, hm), from, text, st: from === "me" ? "read" : undefined, ...x });

const CHATS = [
  { id: "sokolova", kind: "client", ch: "tg", name: "Ирина Соколова", status: "была сегодня в 13:05", unread: 2, msgs: [
    m(2, "18:40", "them", "Здравствуйте! Хотим отметить свадьбу 14 декабря, человек 60. Какие залы свободны?"),
    m(2, "18:52", "me", "Ирина, добрый вечер! 14.12 свободны «Лофт» (до 70 гостей) и «Терраса» (до 50). Для 60 гостей подойдёт «Лофт»."),
    m(2, "18:53", "me", "", { att: { kind: "photo", name: "Лофт — банкетная рассадка.jpg", tone: 1 } }),
    m(1, "10:15", "them", "Красиво! А сколько стоит аренда на вечер, с 17:00 до 23:00?"),
    m(1, "10:31", "me", "6 часов — 84 000 ₽. Предоплата 30 %, остаток — за 3 дня до мероприятия. Могу поставить предварительную бронь на сутки."),
    m(0, "12:58", "them", "Да, поставьте, пожалуйста, бронь 🙏"),
    m(0, "13:04", "them", "И можно счёт на предоплату на ИП Соколова? Реквизиты пришлю."),
  ] },
  { id: "vector", kind: "client", ch: "wa", name: "ООО «Вектор» · Антон", status: "в сети", unread: 1, msgs: [
    m(3, "11:20", "them", "Добрый день. Корпоратив 26.12, 40 человек, нужен зал с проектором и кейтерингом."),
    m(3, "11:42", "me", "Антон, здравствуйте! Подойдёт «Конференц-холл»: проектор и звук включены. Кейтеринг — партнёр «Вкусно», меню пришлю."),
    m(3, "11:43", "me", "", { att: { kind: "file", name: "Меню банкет «Вкусно» 2026.pdf", size: "1,2 МБ" } }),
    m(1, "16:05", "them", "Согласовали. Счёт выставляйте на ООО «Вектор», ИНН 7704 512 389."),
    m(1, "16:30", "me", "Счёт № 1184 на 196 000 ₽ — во вложении. Оплата до 05.12.", { st: "read" }),
    m(1, "16:30", "me", "", { att: { kind: "file", name: "Счёт № 1184 от 20.11.2026.pdf", size: "86 КБ" } }),
    m(0, "11:47", "them", "Оплатили, платёжка во вложении. Подтвердите, пожалуйста, бронь."),
  ] },
  { id: "kim", kind: "client", ch: "max", name: "Мария Ким", status: "была вчера в 21:40", unread: 0, msgs: [
    m(1, "21:12", "them", "Добрый вечер. У нас перенос мероприятия, можно вернуть предоплату?"),
    m(1, "21:13", "them", "", { att: { kind: "voice", dur: "0:24" } }),
    m(1, "21:38", "me", "Мария, добрый вечер! По договору предоплата возвращается при отмене не позднее чем за 14 дней — у вас 18, вернём полностью, 25 200 ₽, в течение 5 рабочих дней."),
    m(1, "21:40", "them", "Спасибо большое! Тогда ждём возврат."),
  ] },
  { id: "assistant", kind: "ai", ch: "ai", name: "Ассистент +1", status: "отвечает по данным ядра", unread: 1, msgs: [
    m(0, "08:00", "them", "Доброе утро! Сводка на сегодня:\n• 3 мероприятия: «Лофт» 18:00 (день рождения, 25 гостей), «Терраса» 19:00, «Конференц-холл» 10:00–14:00.\n• 2 предварительные брони истекают сегодня — Соколова (14.12) и Лебедев (06.12).\n• Не оплачены 2 счёта на 118 400 ₽."),
    m(0, "08:05", "me", "Напомни клиентам с истекающей бронью в 12:00."),
    m(0, "08:05", "them", "Готово: поставил напоминание на 12:00. Соколовой уйдёт в Telegram, Лебедеву — в WhatsApp."),
    m(0, "12:01", "them", "Напоминания отправлены. Соколова ответила и просит счёт на предоплату — открыть чат?"),
  ] },
  { id: "finbot", kind: "ai", ch: "ai", name: "Финансовый помощник", status: "Финучёт", unread: 0, msgs: [
    m(1, "19:00", "me", "Сколько поступлений за ноябрь и что с ДДС?"),
    m(1, "19:00", "them", "Ноябрь на 21.11: поступления 1 284 600 ₽, выплаты 912 300 ₽, остаток на счетах 2 106 400 ₽. Крупнейший расход — аренда помещений, 380 000 ₽. Отчёт ДДС — во вложении."),
    m(1, "19:01", "them", "", { att: { kind: "file", name: "ДДС ноябрь 2026.xlsx", size: "42 КБ" } }),
  ] },
  { id: "petrova", kind: "staff", ch: "in", name: "Ольга Петрова", status: "менеджер · в сети", unread: 0, msgs: [
    m(0, "09:12", "them", "Доброе утро! Договор с «Вектором» подписан, скан в карточке сделки."),
    m(0, "09:20", "me", "Отлично, спасибо! Проверь, пожалуйста, оплату — Антон написал, что оплатили."),
    m(0, "09:41", "them", "Оплата пришла, 196 000 ₽. Сделку перевела в «Предоплата получена»."),
  ] },
  { id: "buh", kind: "group", ch: "in", name: "Бухгалтерия", status: "группа · 4 участника", unread: 3, msgs: [
    m(1, "15:10", "Светлана Орлова", "Коллеги, закрываем ноябрь до 3 декабря. Прошу сдать авансовые отчёты."),
    m(1, "15:24", "Дмитрий Лебедев", "Чек за декор «Террасы» — во вложении.", {}),
    m(1, "15:24", "Дмитрий Лебедев", "", { att: { kind: "photo", name: "Чек декор 19.11.jpg", tone: 3 } }),
    m(0, "10:02", "Светлана Орлова", "Дмитрий, спасибо. Ещё нужен акт от кейтеринга за 15.11."),
    m(0, "10:15", "Ольга Петрова", "Акт запросила, пришлют сегодня."),
    m(0, "11:30", "Светлана Орлова", "Напоминаю: возврат Ким 25 200 ₽ — провести до пятницы."),
  ] },
  { id: "lebedev", kind: "staff", ch: "in", name: "Дмитрий Лебедев", status: "администратор площадки · был 10 минут назад", unread: 0, msgs: [
    m(0, "11:02", "them", "«Лофт» на 6 декабря свободен? Клиент спрашивает с 12 до 16."),
    m(0, "11:05", "me", "Свободен. Ставь предварительную бронь, я выставлю счёт."),
    m(0, "11:06", "them", "", { att: { kind: "voice", dur: "0:11" } }),
  ] },
  { id: "morozov", kind: "client", ch: "wa", name: "Алексей Морозов", status: "был вчера", unread: 0, msgs: [
    m(5, "14:30", "them", "Добрый день! День рождения на 20 человек в субботу, есть что-то уютное?"),
    m(5, "14:41", "me", "Здравствуйте, Алексей! «Терраса» — камин, панорамные окна, до 30 гостей. Вот фото."),
    m(5, "14:41", "me", "", { att: { kind: "photo", name: "Терраса вечером.jpg", tone: 2 } }),
    m(5, "15:02", "them", "Берём! Предоплату переведу сегодня."),
    m(4, "10:00", "me", "Предоплата получена, бронь подтверждена. До встречи в субботу!"),
  ] },
  { id: "svet", kind: "client", ch: "tg", name: "Студия «Свет»", status: "фотостудия-партнёр", unread: 0, msgs: [
    m(8, "12:00", "them", "Привет! Можем делать фотосъёмку на ваших мероприятиях со скидкой 15 % для ваших клиентов."),
    m(8, "12:30", "me", "Интересно. Пришлите портфолио и прайс, обсудим партнёрство."),
    m(7, "09:10", "them", "", { att: { kind: "file", name: "Портфолио Студия Свет.pdf", size: "8,4 МБ" } }),
  ] },
  { id: "sales", kind: "group", ch: "in", name: "Отдел продаж", status: "группа · 6 участников", unread: 0, msgs: [
    m(2, "17:45", "Ольга Петрова", "План на декабрь — 32 мероприятия, сейчас забронировано 21."),
    m(2, "17:50", "me", "Давайте запустим рассылку по прошлогодним корпоративным клиентам."),
    m(2, "18:02", "Ольга Петрова", "Сделаю шаблон, завтра покажу."),
  ] },
  { id: "vkusno", kind: "client", ch: "tg", name: "Кейтеринг «Вкусно» · Елена", status: "партнёр", unread: 0, msgs: [
    m(6, "13:20", "them", "Обновили банкетное меню на декабрь, цены прежние."),
    m(6, "13:35", "me", "Спасибо, Елена! Отправим клиентам."),
  ] },
];

// ---------- состояние макета ----------
const CH = { q: "", f: "all", fOpen: false, reply: null, flash: null, playing: null };
const chBy = id => CHATS.find(c => c.id === id);
const chLast = c => c.msgs[c.msgs.length - 1];
const chNorm = s => String(s || "").toLowerCase().replace(/ё/g, "е");
const chMsgText = x => x.text || (x.att ? (x.att.kind === "photo" ? "Фото" : x.att.kind === "voice" ? "Голосовое сообщение" : x.att.name) : "");
const chPreviewText = x => x.text ? x.text.split("\n")[0] : x.att ? (x.att.kind === "photo" ? "🖼 Фото" : x.att.kind === "voice" ? "🎤 Голосовое, " + x.att.dur : "📎 " + x.att.name) : "";
const CH_COLORS = ["#5b8def", "#e0795a", "#3fa886", "#9b7be0", "#d39a2f", "#3fa3bd", "#e06a8f", "#7a8699"];
function chColor(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return CH_COLORS[h % CH_COLORS.length]; }
function chInitials(n) { const w = String(n).replace(/[«»"]/g, "").split(/[\s·]+/).filter(x => x && x !== "ООО"); return ((w[0] || "?")[0] + ((w[1] || "")[0] || "")).toUpperCase(); }
function chHM(d) { return d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }); }
function chDayDiff(d) { const a = new Date(CH_NOW); a.setHours(0, 0, 0, 0); const b = new Date(d); b.setHours(0, 0, 0, 0); return Math.round((a - b) / 864e5); }
function chListTime(d) { const n = chDayDiff(d); if (n === 0) return chHM(d); if (n === 1) return "вчера"; if (n < 7) return d.toLocaleDateString("ru-RU", { weekday: "short" }); return d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" }); }
function chDayTitle(d) { const n = chDayDiff(d); if (n === 0) return "Сегодня"; if (n === 1) return "Вчера"; return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }); }
function chAuthor(c, x) { return x.from === "me" ? "Вы" : x.from === "them" ? c.name : x.from; }

function chAvatar(c, size = 44, who) {
  const name = who || c.name;
  const inner = !who && c.kind === "ai" ? `<span class="ch-av ai" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .36)}px">${ic("sparkles")}</span>`
    : `<span class="ch-av" style="width:${size}px;height:${size}px;background:${chColor(name)};font-size:${Math.round(size * .36)}px">${!who && c.kind === "group" ? ic("users") : esc(chInitials(name))}</span>`;
  const badge = !who && ["tg", "wa", "max"].includes(c.ch) ? `<span class="ch-badge ${c.ch}" title="${CH_CHANNELS[c.ch]}"><i></i></span>` : "";
  return `<span class="ch-avw">${inner}${badge}</span>`;
}
function chChanIcon(c) { return ["tg", "wa", "max"].includes(c.ch) ? `<span class="ch-chi ${c.ch}"><i></i></span>` : ic(c.kind === "ai" ? "sparkles" : c.kind === "group" ? "users" : "building-2"); }
function chChecks(x) { return x.from !== "me" ? "" : `<span class="ch-st ${x.st || ""}">${ic(x.st === "sent" ? "check" : "check-check")}</span>`; }
function chHi(text, q) {
  if (!q) return esc(text);
  const n = chNorm(text), qq = chNorm(q); let i = n.indexOf(qq); if (i < 0) return esc(text);
  const from = Math.max(0, i - 12); let out = (from > 0 ? "…" : "") ; let pos = from;
  while (i >= 0) { out += esc(text.slice(pos, i)) + `<mark>${esc(text.slice(i, i + qq.length))}</mark>`; pos = i + qq.length; i = n.indexOf(qq, pos); }
  return out + esc(text.slice(pos));
}

// ---------- левое меню: поиск, фильтр, список ----------
function chatsSide() {
  const f = CH_FILTERS.find(x => x[0] === CH.f);
  return `<div class="ch-search"><label class="ch-q">${ic("search")}<input id="chq" type="search" placeholder="Поиск" title="Поиск по названиям чатов и тексту сообщений" value="${esc(CH.q)}" autocomplete="off">${CH.q ? `<button class="ch-x" data-chclear="1" aria-label="Очистить">${ic("x")}</button>` : ""}</label>
   <button class="gear ch-fbtn ${CH.f !== "all" ? "on" : ""}" data-chfopen="1" title="Фильтр: ${esc(f[1])}" aria-label="Фильтр чатов">${ic("list-filter")}</button>
   ${CH.fOpen ? `<div class="ch-pop ch-fpop">${CH_FILTERS.map(([k, t, i]) => `<button data-chf="${k}" class="${CH.f === k ? "on" : ""}">${ic(i)}<span>${t}</span>${CH.f === k ? ic("check") : ""}</button>`).join("")}</div>` : ""}</div>
   ${CH.f !== "all" ? `<div class="ch-fchip"><span>${ic(f[2])}${esc(f[1])}</span><button data-chf="all" aria-label="Сбросить фильтр">${ic("x")}</button></div>` : ""}
   <div id="chlist" class="ch-list">${chList()}</div>`;
}
function chFiltered() {
  return CHATS.filter(c => CH.f === "all" || (CH.f === "unread" ? c.unread > 0 : c.kind === CH.f))
    .sort((a, b) => chLast(b).t - chLast(a).t);
}
function chRow(c) {
  const x = chLast(c); const pre = x.from === "me" ? "Вы: " : c.kind === "group" ? x.from.split(" ")[0] + ": " : "";
  return `<button class="ch-row ${S.view === "chat" && S.chat === c.id ? "on" : ""}" data-chat="${c.id}">${chAvatar(c)}
   <span class="ch-rb"><span class="ch-r1"><span class="ch-n">${esc(c.name)}</span><span class="ch-t">${chChecks(x)}${chListTime(x.t)}</span></span>
   <span class="ch-r2"><span class="ch-p">${pre ? `<b>${esc(pre)}</b>` : ""}${esc(chPreviewText(x))}</span>${c.unread ? `<span class="ch-un">${c.unread}</span>` : ""}</span></span></button>`;
}
function chList() {
  const list = chFiltered();
  if (!CH.q.trim()) return list.map(chRow).join("") || `<div class="side-empty">В этом фильтре чатов нет.</div>`;
  const q = CH.q.trim(), qn = chNorm(q);
  const byName = list.filter(c => chNorm(c.name).includes(qn));
  const hits = list.flatMap(c => c.msgs.filter(x => chNorm(chMsgText(x)).includes(qn)).map(x => ({ c, x }))).sort((a, b) => b.x.t - a.x.t).slice(0, 40);
  let h = "";
  if (byName.length) h += `<div class="sgroup">Чаты</div>` + byName.map(chRow).join("");
  h += `<div class="sgroup">Сообщения${hits.length ? " · " + hits.length : ""}</div>`;
  h += hits.map(({ c, x }) => `<button class="ch-row ch-hit" data-chat="${c.id}" data-chmsg="${x.id}">${chAvatar(c, 36)}
    <span class="ch-rb"><span class="ch-r1"><span class="ch-n">${esc(c.name)}</span><span class="ch-t">${chListTime(x.t)}</span></span>
    <span class="ch-r2"><span class="ch-p">${x.from !== "them" ? `<b>${esc(chAuthor(c, x).split(" ")[0])}: </b>` : ""}${chHi(chMsgText(x), q)}</span></span></span></button>`).join("") || `<div class="side-empty">Сообщений не найдено.</div>`;
  return h;
}
function chPaintList() { const l = document.getElementById("chlist"); if (l) { l.innerHTML = chList(); icons(); } }

// ---------- переписка ----------
function chAtt(a, mine) {
  if (a.kind === "photo") return `<div class="ch-photo t${a.tone || 1}">${ic("image")}<span>${esc(a.name)}</span></div>`;
  if (a.kind === "file") return `<div class="ch-file"><span class="ch-fi">${ic(/\.xlsx?$/.test(a.name) ? "file-spreadsheet" : "file-text")}</span><span class="ch-fb"><span class="ch-fn">${esc(a.name)}</span><span class="ch-fs">${esc(a.size || "")}</span></span><button class="ch-ib" data-chtoast="Макет: скачивание файла" aria-label="Скачать">${ic("download")}</button></div>`;
  if (a.kind === "voice") { const bars = Array.from({ length: 34 }, (_, i) => 5 + Math.round(Math.abs(Math.sin(i * 1.7 + a.dur.length)) * 16)); const on = CH.playing === a;
    return `<div class="ch-voice"><button class="ch-play" data-chplay="1" aria-label="Слушать">${ic(on ? "pause" : "play")}</button><span class="ch-wave">${bars.map(b => `<i style="height:${b}px"></i>`).join("")}</span><span class="ch-fs">${esc(a.dur)}</span></div>`; }
  return "";
}
function chMsg(c, x, prev) {
  const newDay = !prev || chDayDiff(prev.t) !== chDayDiff(x.t);
  const sep = newDay ? `<div class="ch-day"><span>${chDayTitle(x.t)}</span></div>` : "";
  const fl = CH.flash === x.id ? " flash" : "";
  const quote = x.reply ? (() => { const r = c.msgs.find(y => y.id === x.reply); return r ? `<div class="ch-quote"><b>${esc(chAuthor(c, r))}</b><span>${esc(chPreviewText(r))}</span></div>` : ""; })() : "";
  const body = (x.text ? `<div class="ch-text">${esc(x.text).replace(/\n/g, "<br>")}</div>` : "") + (x.att ? chAtt(x.att, x.from === "me") : "");
  const meta = `<div class="ch-meta"><span>${chHM(x.t)}</span>${chChecks(x)}<button class="ch-more" data-chmenu="${x.id}" aria-label="Действия с сообщением">${ic("more-horizontal")}</button></div>`;
  if (x.from === "me") return sep + `<div class="ch-m out${fl}" data-mid="${x.id}">${x.text || quote ? `<div class="ch-bub">${quote}${body}</div>` : body}${meta}</div>`;
  const author = x.from === "them" ? c.name : x.from;
  const showHead = newDay || !prev || prev.from !== x.from || (x.t - prev.t) > 15 * 60e3;
  const head = showHead ? `<div class="ch-head">${c.kind === "ai" && x.from === "them" ? `<span class="ch-av ai" style="width:20px;height:20px">${ic("sparkles")}</span>` : `<span class="ch-av" style="width:20px;height:20px;font-size:9px;background:${chColor(author)}">${esc(chInitials(author))}</span>`}<span>${esc(author)}</span></div>` : "";
  return sep + `<div class="ch-m in${fl}" data-mid="${x.id}">${head}${quote}${body}${meta}</div>`;
}
function vChat() {
  const c = chBy(S.chat);
  if (!c) return `<div class="ch-pane"><div class="ch-emptyst"><span class="ch-eic">${ic("messages-square")}</span><h2>Выберите чат</h2><p class="sub">Слева — все переписки: клиенты из Telegram, WhatsApp и MAX, сотрудники, группы и ИИ-помощники. Поиск ищет и по названиям, и по тексту сообщений.</p><span class="pill ch-mock">Макет · данные демонстрационные</span></div></div>`;
  const replyTo = CH.reply && c.msgs.find(x => x.id === CH.reply);
  const hint = c.kind === "ai" ? "Помощник отвечает по данным ядра и с вашими правами" : ["tg", "wa", "max"].includes(c.ch) ? "Ответ уйдёт клиенту в " + CH_CHANNELS[c.ch] : "Внутренний чат";
  return `<div class="ch-pane">
  <div class="ch-top"><button class="ch-ib ch-back" data-chback="1" aria-label="Назад к чатам">${ic("arrow-left")}</button>${chAvatar(c, 36)}
   <div class="ch-ti"><div class="ch-tn">${esc(c.name)}</div><div class="ch-ts">${chChanIcon(c)}<span>${esc(CH_CHANNELS[c.ch])} · ${esc(c.status)}</span></div></div>
   <span class="pill ch-mock">Макет</span>
   <button class="ch-ib" data-chtoast="Макет: поиск по этому чату" aria-label="Поиск в чате">${ic("search")}</button>
   <button class="ch-ib" data-chhead="1" aria-label="Меню чата">${ic("more-vertical")}</button></div>
  <div class="ch-feed" id="chfeed"><div class="ch-in">${c.msgs.map((x, i) => chMsg(c, x, c.msgs[i - 1])).join("")}</div></div>
  <div class="ch-cmpw"><div class="ch-cmp">
   ${replyTo ? `<div class="ch-replybar">${ic("reply")}<div><b>Ответ: ${esc(chAuthor(c, replyTo))}</b><span>${esc(chPreviewText(replyTo))}</span></div><button class="ch-ib" data-chreplyx="1" aria-label="Отменить ответ">${ic("x")}</button></div>` : ""}
   <div class="ch-row1"><button class="ch-ib" data-chplus="1" aria-label="Прикрепить">${ic("plus")}</button>
    <textarea id="chinput" rows="1" placeholder="${c.kind === "ai" ? "Спросите помощника…" : "Сообщение…"}"></textarea>
    <button class="ch-ib" data-chtoast="Макет: запись голосового" aria-label="Голосовое">${ic("mic")}</button>
    <button class="ch-ib" data-chsend="1" aria-label="Отправить">${ic("corner-down-left")}</button></div></div>
   <div class="ch-hint"><span>Enter — отправить · Shift+Enter — новая строка</span><span>${esc(hint)}</span></div></div>
 </div>`;
}
function chAfterPaint(scrollTo) {
  const feed = document.getElementById("chfeed"); if (!feed) return;
  if (scrollTo) { const el = feed.querySelector(`[data-mid="${scrollTo}"]`); if (el) { el.scrollIntoView({ block: "center" }); return; } }
  feed.scrollTop = feed.scrollHeight;
}
function chPaint(scrollTo) {
  const v = document.getElementById("chview"); if (!v || S.view !== "chat") return;
  const keep = document.getElementById("chinput")?.value || "";
  v.innerHTML = vChat(); icons();
  const ta = document.getElementById("chinput"); if (ta) { ta.value = keep; chGrow(ta); }
  chAfterPaint(scrollTo);
}
function chGrow(ta) { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 180) + "px"; }
function chOpen(id, msgId) {
  const c = chBy(id); if (!c) return;
  c.unread = 0; CH.reply = null; CH.flash = msgId || null;
  go("chat", { chat: id }); chPaintList();
  chAfterPaint(msgId);
  if (msgId) setTimeout(() => { CH.flash = null; document.querySelector(`[data-mid="${msgId}"]`)?.classList.remove("flash"); }, 1800);
}
function chSend() {
  const ta = document.getElementById("chinput"); const c = chBy(S.chat); if (!ta || !c) return;
  const text = ta.value.trim(); if (!text) return;
  const x = { id: "n" + Date.now(), t: new Date(), from: "me", text, st: "sent", reply: CH.reply || undefined };
  c.msgs.push(x); CH.reply = null; ta.value = "";
  chPaint(); chPaintList(); document.getElementById("chinput")?.focus();
  setTimeout(() => { x.st = "delivered"; chPaint(); chPaintList(); }, 700);
  if (c.kind === "ai") setTimeout(() => { x.st = "read"; c.msgs.push({ id: "n" + Date.now(), t: new Date(), from: "them", text: "Это макет: здесь ответит ИИ-помощник — по данным ядра и с вашими правами." }); chPaint(); chPaintList(); }, 1300);
  else setTimeout(() => { x.st = "read"; chPaint(); chPaintList(); }, 2200);
}

// ---------- всплывающие меню ----------
function chMenu(anchor, items) {
  chMenuClose();
  const r = anchor.getBoundingClientRect(); const d = document.createElement("div");
  d.className = "ch-pop ch-menu"; d.innerHTML = items.map(([k, t, i, danger]) => `<button data-chmi="${k}" class="${danger ? "danger" : ""}">${ic(i)}<span>${t}</span></button>`).join("");
  document.body.appendChild(d); icons();
  const w = d.offsetWidth, h = d.offsetHeight;
  let left = Math.min(r.right - w, window.innerWidth - w - 8); left = Math.max(8, left);
  let top = r.bottom + 6; if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
  d.style.left = left + "px"; d.style.top = top + "px";
  CH.menuFor = anchor.dataset.chmenu || anchor.dataset.chhead && "head" || anchor.dataset.chplus && "plus";
}
function chMenuClose() { document.querySelectorAll(".ch-menu").forEach(x => x.remove()); }
const CH_MSG_MENU = [["reply", "Ответить", "reply"], ["fwd", "Переслать", "forward"], ["task", "Создать задачу", "square-check"], ["deal", "Создать сделку", "briefcase"], ["copy", "Копировать", "copy"]];
const CH_HEAD_MENU = [["contact", "Открыть контакт", "user-round"], ["pin", "Закрепить чат", "pin"], ["mute", "Без звука", "bell-off"], ["arch", "В архив", "archive"]];
const CH_PLUS_MENU = [["photo", "Фото или видео", "image"], ["file", "Файл", "paperclip"], ["tpl", "Шаблон ответа", "text-quote"], ["form", "Форма для клиента", "clipboard-list"]];

// ---------- события ----------
document.addEventListener("click", e => {
  const t = e.target;
  if (!t.closest(".ch-menu") && !t.closest("[data-chmenu],[data-chhead],[data-chplus]")) chMenuClose();
  if (CH.fOpen && !t.closest(".ch-fpop") && !t.closest("[data-chfopen]")) { CH.fOpen = false; renderSide(); icons(); }
  const el = t.closest("[data-chat],[data-chfopen],[data-chf],[data-chclear],[data-chback],[data-chsend],[data-chmenu],[data-chhead],[data-chplus],[data-chmi],[data-chreplyx],[data-chtoast],[data-chplay]");
  if (!el) return;
  if (el.dataset.chat) { chOpen(el.dataset.chat, el.dataset.chmsg); return; }
  if (el.dataset.chfopen) { CH.fOpen = !CH.fOpen; renderSide(); icons(); return; }
  if (el.dataset.chf) { CH.f = el.dataset.chf; CH.fOpen = false; renderSide(); icons(); return; }
  if (el.dataset.chclear) { CH.q = ""; renderSide(); icons(); document.getElementById("chq")?.focus(); return; }
  if (el.dataset.chback) { go("chat", { chat: null }); return; }
  if (el.dataset.chsend) { chSend(); return; }
  if (el.dataset.chreplyx) { CH.reply = null; chPaint(); return; }
  if (el.dataset.chtoast) { toast(el.dataset.chtoast); return; }
  if (el.dataset.chplay) { const id = el.closest("[data-mid]")?.dataset.mid; const x = chBy(S.chat)?.msgs.find(y => y.id === id); if (x) { CH.playing = CH.playing === x.att ? null : x.att; chPaint(id); } return; }
  if (el.dataset.chmenu) { e.stopPropagation(); chMenu(el, CH_MSG_MENU); return; }
  if (el.dataset.chhead) { chMenu(el, CH_HEAD_MENU); return; }
  if (el.dataset.chplus) { chMenu(el, CH_PLUS_MENU); return; }
  if (el.dataset.chmi) {
    const k = el.dataset.chmi, mid = CH.menuFor; chMenuClose();
    const c = chBy(S.chat); const x = c && c.msgs.find(y => y.id === mid);
    if (k === "reply" && x) { CH.reply = x.id; chPaint(); document.getElementById("chinput")?.focus(); return; }
    if (k === "copy" && x) { try { navigator.clipboard.writeText(chMsgText(x)); } catch (er) {} toast("Скопировано"); return; }
    const msgs = { fwd: "Макет: выбор чата для пересылки", task: "Макет: задача из сообщения — текст и ссылка на чат подставятся", deal: "Макет: сделка из сообщения — контакт подставится из чата",
      contact: "Макет: откроется карточка контакта", pin: "Макет: чат закреплён сверху", mute: "Макет: уведомления выключены", arch: "Макет: чат в архиве",
      photo: "Макет: выбор фото", file: "Макет: выбор файла", tpl: "Макет: шаблоны ответов", form: "Макет: ссылка на форму для клиента" };
    toast(msgs[k] || "Макет"); return;
  }
});
document.addEventListener("contextmenu", e => {
  const mEl = e.target.closest(".ch-m"); if (!mEl) return;
  const btn = mEl.querySelector("[data-chmenu]"); if (!btn) return;
  e.preventDefault(); chMenu(btn, CH_MSG_MENU);
});
document.addEventListener("input", e => {
  if (e.target.id === "chq") { CH.q = e.target.value; chPaintList(); const x = document.querySelector(".ch-q .ch-x"); if (!!CH.q !== !!x) { const pos = e.target.selectionStart; renderSide(); icons(); const q = document.getElementById("chq"); q.focus(); q.setSelectionRange(pos, pos); } }
  if (e.target.id === "chinput") chGrow(e.target);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { chMenuClose(); if (CH.fOpen) { CH.fOpen = false; renderSide(); icons(); } }
  if (e.target.id === "chinput" && e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); chSend(); }
});

export { chatsSide, vChat, chPaint, chAfterPaint, chPaintList, chBy };
