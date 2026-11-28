import { MathUtils } from 'three';
import { valueNoise } from '../../shared/helpers/random.js';
import { EARTH } from './settings.js';

export function heightAt(x, z) {
  const { clearing, relief, wavelength } = EARTH.terrain;
  const fade = MathUtils.smoothstep(Math.hypot(x, z), clearing, clearing * 2);
  const u = x / wavelength, v = z / wavelength;
  const folds = Math.sin(u * 1.6 + v * .8 + valueNoise(u, v) * 2);
  return fade * relief * (.42 * folds + .9 * valueNoise(u, v) + .18 * valueNoise(3*u, 3*v));
}
