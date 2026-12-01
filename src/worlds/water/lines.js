import { SPIRIT_LABEL } from "../../player/spirit";
import { TEAL_LABEL } from "./teal";

const CRAB_LABEL = 'Crab Witness';
const JELLYFISH_LABEL = 'Jellyfish Witness';

export const LOCKDOWN = {
  speaker: TEAL_LABEL,
  lines: [
    'ATTENSSION! Someone has PEED in the ocean!',
    'Beach is CLOSED until we find the little jerk that did it!',
  ],
};

export const SPIRIT_LOCKDOWN_RESPONSE = {
  speaker: SPIRIT_LABEL,
  lines: [
    'Oh no! I need to get out of here...',
    'I should go in the ocean to interview others to find out who, but I don\'t want to swim in piss.',
    'Is there something that can separate me from it?',
  ],
};

export const PRE_LOCKDOWN_SHORE = {
  speaker: SPIRIT_LABEL,
  lines: ["The ocean is dangerous, I don't want to get wet."],
};

export const NO_BUBBLE = {
  speaker: SPIRIT_LABEL,
  lines: ["Someone peed in it, I probably shouldn't go in like this."],
};

export const CRAB = {
  speaker: CRAB_LABEL,
  lines: ['I saw someone swim out wearing a whistle!'],
};

export const JELLYFISH = {
  speaker: JELLYFISH_LABEL,
  lines: [
    'I saw someone sneak back to the lifeguard stand.',
    'Round little figure. Big sunglasses.',
  ],
};

export const WHISTLE_DENIAL = "That's mine! Someone must've stolen it!";

export const EVIDENCE = [
  { id: 'crab', label: 'Someone wearing a whistle entered the water.', reply: 'Lots of people have whistles!' },
  { id: 'whistle', label: 'We found your whistle in the coral.', reply: 'Well... Thanks for finding it?' },
  { id: 'jellyfish', label: 'Someone saw a seal with sunglasses return to your station.', reply: '...' },
];

export const CONFESSION = [
  'Okay, okay! It was me!',
  'I thought nobody would notice!',
  'Can we please just reopen the beach?',
];
