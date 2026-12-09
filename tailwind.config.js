/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  safelist: [
    'button-default', 'button-outline', 'button-ghost', 'button-danger', 'button-sm', 'button-icon',
    'badge-green', 'badge-orange', 'badge-purple', 'badge-gray', 'badge-red',
    'avatar-0', 'avatar-1', 'avatar-2', 'avatar-3', 'avatar-4', 'avatar-5',
    'stat-icon-green', 'stat-icon-lime', 'stat-icon-purple', 'stat-icon-peach',
    'announcement-icon-0', 'announcement-icon-1', 'type-annual', 'type-personal', 'type-sick',
  ],
  theme: {
    extend: {
      fontFamily: { sans: ['Manrope', '"Myanmar Text"', '"Noto Sans Myanmar"', 'Padauk', 'sans-serif'] },
      colors: {
        sidebar: { DEFAULT: '#FFFFFF', foreground: '#31483E', accent: '#E7F2EC', 'accent-foreground': '#176B57', border: '#E1E8E3', ring: '#80B39B' },
        primary: { DEFAULT: '#176B57', foreground: '#FFFFFF' },
        background: '#F7F9F8', surface: '#FFFFFF', ink: '#172E29',
        muted: '#7C8984', line: '#E9EEEB',
        brand: { DEFAULT: '#176B57', dark: '#164E40', light: '#E7F2EC', lime: '#D9F49C' },
        peach: '#FFF0E6', orange: '#BD7141', lavender: '#EEEBF9', purple: '#8871B2', danger: '#C44E4E',
      },
    },
  },
  plugins: [],
};
