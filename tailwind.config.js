/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        space: {
          950: '#050811',
          900: '#090f1d',
          800: '#101a2f',
          700: '#192845',
          600: '#25395e'
        },
        metal: '#94a3b8',
        crystal: '#38bdf8',
        deut: '#34d399',
        energy: '#fbbf24'
      }
    }
  },
  plugins: []
};
