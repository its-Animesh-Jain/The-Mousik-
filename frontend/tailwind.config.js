/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // The Mousikē palette — deep navy + warm gold accent
        surface: {
          DEFAULT: '#0d0f14',
          raised: '#13161e',
          overlay: '#1a1e28',
          border: '#252a38',
        },
        accent: {
          DEFAULT: '#c9a84c',
          hover: '#dbbe6e',
          muted: '#8a7035',
        },
        text: {
          primary: '#e8e6e1',
          secondary: '#8b8fa8',
          muted: '#4a4e63',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Playfair Display', 'Georgia', 'serif'],
      },
      animation: {
        'spin-slow': 'spin 8s linear infinite',
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
      },
      keyframes: {
        fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } },
        slideUp: { from: { opacity: 0, transform: 'translateY(12px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      },
    },
  },
  plugins: [],
}
