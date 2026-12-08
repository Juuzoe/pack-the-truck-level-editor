# DESIGN.md

CONCEPT: Moving day as a sticker book. Every control is a chunky sticker you can press, and the world is a bright day on a bumpy road.
AUDIENCE: Reddit users scrolling the feed on a phone, who decide in two seconds whether to tap a game post.
REMEMBERED-FOR: The overloaded truck with something already falling off the open back.
DIRECTION: Moving-day stickers (the existing system in `src/client/game.css`).
NEVER: gradient text, glows or blurred orbs, emoji as icons, scroll-triggered entrances, invented numbers or quotes.

## Type
display: the rounded system stack in `--font`, weight 800
text:    the same stack, 600 to 700
mono:    none
scale:   the home logo is the team's approved truck picture (`src/client/art/approved-truck-logo.webp`); Play 32px against 15 to 17px body, about 2:1
tracking: display -0.02em, body 0
leading: display 0.95, body 1.45

## Color
bg:        #1c2142 indigo night (game chrome)   scene: the green hills, sky #92d7e7 to #f4fbfd, hills #4f9f2f, road #5b5563, grass #5cab39
surface:   #fff4df paper (cards, the docket)
text:      #fff8ee on night, #17132b ink on paper and sky   muted: #c6cae8 on night, #5d5470 on paper
accent:    #ffcb47 sun, from the in-game sun
border:    #17132b ink
success / error: #84d977 leaf / #ff7b5c coral
place:     #5cc8ff sky, the leaderboard place sticker beside the score on the result card
accent appears only in: primary buttons, the score sticker, the second word of the title, earned stars
body contrast: ink on sky 11.2:1, ink on paper 16:1, ink on sun 12:1

