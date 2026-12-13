/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#09070B',
        noir: '#120E16',
        velvet: '#1B1522',
        champagne: {
          100: '#FDF6E3',
          200: '#F8E7B9',
          300: '#F2D27C',
          400: '#E5B94E',
          500: '#D4AF37',
          600: '#B58E24',
        },
        blush: {
          100: '#FFF1F4',
          200: '#FAD6DF',
          300: '#F4B6C2',
          400: '#E88BA0',
          500: '#D46680',
        },
        ivory: '#FFF8F3',
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        gold: '0 10px 40px -10px rgba(212, 175, 55, 0.35)',
        rose: '0 10px 40px -10px rgba(244, 182, 194, 0.25)',
        glass: '0 20px 50px rgba(0, 0, 0, 0.55)',
      },
    },
  },
  plugins: [],
};
