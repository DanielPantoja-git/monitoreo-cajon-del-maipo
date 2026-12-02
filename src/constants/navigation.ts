import {
  Activity,
  CloudRain,
  Cpu,
  History,
  Home,
  Map,
  MessageSquareText,
  RadioTower,
  ShieldCheck,
  Thermometer,
  type LucideIcon,
} from 'lucide-react';
import type { UserRole } from '@/types/domain';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: readonly UserRole[];
  /** Además del rol, exige poder gestionar dispositivos (admin o responsable de estación). */
  needsDeviceAccess?: boolean;
}

const ALL: readonly UserRole[] = ['visitor', 'observer', 'admin'];

/** Navegación (PROMPT §21). El orden es el definido en el prompt. */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Inicio', icon: Home, roles: ALL },
  { to: '/precipitaciones', label: 'Precipitaciones', icon: CloudRain, roles: ALL },
  { to: '/temperatura', label: 'Temperatura', icon: Thermometer, roles: ALL },
  { to: '/observaciones', label: 'Observaciones', icon: MessageSquareText, roles: ALL },
  { to: '/historial', label: 'Historial', icon: History, roles: ALL },
  { to: '/mapa', label: 'Mapa', icon: Map, roles: ALL },
  { to: '/mis-estaciones', label: 'Mis estaciones', icon: RadioTower, roles: ['observer', 'admin'] },
  { to: '/dispositivos', label: 'Dispositivos', icon: Cpu, roles: ['observer', 'admin'], needsDeviceAccess: true },
  { to: '/administracion', label: 'Administración', icon: ShieldCheck, roles: ['admin'] },
];

export function navItemsForRole(role: UserRole, { deviceAccess = role === 'admin' } = {}): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role) && (!item.needsDeviceAccess || deviceAccess));
}

export const BRAND_ICON = Activity;
