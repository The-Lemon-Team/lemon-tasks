/** @type {import('tailwindcss').Config} */
const lemonPreset = require('@lemon/themes/tailwind');

module.exports = {
  presets: [lemonPreset.default ?? lemonPreset],
  content: [
    "./src/**/*.{html,ts}",
    "./projects/tasks-ui/src/**/*.{html,ts}"
  ],
  theme: {
    extend: {}
  },
  plugins: []
};
