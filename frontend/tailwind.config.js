/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        word: {
          blue: '#185ABD',
          blueDark: '#104493',
          ribbonBg: '#F3F4F6',
          workspace: '#E5E7EB',
        },
      },
    },
  },
  plugins: [],
}
