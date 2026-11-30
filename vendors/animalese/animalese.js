// animalese.js
// (C) 2014 Josh Simmons
// http://github.com/acedio/animalese.js

import { RIFFWAVE } from './riffwave.js';

export const SAMPLE_RATE = 44100;
export const SAMPLES_PER_LETTER = Math.floor(0.075 * SAMPLE_RATE);

export var Animalese = function(letterLibrary) {
  this.letter_library = letterLibrary;
  this.synthesize = function(script, shorten, pitch) {
    function shortenWord(str) {
      if (str.length > 1) {
        return str[0] + str[str.length - 1];
      }
      return str;
    }

    var processed_script = script;
    if (shorten) {
      processed_script =
          script.replace(/[^a-z]/gi, ' ').split(' ').map(shortenWord).join('');
    }

    var sample_freq = SAMPLE_RATE;
    var library_letter_secs = 0.15;
    var library_samples_per_letter =
        Math.floor(library_letter_secs * sample_freq);
    var output_samples_per_letter = SAMPLES_PER_LETTER;

    var data = new Uint8Array(processed_script.length * output_samples_per_letter);
    var upper_script = processed_script.toUpperCase();
    for (var c_index = 0; c_index < processed_script.length; c_index++) {
      var c = upper_script[c_index];
      if (c >= 'A' && c <= 'Z') {
        var library_letter_start =
            library_samples_per_letter * (c.charCodeAt(0) - 'A'.charCodeAt(0));

        for (var i = 0; i < output_samples_per_letter; i++) {
          data[c_index * output_samples_per_letter + i] =
              this.letter_library[44 + library_letter_start + Math.floor(i * pitch)];
        }
      } else { // non pronouncable character or space
        for (var i = 0; i < output_samples_per_letter; i++) {
          data[c_index * output_samples_per_letter + i] = 127;
        }
      }
    }

    return data;
  };

  this.Animalese = function(script, shorten, pitch) {
    var wave = new RIFFWAVE();
    wave.header.sampleRate = SAMPLE_RATE;
    wave.header.numChannels = 1;
    wave.Make(Array.from(this.synthesize(script, shorten, pitch)));

    return wave;
  };
};
