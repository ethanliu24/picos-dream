import markup from './guidance.html?raw';
import './guidance.css';

export function createGuidance({ mount }) {
  mount.innerHTML = markup;
  const objective = mount.querySelector('[data-objective]');
  const objectiveText = objective.querySelector('[data-objective-text]');
  const prompt = mount.querySelector('[data-prompt]');
  const label = prompt.querySelector('span');
  const boss = mount.querySelector('[data-boss-health]');
  const healthBar = boss.querySelector('progress');

  return {
    bossHealth(health, { max = 100 } = {}) {
      boss.hidden = health == null;
      if (health != null) {
        healthBar.max = max;
        healthBar.value = health;
      }
    },
    objective(text) {
      objective.hidden = !text;
      if (objectiveText.textContent !== (text ?? '')) objectiveText.textContent = text ?? '';
    },
    prompt(text) {
      prompt.hidden = !text;
      if (label.textContent !== (text ?? '')) label.textContent = text ?? '';
    },
  };
}
