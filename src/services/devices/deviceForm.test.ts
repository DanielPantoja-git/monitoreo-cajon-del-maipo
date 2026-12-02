import { describe, expect, it } from 'vitest';
import { emptyDeviceForm, funnelArea, previewMmPerTip, validateDeviceForm } from './deviceForm';
import { contactStatus, mmPerTip, normalizeSensorConfiguration } from './devicesService';

const base = () => ({ ...emptyDeviceForm('st-1'), device_code: 'sgb-01', name: 'Nodo San Gabriel', ml_per_tip: '10', funnel_mode: 'area' as const, funnel_value: '109,29' });

describe('formulario de dispositivos', () => {
  it('convierte la calibración igual que el servidor: 10 ml / 109,29 cm² = 0,915 mm por vuelco', () => {
    expect(mmPerTip(10, 109.29)).toBeCloseTo(0.915, 3);
    expect(previewMmPerTip(base())).toBeCloseTo(0.915, 3);
  });
  it('el diámetro interior se convierte en área (11,8 cm ≈ 109,36 cm²)', () => {
    expect(funnelArea({ funnel_mode: 'diameter', funnel_value: '11,8' })).toBeCloseTo(109.36, 1);
  });
  it('normaliza el código y arma la configuración', () => {
    const r = validateDeviceForm({ ...base(), pulses_per_tip: '2' }, { isNew: true });
    expect(r.errors).toBeNull();
    expect(r.input?.device_code).toBe('SGB-01');
    expect(r.input?.sensor_configuration).toEqual({ precipitation: { ml_per_tip: 10, funnel_area_cm2: 109.29, pulses_per_tip: 2 } });
  });
  it('rechaza los mismos rangos que el servidor', () => {
    const r = validateDeviceForm({ ...base(), ml_per_tip: '0,2', funnel_value: '5', device_code: 'a b' }, { isNew: true });
    expect(r.errors).toMatchObject({ ml_per_tip: expect.any(String), funnel_value: expect.any(String), device_code: expect.any(String) });
  });
  it('temperatura bajo abrigo exige describir el abrigo; sin abrigo no se publica', () => {
    const sin = validateDeviceForm({ ...base(), has_temp: true, temp_sensor: 'DHT11' }, { isNew: true });
    expect(sin.input?.sensor_configuration.temperature).toEqual({ shielded: false, sensor: 'DHT11' });
    const con = validateDeviceForm({ ...base(), has_temp: true, shielded: true }, { isNew: true });
    expect(con.errors?.shelter).toBeTruthy();
  });
  it('al editar no se exige estación ni código', () => {
    const r = validateDeviceForm({ ...base(), station_id: '', device_code: '' }, { isNew: false });
    expect(r.errors).toBeNull();
  });
  it('estado de contacto según el último envío', () => {
    const now = Date.parse('2026-12-02T15:00:00Z');
    expect(contactStatus(null, now)).toBe('never');
    expect(contactStatus('2026-12-02T14:05:00Z', now)).toBe('ok');
    expect(contactStatus('2026-12-02T10:00:00Z', now)).toBe('late');
    expect(contactStatus('2026-11-30T10:00:00Z', now)).toBe('lost');
  });
  it('configuración en formato antiguo o inválido no produce NaN', () => {
    expect(normalizeSensorConfiguration({ precipitation: 'balancín (simulado)', temperature: 'sensor (simulado)' })).toEqual({});
    expect(normalizeSensorConfiguration(null)).toEqual({});
    expect(normalizeSensorConfiguration({ precipitation: { ml_per_tip: '10', funnel_area_cm2: 109 } })).toEqual({});
    expect(normalizeSensorConfiguration({ precipitation: { ml_per_tip: 10, funnel_area_cm2: 109.29, pulses_per_tip: 2 }, temperature: { shielded: true, sensor: 'SHT31' } }))
      .toEqual({ precipitation: { ml_per_tip: 10, funnel_area_cm2: 109.29, pulses_per_tip: 2 }, temperature: { shielded: true, sensor: 'SHT31' } });
  });
});
