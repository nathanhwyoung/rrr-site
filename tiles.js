/* The animated backgrounds. app.js picks one at random on each visit.

   Each tile is one color picture, tiles/NAME.webp. For Grey, app.js puts these
   three numbers on that same picture, so it keeps moving when a visitor
   switches between Grey and Color:

     greyBrightness, greyContrast   bring out the pattern once the color is
                                    gone. Worked out for each tile.
     greyOpacity                    softens it a little toward white, from 0
                                    (invisible) to 1 (solid)

   tiles/still/ has the same pictures, not moving, for people whose device is
   set to avoid motion.

   To take a tile off the site, delete its line here and its pictures in tiles/. */

const TILES = [
  { name: 'drift_3', greyOpacity: 0.925, greyBrightness: 1.288, greyContrast: 10.875 },
  { name: 'shoal_3', greyOpacity: 0.933, greyBrightness: 0.839, greyContrast: 1.302 },
  { name: 'static', greyOpacity: 0.927, greyBrightness: 0.998, greyContrast: 0.973 },
  { name: 'veil_2', greyOpacity: 0.942, greyBrightness: 0.927, greyContrast: 4.426 },
  { name: 'weft_8', greyOpacity: 0.931, greyBrightness: 1.485, greyContrast: 3.018 },
  { name: 'squiggle_9', greyOpacity: 0.937, greyBrightness: 1.1, greyContrast: 4.071 },
  { name: 'signals_3', greyOpacity: 0.919, greyBrightness: 1.834, greyContrast: 0.875 },
  { name: 'flare_4', greyOpacity: 0.942, greyBrightness: 0.739, greyContrast: 1.994 },
  { name: 'twinkle_7', greyOpacity: 0.924, greyBrightness: 0.999, greyContrast: 1.82 },
  { name: 'plaid_3', greyOpacity: 0.924, greyBrightness: 0.994, greyContrast: 1.773 },
  { name: 'rain_5', greyOpacity: 0.92, greyBrightness: 1.326, greyContrast: 1.746 },
  { name: 'ribs_7', greyOpacity: 0.936, greyBrightness: 1.267, greyContrast: 1.069 },
  { name: 'darts_5', greyOpacity: 0.919, greyBrightness: 1.06, greyContrast: 1.496 },
  { name: 'comb_4', greyOpacity: 0.929, greyBrightness: 0.98, greyContrast: 1.196 },
  { name: 'blinds_3', greyOpacity: 0.934, greyBrightness: 0.97, greyContrast: 1.013 },
  { name: 'pins_2', greyOpacity: 0.942, greyBrightness: 0.59, greyContrast: 8.294 },
  { name: 'flock_3', greyOpacity: 0.926, greyBrightness: 1.006, greyContrast: 2.144 },
  { name: 'runway_3', greyOpacity: 0.922, greyBrightness: 1.129, greyContrast: 1.498 },
  { name: 'undertow_3', greyOpacity: 0.918, greyBrightness: 1.017, greyContrast: 0.942 },
  { name: 'runes_2', greyOpacity: 0.928, greyBrightness: 0.88, greyContrast: 1.112 },
  { name: 'lichen_2', greyOpacity: 0.925, greyBrightness: 0.784, greyContrast: 2.013 },
  { name: 'monolith_3', greyOpacity: 0.921, greyBrightness: 1.003, greyContrast: 0.957 },
  { name: 'switchyard_3', greyOpacity: 0.922, greyBrightness: 1.054, greyContrast: 0.971 },
  { name: 'voiceprint_3', greyOpacity: 0.919, greyBrightness: 1.099, greyContrast: 2.022 },
  { name: 'procession_3', greyOpacity: 0.918, greyBrightness: 1.373, greyContrast: 1.004 },
  { name: 'wanderer_3', greyOpacity: 0.942, greyBrightness: 1.076, greyContrast: 1.484 },
  { name: 'gnats_3', greyOpacity: 0.942, greyBrightness: 0.956, greyContrast: 1.598 },
  { name: 'porthole', greyOpacity: 0.934, greyBrightness: 1.166, greyContrast: 1.832 },
  { name: 'silver_2', greyOpacity: 0.938, greyBrightness: 1.045, greyContrast: 1.123 },
  { name: 'drizzle_3', greyOpacity: 0.92, greyBrightness: 1.025, greyContrast: 0.977 },
  { name: 'caldera_4', greyOpacity: 0.935, greyBrightness: 0.956, greyContrast: 1.692 },
  { name: 'old_tide_3', greyOpacity: 0.926, greyBrightness: 1.067, greyContrast: 1.04 },
  { name: 'rubble_2', greyOpacity: 0.923, greyBrightness: 0.977, greyContrast: 1.18 },
  { name: 'perseids', greyOpacity: 0.918, greyBrightness: 1.373, greyContrast: 1.004 },
  { name: 'minnows', greyOpacity: 0.926, greyBrightness: 1.38, greyContrast: 1.056 },
  { name: 'brushfire_3', greyOpacity: 0.926, greyBrightness: 1.239, greyContrast: 1.112 },
  { name: 'abacus_2', greyOpacity: 0.924, greyBrightness: 1.008, greyContrast: 0.992 },
  { name: 'lashes_4', greyOpacity: 0.935, greyBrightness: 1.132, greyContrast: 1.124 },
  { name: 'spines_3', greyOpacity: 0.938, greyBrightness: 0.951, greyContrast: 1.49 },
  { name: 'darkroom_6', greyOpacity: 0.937, greyBrightness: 0.923, greyContrast: 1.069 },
  { name: 'isles_3', greyOpacity: 0.932, greyBrightness: 0.933, greyContrast: 1.155 },
  { name: 'jigsaw_5', greyOpacity: 0.921, greyBrightness: 1.067, greyContrast: 0.946 },
  { name: 'syrup_5', greyOpacity: 0.925, greyBrightness: 1.037, greyContrast: 0.911 },
  { name: 'fault_4', greyOpacity: 0.925, greyBrightness: 0.81, greyContrast: 1.734 },
  { name: 'ferns_5', greyOpacity: 0.923, greyBrightness: 1.121, greyContrast: 0.932 },
  { name: 'ladder_5', greyOpacity: 0.924, greyBrightness: 1.516, greyContrast: 1.311 },
  { name: 'drips_6', greyOpacity: 0.921, greyBrightness: 1.143, greyContrast: 1.102 },
  { name: 'old_scanline_3', greyOpacity: 0.924, greyBrightness: 1.098, greyContrast: 0.945 },
  { name: 'macaw_5', greyOpacity: 0.932, greyBrightness: 1.104, greyContrast: 0.914 },
  { name: 'moon_9', greyOpacity: 0.92, greyBrightness: 1.267, greyContrast: 1.004 },
  { name: 'teeth_4', greyOpacity: 0.928, greyBrightness: 0.867, greyContrast: 1.339 },
  { name: 'mercury_5', greyOpacity: 0.93, greyBrightness: 1.013, greyContrast: 0.871 },
  { name: 'flames_6', greyOpacity: 0.923, greyBrightness: 0.981, greyContrast: 0.957 },
  { name: 'moire_6', greyOpacity: 0.93, greyBrightness: 0.989, greyContrast: 0.932 },
  { name: 'swifts_2', greyOpacity: 0.935, greyBrightness: 1.298, greyContrast: 0.985 },
  { name: 'gossamer_5', greyOpacity: 0.921, greyBrightness: 1.001, greyContrast: 0.925 },
  { name: 'salt_2', greyOpacity: 0.92, greyBrightness: 1.08, greyContrast: 0.921 },
  { name: 'cherryfall_10', greyOpacity: 0.927, greyBrightness: 0.968, greyContrast: 0.946 },
  { name: 'smoulder_4', greyOpacity: 0.922, greyBrightness: 1.047, greyContrast: 0.953 },
];
