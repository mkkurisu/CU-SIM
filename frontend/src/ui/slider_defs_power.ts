import type { Component } from '../types/circuit';
import type { SliderParamDef } from './slider_defs';

const fmt = (v: number, dec: number): string => {
  const n = Math.abs(v) < 1e-12 ? 0 : v;
  const out = Number(n.toFixed(dec));
  return (Object.is(out, -0) ? 0 : out).toString();
};

const directSlider = (
  key: string,
  title: string,
  unit: string,
  min: number,
  max: number,
  step: number,
  dec = 2
): SliderParamDef => ({
  key,
  title,
  unit,
  min,
  max,
  step,
  fromProp: (v) => v,
  toProp: (v) => Math.min(max, Math.max(min, v)),
  format: (v) => (unit ? `${fmt(v, dec)} ${unit}` : fmt(v, dec)),
});

const milliSlider = (
  key: string,
  title: string,
  minMa: number,
  maxMa: number,
  stepMa: number
): SliderParamDef => ({
  key,
  title,
  unit: 'mA',
  min: minMa,
  max: maxMa,
  step: stepMa,
  fromProp: (v) => v * 1000,
  toProp: (v) => Math.min(maxMa, Math.max(minMa, v)) / 1000,
  format: (v) => `${fmt(v, 2)} mA`,
});

export function getPowerSliderDefs(comp: Component): SliderParamDef[] {
  switch (comp.type) {
    case 'scr':
    case 'triac':
      return [
        milliSlider('triggerI', 'Tetikleme Akımı Igt', 0.1, 100, 0.5),
        milliSlider('holdingI', 'Tutma Akımı Ih', 0.5, 100, 0.5),
      ];
    case 'gto':
      return [
        milliSlider('triggerI', 'Tetikleme Akımı Igt', 0.1, 100, 0.5),
        directSlider('turnOffGain', 'Kapama Kazancı βq', '', 1, 20, 0.5, 1),
      ];
    case 'diac':
      return [directSlider('vbo', 'Kırılma Gerilimi Vbo', 'V', 10, 100, 1, 1)];
    case 'igbt':
      return [
        directSlider('vt', 'Kapı Eşiği Vge(th)', 'V', 1, 12, 0.2, 1),
        directSlider('vceSat', 'Vce(sat)', 'V', 0.2, 5, 0.1, 2),
      ];
    case 'transformer_1ph':
    case 'transformer_ct':
      return [
        directSlider('turnsRatio', 'Sarım Oranı (Np/Ns)', ':1', 0.5, 50, 0.5, 2),
        directSlider('lPrimary', 'Primer İndüktansı Lp', 'H', 0.1, 20, 0.1, 2),
        directSlider('coupling', 'Kuplaj Katsayısı k', '', 0.8, 0.9999, 0.005, 4),
      ];
    case 'opamp':
      return [
        directSlider('vPos', 'Pozitif Ray +Vcc', 'V', 1, 50, 0.5, 1),
        directSlider('vNeg', 'Negatif Ray −Vee', 'V', -50, 0, 0.5, 1),
      ];
    case 'optocoupler':
      return [directSlider('ctr', 'Akım Aktarım Oranı CTR', '', 0.1, 5, 0.05, 2)];
    case 'reg_78xx':
      return [
        directSlider('vOut', 'Çıkış Gerilimi Vout', 'V', 1.5, 24, 0.5, 1),
        directSlider('iMax', 'Akım Sınırı Imax', 'A', 0.1, 5, 0.1, 2),
      ];
    case 'reg_lm317':
      return [
        directSlider('vRef', 'Referans Vref', 'V', 0.5, 5, 0.05, 2),
        directSlider('iMax', 'Akım Sınırı Imax', 'A', 0.1, 5, 0.1, 2),
      ];
    default:
      return [];
  }
}

export function getPowerSliderFallback(key: string): number | null {
  switch (key) {
    case 'triggerI':
    case 'holdingI':
      return 0.01;
    case 'turnOffGain':
      return 4.0;
    case 'vbo':
      return 32.0;
    case 'vt':
      return 4.0;
    case 'vceSat':
      return 1.5;
    case 'turnsRatio':
      return 10.0;
    case 'lPrimary':
      return 4.0;
    case 'coupling':
      return 0.9999;
    case 'vPos':
      return 15.0;
    case 'vNeg':
      return -15.0;
    case 'ctr':
      return 1.0;
    case 'vOut':
      return 5.0;
    case 'vRef':
      return 1.25;
    case 'iMax':
      return 1.0;
    default:
      return null;
  }
}