## World art
The world around the truck comes from six CC0 background packs, cut into one sheet for each world by `tools/build-scenes.py`. That tool draws the far pictures of the town and the pyramids itself, as no pack has good ones: for the town, towers, blocks and a back street in three blues, each row paler than the one in front of it, and for the pyramids, dunes and pyramids in pale sand, each with a sunny face and a shaded one. The truck, the cargo and the animals stay drawn by the game, as their shapes are the physics shapes.
The crocodile, sloth, sheep and tortoise come from the team's own picture: flat facets of a few colours inside one brown ink line, each animal with its own ink. `tools/trace-animals.py` cuts the picture into parts (a leg, an ear, a jaw) that the game turns. An animal standing still, as in the cargo list, is that picture unchanged; on the bed the sloth and the crocodile sleep, the crocodile with its jaws open. New animals follow that manner.
The special pieces follow the animals' manner: flat facets of three or four tones inside one brown line (#433027), each drawn on its collision shape.
The ordinary pieces stay simple: flat colours from one palette (wood, rust, cream, sage, steel) inside the ink line, with a few marks such as tape, a label or a handle, and no light, shade or texture. The fifteen pieces from the reference sheets are drawn the same way as the game's own carton, suitcase and barrel: each part (a handle, a wheel, a flange) in its own palette colour with the ink line round it, cream for caps, tape and stripes, a few darker lines, and no shine. Their outline is their collision shape, and player levels were built around it, so a new drawing keeps the outline and puts every detail inside it (`extra-cargo.test.ts` checks both). The openings the editor check names (the anchor's ring, the car door's window, between the trident's prongs) stay open.
Depth sets the line. The truck, the cargo and the animals carry ink. The far picture has no lines at all, as its packs have none. What the game draws by the road has a soft brown line, lighter than ink (#5b4636 in the green hills and the town, #6b5540 by the pyramids), so the scenery stays behind what the player packs. In a world of plain dark shapes (the pine hills, the canyon, the mountains, the sea wall) the roadside is drawn in one colour, a shade darker than the nearest band.
The road is as wide as the truck needs, so the truck stands on it and the dashes pass under it. Its far edge is ink and follows the line the wheels run on. Each world gives it a surface of its own, a lighter band along that edge, dashes or ruts, and a verge: #5b5563 asphalt with a gravel verge in the green hills, kerb stones in town, ochre dashes in the canyon, a #cfb588 sand track with ruts past the pyramids. The home screen draws the green hills' road in the same proportions to its own truck, and its dashes run at the speed of the wheels.
Each world has only what belongs in it, standing on the ground. Things come in at an edge of the picture and pass with the road. Lamps stand at even steps. Nothing stands behind the load on the packing screen.
The words written on the scene itself (OPEN BACK and the like) have a paper edge, so they read over a dark sea or forest as well as a pale sky.
Each delivery drives through one of seven worlds, set in `src/client/truck/scenes.ts`. A world changes the look and nothing else. The green hills are the home screen's day and come round most often, a hot day is always the pyramids, and a level can name its world.

| World | Sky, top to horizon | Far picture, far to near | Ground behind the road | Field |
| --- | --- | --- | --- | --- |
| Green hills | #92d7e7, #f4fbfd | soft clouds, two rows of pale blue hills, green hills | #4f9f2f with a #83cf65 crest | #5cab39 |
| Town | #8dc8ec, #c4e4f4, #f4f1e3 | clouds, far towers, the town's blocks with a church and a big wheel, the back street behind its hedge | #d9d3c6 pavement | #5cab39 |
| Seaside | #8db4cc | clouds, the far coast, the sea | #676767 sea wall | #dccb9c sand |
| Pine hills at dusk | #e9cfc0, #e9d9bb, #d7d3c4, #e9e3b6 | clouds, mauve hills, grey hills with trees | #231a18 | #2a1f1c |
| Canyon | #e7e5e2 | two rows of haze, a mesa, buttes, near buttes | #41362d | #4a3d33 |
| Mountains | #eef1f4 | clouds, peaks, three rows of pine forest | #3b4f61 | #42586b |
| Pyramids | #6fc3cf, #b2e0dc, #f6ecd4 | far dunes, the pyramids and the sphinx, dunes round an oasis, near sand | #ecdcc2 sand | #e6d4b2 |

## Geometry
radius:  12px controls, 16 to 18px cards
border:  2.5 to 3px ink
shadow:  a solid ink offset, 0 4 to 6px 0, no blur (the result card adds one soft shadow for lift)
Rule: an interactive element keeps at least two of {border, fill, hover/focus delta}.

## Motion
easing: ease-out for presses, cubic-bezier(0.2, 1.4, 0.4, 1) for pops
durations: press 70ms, colour 120ms, pop 380ms
applies to: feedback on action, things arriving (cards, dialogs, the dock, messages), and two slow idle loops that invite a press (the Drive and home buttons), never faster than one cycle a second
prefers-reduced-motion: honored

## Layout
one row of chrome: the game's logo in the corner goes back to the home screen, the delivery's name opens the levels, the leaderboard and a menu sit beside it, and there are no arrows; on today's delivery the name says Today and opens nothing, and the result card leads on with Play more levels
the scene gets everything else; status and messages sit on it and only while they matter
tries: each built-in delivery has two, shown as two ink dots on a sun chip while packing ("Try 1 of 2"), a coral chip on the last, and the same dots under the result card's title and beside a level's best in the list
cargo: icon tiles with a count, and only the chosen one shows its name; a piece with an ability of its own has a coral star in the tile's other corner, and tapping the tile says what it does
dock: the route, reset and level tools on the left, Auto-pack and Drive under the right thumb; undo, redo, returning a piece and turning it are on the keyboard and the ring, with no buttons
a sentence that isn't needed right now goes in a fold, a menu, an aria-label or nowhere

## Coming moves
An animal shows what it is about to do a little under a second ahead, in a paper thought bubble over it with an ink line: an arrow for a walk, an arc for a jump, a coral ! for a push building up against a neighbour, puffs for a sneeze and a coral temper mark for a sloth about to throw. The bubble fades in as the moment comes. A jump starts with a crouch and a walk with a lean the way it will go, and an animal standing about breathes and shifts its weight. All of it is drawing: the physics is unchanged.

## Lost flyer
A lost animal gets a lost-pet flyer on the result card: copier paper in a palette colour, LOST in heavy condensed lettering, a black and white photocopied close-up with dots for shading, and the paper's colour as its one spot colour. It is taped up at a slight angle, with tear-off tabs and one already gone.

## Pedals and clock
Each pedal is its own tank: sky for Slower and leaf for Faster, draining towards the middle of the dock, with the seconds left on it. Where there is a keyboard it carries its key, A or D, as a small paper keycap, and a pedal held by its key sinks like one held by a finger. An empty pedal is plain paper and stays down. The clock is one sticker at the top right: sun while the speed points are full, paper once they fall, coral when they are a penalty.

## Your levels
On the Players tab the player's own things come first, in groups under small ink-soft headings: Your drafts, Your levels, then By other players. Each row of your own is a white sticker for the level itself, with paper icon buttons of the same height beside it: a bin to delete, and on a published level two sheets to edit a copy. Deleting turns the row into a dashed-edged question with a coral Delete button and a white Keep button, and a line under the tabs says what was deleted.

## Truck layout in the level editor
The author keeps the usual fixtures or lays the bed out by hand: up to five fixtures (the green mat, a divider, a shelf, a high shelf, a raised step, a ramp, a wheel arch), each placed along the bed with a slider and, for a shelf, a height. A side view of the bed above the rows shows them in the colours the truck draws them in, with the open back on the left as a red dashed line and the cab on the right.

## Animal tips
Each card is a paper card with a sky-blue picture framed in ink: the animal on plank-brown truck bed, with small cartons where the trick needs them and the red dashed line of the open back when the trick sends something out of it. The picture loops every 3.2 seconds and stands still under reduced motion. An animal whose trick changes how it stands steps through the game's own drawings of it: the tortoise inside its shell, the sloth rubbing its head and throwing, the crocodile's jaws open and shut. Before a delivery the card opens for each animal aboard the player has not met, with a line above the picture that says so, and Start packing in place of Got it. Under it come the animal's name and one sentence, then the sun Got it button. Shown again beside the animal, it is the same card without the button.

## Controls
The Controls dialog opens on a picture for each thing to do, like the animal tips: a sky-blue picture framed in ink with one sentence under it (place, move, turn, the pedals, pause, undo). The moves loop once every three seconds and stand still under reduced motion. Every key follows in a fold.

## Copy
voice: plain, specific sentences that name the piece ("The small carton broke.")
banned openers: Empower, Unlock, Transform, Elevate, Supercharge, Seamless

## Life in the scene
The sun smiles, with happy eyes and rosy cheeks drawn in a warm brown (#b8742a), not ink, as it is far away; the home screen's sun has the same face. Trees lean a degree or so in the wind, chimneys smoke, and the windmill and the wind pump turn. Each world has its own life: sheep on the green hills with a balloon over them, sailing boats and a lighthouse that glows and fades by the sea, bats and fireflies at dusk, vultures and a tumbleweed in the canyon, an eagle over the mountains, a caravan of camels past the pyramids. In the field butterflies, a crab or a beetle keep to their spots, and wings beat under three times a second. Reduced motion stills all of it.

## Home screen commitments
1. The title is cargo in a centered vector truck logo on the road. Its three wheels turn; the load moves subtly on its springs.
2. The background uses the gameplay renderer and its existing art sheets. Start at dusk, then mountains, then meadow. Hold each for twelve seconds and crossfade for 1.2 seconds. Keep only the current and upcoming sheets in memory.
3. Scenery and the road scroll while the menu stays fixed to the screen. The meadow fence runs continuously behind the truck. Other worlds keep their own scenery.
4. Three centered buttons: Daily Level (sun), More Levels (paper), Tutorial (paper). No separate Play/continue button, subtitles, surrounding docket or tilted panel.
5. Clean rounded type, warm brown outlines, inset highlights and honey bevels match the logo. Buttons stay level and do not pulse.
6. Reduced motion stops wheel/load animation, scenery movement and automatic background rotation. Hidden tabs do not advance the scenery clock.
7. Preserve static web links and Reddit expanded-mode navigation. Check desktop, narrow layouts and 375×320 / 700×320 feed cards.
