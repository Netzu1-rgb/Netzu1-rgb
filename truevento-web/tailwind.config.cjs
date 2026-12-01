// Tailwind for the website: compiled once into css/tailwind.css (npm run css), so the page
// does not load and run a compiler from another server on every visit.
module.exports = {
  content: ['./index.html', './js/**/*.js'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'sans-serif'], display: ['Outfit', 'sans-serif'] },
      colors: { primary: '#0ea5e9', secondary: '#0284c7', accent: '#38bdf8', dark: '#0f172a' },
    },
  },
}
