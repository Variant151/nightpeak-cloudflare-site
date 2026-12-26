// The site's own config.js, so the control center starts from exactly what the site shows today.
import './seed-window.js';
import '../../config.js';

export const config = globalThis.window.NIGHTPEAK_CONFIG;
delete globalThis.window;
