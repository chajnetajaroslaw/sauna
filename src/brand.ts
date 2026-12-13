// Single place to change the game name across the splash screen, HUD brand, and tab title.
export const GAME_NAME = 'Sauna'
export const GAME_TAGLINE = 'Lakeside'
export const GAME_TITLE = GAME_TAGLINE
  ? `${GAME_NAME} — ${GAME_TAGLINE}`
  : GAME_NAME
