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
  { name: 'drift', greyOpacity: 0.253 },
  { name: 'shoal', greyOpacity: 0.318 },
  { name: 'static', greyOpacity: 0.27 },
  { name: 'veil', greyOpacity: 0.42 },
  { name: 'weft', greyOpacity: 0.309 },
  { name: 'squiggle', greyOpacity: 0.42 },
  { name: 'signals', greyOpacity: 0.19 },
  { name: 'flare', greyOpacity: 0.42 },
  { name: 'twinkle', greyOpacity: 0.239 },
  { name: 'shore_2', greyOpacity: 0.325 },
  { name: 'bloom_2', greyOpacity: 0.42 },
  { name: 'rings_2', greyOpacity: 0.305 },
  { name: 'dropout_2', greyOpacity: 0.42 },
  { name: 'plaid_3', greyOpacity: 0.241 },
  { name: 'rain_3', greyOpacity: 0.338 },
  { name: 'ribs_3', greyOpacity: 0.269 },
  { name: 'hedge_4', greyOpacity: 0.256 },
  { name: 'teeth_2', greyOpacity: 0.246 },
  { name: 'darts_2', greyOpacity: 0.18 },
  { name: 'totems_3', greyOpacity: 0.42 },
  { name: 'comb_3', greyOpacity: 0.283 },
  { name: 'tapestry_3', greyOpacity: 0.304 },
  { name: 'curtain_4', greyOpacity: 0.288 },
  { name: 'pegs', greyOpacity: 0.218 },
  { name: 'moon_2', greyOpacity: 0.281 },
  { name: 'blinds_2', greyOpacity: 0.344 },
  { name: 'pins_2', greyOpacity: 0.42 },
  { name: 'flock_3', greyOpacity: 0.258 },
  { name: 'flames_3', greyOpacity: 0.361 },
  { name: 'runway_3', greyOpacity: 0.223 },
  { name: 'chevrons_4', greyOpacity: 0.42 },
  { name: 'mercury', greyOpacity: 0.313 },
  { name: 'undertow_2', greyOpacity: 0.186 },
  { name: 'runes_2', greyOpacity: 0.278 },
  { name: 'lichen_2', greyOpacity: 0.249 },
  { name: 'monolith_2', greyOpacity: 0.209 },
  { name: 'switchyard_2', greyOpacity: 0.219 },
  { name: 'lifts_2', greyOpacity: 0.189 },
  { name: 'voiceprint_2', greyOpacity: 0.189 },
  { name: 'procession_2', greyOpacity: 0.184 },
  { name: 'wanderer_2', greyOpacity: 0.42 },
  { name: 'gnats_2', greyOpacity: 0.42 },
  { name: 'porthole', greyOpacity: 0.339 },
  { name: 'silver_2', greyOpacity: 0.382 },
  { name: 'mesa_2', greyOpacity: 0.32 },
  { name: 'kingfisher_2', greyOpacity: 0.287 },
  { name: 'drizzle_2', greyOpacity: 0.192 },
  { name: 'caldera_3', greyOpacity: 0.352 },
  { name: 'bellows_3', greyOpacity: 0.208 },
  { name: 'old_melt', greyOpacity: 0.289, hasOwnGrey: true },
  { name: 'old_tide', greyOpacity: 0.259, hasOwnGrey: true },
  { name: 'old_chevron', greyOpacity: 0.233, hasOwnGrey: true },
  { name: 'old_lattice', greyOpacity: 0.206, hasOwnGrey: true },
  { name: 'old_current', greyOpacity: 0.263, hasOwnGrey: true },
  { name: 'old_bayer', greyOpacity: 0.298, hasOwnGrey: true },
];
