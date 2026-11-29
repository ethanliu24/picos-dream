import overlayMarkup from './banner.html?raw'
import './banner.css'

const BANNER_DURATION = 5000

export function createBanner({ mount }) {
  const overlay = document.createElement('div');
  overlay.className = 'banner-overlay hidden';
  overlay.innerHTML = overlayMarkup;
  mount.append(overlay);

  const banner = overlay.querySelector('.world-banner');

  const fillData = (selector, text) => {
    for (const element of overlay.querySelectorAll(selector)) {
      element.textContent = text;
    }
  };

  const setInfo = ({ world, name, objective }) => {
    fillData('[data-world]', world);
    fillData('[data-world-name]', name);
    fillData('[data-world-objective]', objective);
  };

  let bannerTimer;

  function clear() {
    clearTimeout(bannerTimer);
    overlay.classList.add('hidden');
    banner.classList.add('hidden');
  }

  return {
    activate(info, { announce = true } = {}) {
      setInfo(info)
      overlay.classList.remove('hidden');
      if (bannerTimer) clearTimeout(bannerTimer);
      banner.classList.toggle('hidden', !announce);
      if (announce) bannerTimer = setTimeout(() => { banner.classList.add('hidden') }, BANNER_DURATION);
    },
    clear,
    dispose() {
      clear();
      overlay.remove();
    }
  }
}
