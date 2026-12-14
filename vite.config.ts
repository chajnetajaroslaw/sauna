import { defineConfig } from 'vite'
import { GAME_NAME, GAME_TITLE } from './src/brand.ts'

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'inject-game-brand',
      transformIndexHtml(html) {
        return html
          .replaceAll('%GAME_TITLE%', GAME_TITLE)
          .replaceAll('%GAME_NAME%', GAME_NAME)
      },
    },
  ],
})
