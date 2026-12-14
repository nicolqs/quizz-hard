# The Lost Chamber: chamber images

Each chamber can be shown from one pre-rendered image instead of live 3D. Drop the
files below into `public/escape/pano/` and deploy; nothing else changes. A chamber
without a file keeps the live 3D room. Add `?live` to the address to force live 3D.

| Chamber | File (any of `.webp`, `.jpg`, `.png`) | What the picture should show |
| --- | --- | --- |
| Sealed Entrance | `entrance.webp` | Torch-lit stone corridor, steps and a sealed door at the far end, pots, blocks, a jackal statue |
| Hall of Gods | `gods.webp` | Pillared hall, four god figures in niches, a dark doorway, a shaft of sun |
| Burial Chamber | `tomb.webp` | Gold coffin in a stone trough, canopic jars, painted walls, treasure |

- Size: 3840 x 2560 (3:2) or wider, landscape. Keep each under about 1.5 MB (WebP, quality 80).
- Optional depth map for parallax: same name plus `-depth` (`tomb-depth.webp`), greyscale, white = near.
- Only use pictures you have the right to publish.

## What the game adds on top

Flicker around the flames, drifting dust, a slow camera sway, drag and pinch to look
around, bloom and film grade, and a glint on every object that can be examined.

## Where the objects are

Positions live in `lib/escape/adventures/lost-chamber/adventure.ts`, in each chamber's
`backdrop.spots`, as a share of the image from its top left (`x` across, `y` down).
`frieze` is the band where the clue paintings are drawn; `flames` are the fires that flicker.

To fit them to a new picture, open the game with `?spots` in the address and click:
the browser console prints the position of each click, ready to paste.

The current positions were set by eye for the three example pictures (corridor, sunlit
hall, treasure tomb) and will need a pass once the final files are in.

## Prompt starter

"Photorealistic ancient Egyptian [corridor / pillared hall of the gods / royal burial
chamber], cinematic adventure game environment, warm torchlight, volumetric dust,
carved and painted sandstone walls, gold funerary objects, wide shot at eye level,
3:2, highly detailed, no people, no text."
