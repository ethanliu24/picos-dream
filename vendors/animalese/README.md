# animalese.js

Source and letter recording by Josh Simmons, vendored from [Acedio/animalese.js at 6f18a90](https://github.com/Acedio/animalese.js/tree/6f18a909df12cdddab59438640ac8019b78fac2f). The code uses MIT, the unchanged `animalese.wav` recording uses [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and Pedro Ladaria’s RIFFWAVE encoder is public domain. See [the upstream license](LICENSE.md).

Dreamweek adds module exports and loads the recording outside the constructor so preview disposal can cancel the request. It also declares the encoder’s temporary variable for module strict mode and corrects the WAV header’s byte rate.

The synthesizer also exposes its unsigned PCM directly for Web Audio playback, while preserving the WAV encoder interface.
