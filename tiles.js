/* The animated backgrounds. app.js picks one at random on each visit.

   Each tile has a picture for each position of the Grey / B/W / Color switch,
   in the tiles/ folder:

     NAME.webp       Color
     NAME_bw.webp    B/W, and also Grey, where it is shown very faintly
     NAME_grey.webp  Grey, for the few tiles marked hasOwnGrey

   greyOpacity is how faint the tile is in Grey, from 0 (invisible) to 1 (solid).
   The numbers differ because darker pictures have to be fainter. They were
   worked out so that every tile looks equally strong behind the page.

   tiles/still/ has the same pictures, not moving, for people whose device is
   set to avoid motion.

   To take a tile off the site, delete its line here and its pictures in tiles/. */

const TILES = [
  { name: 'drift_3', greyOpacity: 0.253 },
  { name: 'shoal_3', greyOpacity: 0.333 },
  { name: 'static', greyOpacity: 0.27 },
  { name: 'veil_2', greyOpacity: 0.42 },
  { name: 'weft_8', greyOpacity: 0.309 },
  { name: 'squiggle_3', greyOpacity: 0.373 },
  { name: 'signals_3', greyOpacity: 0.19 },
  { name: 'flare_3', greyOpacity: 0.42 },
  { name: 'twinkle', greyOpacity: 0.239 },
  { name: 'plaid_3', greyOpacity: 0.241 },
  { name: 'rain_5', greyOpacity: 0.205 },
  { name: 'ribs_7', greyOpacity: 0.359 },
  { name: 'darts_5', greyOpacity: 0.188 },
  { name: 'comb_4', greyOpacity: 0.291 },
  { name: 'blinds_3', greyOpacity: 0.344 },
  { name: 'pins_2', greyOpacity: 0.42 },
  { name: 'flock_3', greyOpacity: 0.258 },
  { name: 'runway_3', greyOpacity: 0.223 },
  { name: 'undertow_3', greyOpacity: 0.182 },
  { name: 'runes_2', greyOpacity: 0.278 },
  { name: 'lichen_2', greyOpacity: 0.249 },
  { name: 'monolith_3', greyOpacity: 0.211 },
  { name: 'switchyard_3', greyOpacity: 0.223 },
  { name: 'voiceprint_2', greyOpacity: 0.189 },
  { name: 'procession_3', greyOpacity: 0.184 },
  { name: 'wanderer_3', greyOpacity: 0.42 },
  { name: 'gnats_3', greyOpacity: 0.42 },
  { name: 'porthole', greyOpacity: 0.339 },
  { name: 'silver_2', greyOpacity: 0.382 },
  { name: 'drizzle_3', greyOpacity: 0.196 },
  { name: 'caldera_4', greyOpacity: 0.351 },
  { name: 'old_tide_3', greyOpacity: 0.263 },
  { name: 'rubble_2', greyOpacity: 0.232 },
  { name: 'perseids', greyOpacity: 0.181 },
  { name: 'minnows', greyOpacity: 0.262 },
  { name: 'brushfire_3', greyOpacity: 0.265 },
  { name: 'abacus_2', greyOpacity: 0.238 },
  { name: 'lashes_4', greyOpacity: 0.35 },
  { name: 'spines_3', greyOpacity: 0.38 },
  { name: 'darkroom_6', greyOpacity: 0.367 },
  { name: 'isles_3', greyOpacity: 0.318 },
  { name: 'jigsaw_5', greyOpacity: 0.209 },
  { name: 'syrup_5', greyOpacity: 0.25 },
  { name: 'fault_4', greyOpacity: 0.246 },
  { name: 'ferns_5', greyOpacity: 0.231 },
  { name: 'ladder_5', greyOpacity: 0.236 },
  { name: 'drips_6', greyOpacity: 0.206 },
  { name: 'old_scanline_3', greyOpacity: 0.241 },
  { name: 'macaw_5', greyOpacity: 0.32 },
  { name: 'moon_9', greyOpacity: 0.202 },
  { name: 'teeth_4', greyOpacity: 0.275 },
  { name: 'mercury_5', greyOpacity: 0.295 },
  { name: 'flames_6', greyOpacity: 0.234 },
  { name: 'moire_6', greyOpacity: 0.296 },
  { name: 'swifts_2', greyOpacity: 0.35 },
  { name: 'gossamer_5', greyOpacity: 0.211 },
  { name: 'salt_2', greyOpacity: 0.197 },
  { name: 'cherryfall_10', greyOpacity: 0.27 },
  { name: 'smoulder_4', greyOpacity: 0.222 },
];
