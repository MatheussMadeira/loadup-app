// Use se o front estiver no Tailwind v3: presets: [require('./design/tailwind.preset.js')]
// e importe design/tokens.css no CSS global.
const v = (name) => `var(--lu-${name})`;

module.exports = {
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: v('brand'), hover: v('brand-hover'), text: v('brand-text'), muted: v('brand-muted') },
        'on-brand': v('on-brand'),
        bg: v('bg'),
        surface: { DEFAULT: v('surface'), 2: v('surface-2') },
        line: { DEFAULT: v('line'), strong: v('line-strong') },
        text: { DEFAULT: v('text'), 2: v('text-2'), 3: v('text-3') },
        data: v('data'),
        warn: v('warn'),
        danger: v('danger'),
      },
      fontFamily: {
        display: [v('font-display')],
        sans: [v('font-body')],
        mono: [v('font-mono')],
      },
      borderRadius: {
        chip: v('radius-sm'),
        control: v('radius-md'),
        card: v('radius-lg'),
        sheet: v('radius-sheet'),
      },
      minHeight: { touch: v('touch') },
      transitionTimingFunction: { lu: v('ease') },
    },
  },
};
