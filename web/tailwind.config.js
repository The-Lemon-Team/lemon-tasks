/** @type {import('tailwindcss').Config} */
const lemonPreset = require('@lemon/themes/tailwind');

module.exports = {
  presets: [lemonPreset.default ?? lemonPreset],
  content: [
    "./src/**/*.{html,ts}",
    "./projects/tasks-ui/src/**/*.{html,ts}",
    "./node_modules/@lemon/universe-ui/dist/**/*.{js,mjs}"
  ],
  theme: {
    extend: {}
  },
  plugins: []
};
