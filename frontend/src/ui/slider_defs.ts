import type { Component } from '../types/circuit';
import { getPowerSliderDefs, getPowerSliderFallback } from './slider_defs_power';

export interface SliderParamDef {
  key: string;
  title: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  fromProp: (v: number) => number;
  toProp: (v: number) => number;
  format: (v: number) => string;
}

export function getSliderDefs(comp: Component): SliderParamDef[] {
  const p = comp.props || {};
  switch (comp.type) {
    case 'motor_3ph':
    case 'motor_3ph_6pin':
      return [
        {
          key: 'loadRatio',
          title: 'Mekanik Yük',
          unit: '%',
          min: 0,
          max: 100,
          step: 1,
          fromProp: (v) => Math.round(Math.min(1, Math.max(0, v)) * 100),
          toProp: (v) => Math.min(100, Math.max(0, v)) / 100,
          format: (v) => `%${formatNum(v, 1)}`,
        },
      ];
    case 'resistor': {
      const cur = numProp(p.ohms, 1000);
      const min = cur <= 20 ? 0.1 : cur <= 500 ? 1 : 10;
      const max = cur <= 20 ? 50 : cur <= 500 ? 1000 : Math.max(5000, Math.ceil(cur * 3));
      const step = cur <= 20 ? 0.1 : cur <= 500 ? 1 : 10;
      return [
        {
          key: 'ohms',
          title: 'Direnç',
          unit: 'Ω',
          min,
          max,
          step,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) =>
            v >= 1_000_000
              ? `${formatNum(v / 1_000_000, 3)} MΩ`
              : v >= 1000
              ? `${formatNum(v / 1000, 3)} kΩ`
              : `${formatNum(v, 2)} Ω`,
        },
      ];
    }
    case 'dc_source':
      return [
        {
          key: 'voltage',
          title: 'DC Gerilim',
          unit: 'V',
          min: 0,
          max: 24,
          step: 0.1,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${formatNum(v, 2)} V`,
        },
        {
          key: 'rInt',
          title: 'İç Direnç (rInt)',
          unit: 'Ω',
          min: 0,
          max: 50,
          step: 0.5,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${formatNum(v, 2)} Ω`,
        },
      ];
    case 'dc_current_source': {
      const curMa = Math.abs(numProp(p.current, 0.01) * 1000);
      return [
        {
          key: 'current',
          title: 'DC Akım',
          unit: 'mA',
          min: 0,
          max: Math.max(100, Math.ceil(curMa * 3)),
          step: 0.5,
          fromProp: (v) => +(v * 1000).toFixed(3),
          toProp: (v) => v / 1000,
          format: (v) => `${formatNum(v, 2)} mA`,
        },
      ];
    }
    case 'potentiometer': {
      const cur = numProp(p.ohms, 10000);
      return [
        {
          key: 'wiperPos',
          title: 'Sürgü Konumu',
          unit: '%',
          min: 0,
          max: 100,
          step: 1,
          fromProp: (v) => Math.round(Math.min(1, Math.max(0, v > 1 ? v / 100 : v)) * 100),
          toProp: (v) => Math.min(100, Math.max(0, v)) / 100,
          format: (v) => `%${formatNum(v, 0)}`,
        },
        {
          key: 'ohms',
          title: 'Toplam Direnç',
          unit: 'Ω',
          min: 100,
          max: Math.max(20000, Math.ceil(cur * 3)),
          step: 100,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => (v >= 1000 ? `${formatNum(v / 1000, 2)} kΩ` : `${formatNum(v, 1)} Ω`),
        },
      ];
    }
    case 'pwm_source':
      return [
        {
          key: 'dutyCycle',
          title: 'Görev Döngüsü',
          unit: '%',
          min: 0,
          max: 100,
          step: 1,
          fromProp: (v) => Math.min(100, Math.max(0, v)),
          toProp: (v) => Math.min(100, Math.max(0, v)),
          format: (v) => `%${formatNum(v, 1)}`,
        },
        {
          key: 'frequency',
          title: 'Frekans',
          unit: 'Hz',
          min: 1,
          max: 5000,
          step: 1,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${formatNum(v, 1)} Hz`,
        },
        {
          key: 'vHigh',
          title: 'Vhigh',
          unit: 'V',
          min: 0,
          max: 24,
          step: 0.1,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${formatNum(v, 2)} V`,
        },
      ];
    case 'ac_source':
      return [
        {
          key: 'voltageRms',
          title: 'AC Gerilim (RMS)',
          unit: 'V',
          min: 0,
          max: 50,
          step: 0.5,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${formatNum(v, 2)} V`,
        },
        {
          key: 'frequency',
          title: 'Frekans',
          unit: 'Hz',
          min: 1,
          max: 1000,
          step: 1,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${formatNum(v, 1)} Hz`,
        },
      ];
    case 'src_l1':
    case 'src_l2':
    case 'src_l3':
    case 'src_3ph':
      return [
        {
          key: 'voltageRms',
          title: 'Gerilim (RMS)',
          unit: 'V',
          min: 0,
          max: 400,
          step: 1,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${formatNum(v, 2)} V`,
        },
        {
          key: 'frequency',
          title: 'Frekans',
          unit: 'Hz',
          min: 10,
          max: 120,
          step: 1,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${formatNum(v, 2)} Hz`,
        },
      ];
    case 'timer_coil':
    case 'timer_tof_coil':
      return [
        {
          key: 'delaySec',
          title: 'Gecikme Süresi',
          unit: 'sn',
          min: 0.2,
          max: 30,
          step: 0.2,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${formatNum(v, 2)} sn`,
        },
      ];
    default:
      return getPowerSliderDefs(comp);
  }
}

export function getSliderFallback(key: string, compType?: string): number {
  const pwr = getPowerSliderFallback(key);
  if (pwr !== null) return pwr;
  switch (key) {
    case 'loadRatio':
      return 1.0;
    case 'voltage':
    case 'vHigh':
      return 5;
    case 'rInt':
      return 0;
    case 'current':
      return 0.01;
    case 'wiperPos':
      return 0.5;
    case 'dutyCycle':
      return 50;
    case 'voltageRms':
      return compType === 'ac_source' ? 12 : 220;
    case 'frequency':
      return compType === 'pwm_source' ? 100 : 50;
    case 'delaySec':
      return 3;
    default:
      return compType === 'potentiometer' ? 10000 : 1000;
  }
}

export function formatNum(v: number, maxDec: number): string {
  const n = Math.abs(v) < 1e-12 ? 0 : v;
  const out = Number(n.toFixed(maxDec));
  return (Object.is(out, -0) ? 0 : out).toString();
}

function numProp(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}
