import { describe, expect, it } from 'vitest';
import { navItemsForRole } from './navigation';

const labels = (role: Parameters<typeof navItemsForRole>[0]) =>
  navItemsForRole(role).map((i) => i.label);

describe('navegación por rol', () => {
  it('visitante no ve secciones privadas', () => {
    expect(labels('visitor')).not.toContain('Mis estaciones');
    expect(labels('visitor')).not.toContain('Administración');
    expect(labels('visitor')).toHaveLength(6);
  });
  it('observador ve sus estaciones pero no administración', () => {
    expect(labels('observer')).toContain('Mis estaciones');
    expect(labels('observer')).not.toContain('Dispositivos');
    expect(labels('observer')).not.toContain('Administración');
  });
  it('observador responsable de estación también ve Dispositivos (no Administración)', () => {
    const l = navItemsForRole('observer', { deviceAccess: true }).map((i) => i.label);
    expect(l).toContain('Dispositivos');
    expect(l).not.toContain('Administración');
  });
  it('el visitante nunca ve Dispositivos', () => {
    expect(navItemsForRole('visitor', { deviceAccess: true }).map((i) => i.label)).not.toContain('Dispositivos');
  });
  it('administrador ve todo', () => {
    expect(labels('admin')).toHaveLength(9);
  });
});
