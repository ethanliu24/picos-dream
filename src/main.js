import { createGame } from './app/game.js';
import './styles.css'

const mount = document.querySelector('#app');

try {
  const urlParams = new URLSearchParams(location.search)
  if (import.meta.env.DEV && urlParams.has('qa')) {
    const { mountPreview } = await import('./dev/preview.js');
    const scene = urlParams.get('scene') ?? urlParams.get('qa');
    mountPreview({ mount, scene });
  } else {
    createGame({ mount });
  }
} catch (error) {
  const notice = document.createElement('p');
  notice.setAttribute('role', 'alert');
  notice.textContent = "Pico's Dream could not start. Reload the page to try again.";
  (mount ?? document.body).replaceChildren(notice);
  console.error(error);
}
