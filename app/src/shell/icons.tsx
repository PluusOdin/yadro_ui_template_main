// Иконки пунктов меню экранов (Пр-61): имя Lucide или файл .svg/.png в ui/ приложения. Все 1500 иконок Lucide в
// сборку не берём — набор частых; незнакомое имя — общая иконка экрана.
import {
  BadgeDollarSign, Banknote, BarChart3, BedDouble, Bell, Bot, Boxes, Briefcase, Building2, Calculator, Calendar, CalendarClock, CalendarDays,
  CalendarRange, ChartPie, CircleDollarSign, ClipboardList, Clock, CreditCard, Database, File, FileText, Flame, Folder, Gauge, Globe, Handshake,
  Heart, House, Inbox, Kanban, LayoutDashboard, LayoutGrid, LayoutList, List, ListChecks, Mail, Map, MapPin, MessageSquare, MessagesSquare,
  Package, Percent, Phone, PieChart, Receipt, Settings, ShoppingCart, SlidersHorizontal, Sparkles, Star, Store, Table2, Tag, Tags, Target, Tent,
  Truck, User, UserRound, Users, Wallet, Warehouse, Wrench, type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  'badge-dollar-sign': BadgeDollarSign, banknote: Banknote, 'bar-chart': BarChart3, 'bar-chart-3': BarChart3, 'chart-bar': BarChart3,
  'bed-double': BedDouble, bell: Bell, bot: Bot, boxes: Boxes, briefcase: Briefcase, 'building-2': Building2, building: Building2,
  calculator: Calculator, calendar: Calendar, 'calendar-clock': CalendarClock, 'calendar-days': CalendarDays, 'calendar-range': CalendarRange,
  'chart-pie': ChartPie, 'circle-dollar-sign': CircleDollarSign, 'clipboard-list': ClipboardList, clock: Clock, 'credit-card': CreditCard,
  database: Database, file: File, 'file-text': FileText, flame: Flame, folder: Folder, gauge: Gauge, globe: Globe, handshake: Handshake,
  heart: Heart, house: House, home: House, inbox: Inbox, kanban: Kanban, 'layout-dashboard': LayoutDashboard, 'layout-grid': LayoutGrid,
  'layout-list': LayoutList, list: List, 'list-checks': ListChecks, mail: Mail, map: Map, 'map-pin': MapPin, 'message-square': MessageSquare,
  'messages-square': MessagesSquare, package: Package, percent: Percent, phone: Phone, 'pie-chart': PieChart, receipt: Receipt,
  settings: Settings, 'shopping-cart': ShoppingCart, 'sliders-horizontal': SlidersHorizontal, sparkles: Sparkles, star: Star, store: Store,
  table: Table2, 'table-2': Table2, tag: Tag, tags: Tags, target: Target, tent: Tent, truck: Truck, user: User, 'user-round': UserRound,
  users: Users, wallet: Wallet, warehouse: Warehouse, wrench: Wrench,
};

/** Иконка пункта меню экрана приложения. */
export function ScreenIcon({ app, icon }: { app: string; icon?: string | undefined }) {
  if (icon && /\.(svg|png)$/i.test(icon)) return <img className="ico" src={`/apps/${app}/ui/${icon.replace(/^\//, '').split('/').map(encodeURIComponent).join('/')}`} alt="" />;
  const I = (icon && ICONS[icon]) || LayoutGrid;
  return <I />;
}
