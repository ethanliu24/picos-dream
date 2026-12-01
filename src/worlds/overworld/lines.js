import { WIZARD_LABEL } from '../../shared/actors/wizard.js'

const NARRAOTR_LABEL = 'Narrator';

export const intro = {
  speaker: NARRAOTR_LABEL,
  narration: true,
  lines: [
    'Beyond the sky lies a multiverse of interconnected worlds reachable in dreams.',
    'Each world represents a day of the week, shaped by its own element.',
    'The elements are Fire, Water, Wood, Metal, Earth, Sun and Moon.',
    'Together, they form the calendar.',
    'However, there is one entity who despised the very beginning of each week...',
    'The Grand Wizard, a frog who is the #1 Monday hater.',
    'One day, he discovered a technique in an ancient magic book. It claimed that swallowing the Moon would erase every Monday from the calendar.',
    'As a jerk he is, he did just that.',
    'He swallowed the entire moon and now looks like a bowling ball.',
    'What came with it, was that the calendar collapsed, and the seven worlds fell out of balance.',
    'There is only one way to save this, according to the ancient magic book.',
    'Gather the Sun and Moon Essences, brew a soup out of it, and let the one who swallowed the Moon drink it.',
    'And so, someone would have to journey through the dream worlds to restore the calendar...',
  ],
};

export const wakeLines = {
  OVERWORLD_FIRE_RETURN: 'I have a fire source... now I need something to cook in.',
  OVERWORLD_EARTH_RETURN: 'Now I need some water to fill this pot.',
  OVERWORLD_WATER_RETURN: 'Now I need some firewood to get this going.',
  OVERWORLD_WOOD_RETURN: "The fire's ready. Now I just need something to stir it with.",
  OVERWORLD_METAL_RETURN: "A sword... well, I suppose it'll have its use somewhere.",
  OVERWORLD_MOON_RETURN: "That's everything. Time to finish the soup.",
};

export const ending = [
  { speaker: WIZARD_LABEL, lines: ["NOOO! MONDAY'S BACK!"] },
  { speaker: WIZARD_LABEL, lines: ["NOW I HAVE TO GO BACK TO WORK!"] },
  { speaker: WIZARD_LABEL, lines: ["I HAVE CHRONIC KNEE PAIN!"] },
  { speaker: NARRAOTR_LABEL, narration: true, lines: ['Surely, nobody cares about the wizard\'s knee.'] },
  { speaker: NARRAOTR_LABEL, narration: true, lines: ['Well... at least the week is whole again.'] },
];
