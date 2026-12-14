export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0b0e11',
        panel: '#12161c',
        raised: '#1e2329',
        line: '#2b3139',
        gold: '#f0b90b',
        lime: '#f0b90b',
        mint: '#0ecb81',
        coral: '#f6465d',
        mist: '#848e9c',
        paper: '#eaecef',
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'Helvetica', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        card: '0 12px 40px rgba(0, 0, 0, 0.28)',
      },
    },
  },
  plugins: [],
};
