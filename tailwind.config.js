/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#DB2777',
          light: '#EC4899',
          dark: '#BE185D',
        },
        secondary: {
          DEFAULT: '#4F46E5',
          light: '#6366F1',
          dark: '#4338CA',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        // Écriture cursive du jeu « La Tournée Son Cadeau », reprise pour le titre de l'accueil
        script: ['"Great Vibes"', '"Snell Roundhand"', '"Apple Chancery"', 'cursive'],
      },
    },
  },
  plugins: [],
};
