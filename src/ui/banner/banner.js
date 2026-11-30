import markup from './banner.html?raw';
import './banner.css';

const BANNER_DURATION = 5000;

export function createBanner({ mount }) {
  mount.innerHTML = markup;
  const title = mount.querySelector('.world-title');
  const banner = mount.querySelector('.world-banner');

  const fillData = (selector, text) => {
    for (const element of mount.querySelectorAll(selector)) {
      element.textContent = text;
    }
  };

  const setInfo = ({ world, name, objective }) => {
    fillData('[data-world]', world);
    fillData('[data-world-name]', name);
    fillData('[data-world-objective]', objective);
  };

  let bannerTimer;

  return {
    activate(info, { announce = true } = {}) {
      setInfo(info);
      title.hidden = false;
      banner.hidden = false;
      clearTimeout(bannerTimer);
      banner.classList.toggle('hidden', !announce);
      if (announce) bannerTimer = setTimeout(() => banner.classList.add('hidden'), BANNER_DURATION);
    },
    clear() {
      clearTimeout(bannerTimer);
      title.hidden = true;
      banner.hidden = true;
      banner.classList.add('hidden');
    },
  };
}
