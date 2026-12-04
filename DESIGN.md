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
scale:   home title clamp(40px, 7.5vw, 92px) against 15 to 17px body, about 5:1
tracking: display -0.02em, body 0
leading: display 0.95, body 1.45

## Color
bg:        #1c2142 indigo night (game chrome)   scene: sky #56b4ec to #bfe7f3, hills #a9d8c9 and #7fbf9c, road #5b5563, grass #79b55a
surface:   #fff4df paper (cards, the docket)
text:      #fff8ee on night, #17132b ink on paper and sky   muted: #c6cae8 on night, #5d5470 on paper
accent:    #ffcb47 sun, from the in-game sun
border:    #17132b ink
success / error: #84d977 leaf / #ff7b5c coral
place:     #5cc8ff sky, the leaderboard place sticker beside the score on the result card
accent appears only in: primary buttons, the score sticker, the second word of the title, earned stars
body contrast: ink on sky 7.9:1, ink on paper 16:1, ink on sun 12:1

## World art
The world around the truck is art from two CC0 packs by Kenney, built into one sheet by `tools/build-art.py`. The truck, the cargo and the animals stay drawn by the game, as their shapes are the physics shapes.
Depth sets the outline. Things in the field in front of the road keep the pack's thick dark outline. Trees and houses beside the road get the game's ink outline when the sheet is built, so they sit with the truck as stickers. Clouds have no outline, and trees on the two nearer ridges are plain shapes a shade darker than their ridge.
Nothing stands behind the load on the packing screen.
Each delivery drives through one of five countries, set in `src/client/truck/biomes.ts`. A country changes the look and nothing else. The meadow is the home screen's day and comes round most often, and a hot day is always the desert.

| Country | Sky, top to horizon | Ridges, far to near | Meadow | Field |
| --- | --- | --- | --- | --- |
| Meadow | #56b4ec, #bfe7f3 | #a9d8c9, #93cdb2, #7fbf9c | #8ecb74 | #79b55a |
| Pine forest | #4ba9e2, #c8ebf0 | #a5d5d0, #82c4b6, #5fb19e | #7fcfa3 | #63b77f |
| Autumn | #62b3e6, #f7e6c8 | #f2d6ab, #ecbd84, #e2a362 | #eebf6a | #dcb455 |
| Desert | #56b4ec, #fbe8c4 | #f5dcb6, #eec896, #e4b079 | #f3d4a0 | #efc88f |
| Snow | #69b3e6, #e4f2f9 | #e8f1f6, #d5e6f0, #c1d8e6 | #f4f9fc | #eef5f9 |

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
one row of chrome: the delivery's name opens the levels, the leaderboard and a menu sit beside it
the scene gets everything else; status and messages sit on it and only while they matter
cargo: icon tiles with a count, and only the chosen one shows its name
dock: tools for the chosen piece on the left, Auto-pack and Drive under the right thumb
a sentence that isn't needed right now goes in a fold, a menu, an aria-label or nowhere

## Lost flyer
A lost animal gets a lost-pet flyer on the result card: copier paper in a palette colour, LOST in heavy condensed lettering, a black and white photocopied close-up with dots for shading, and the paper's colour as its one spot colour. It is taped up at a slight angle, with tear-off tabs and one already gone.

## Pedals and clock
Each pedal is its own tank: sky for Slower and leaf for Faster, draining towards the middle of the dock, with the seconds left on it. Where there is a keyboard it carries its key, A or D, as a small paper keycap, and a pedal held by its key sinks like one held by a finger. An empty pedal is plain paper and stays down. The clock is one sticker at the top right: sun while the speed points are full, paper once they fall, coral when they are a penalty.

## Your levels
On the Players tab the player's own things come first, in groups under small ink-soft headings: Your drafts, Your levels, then By other players. Each row of your own is a white sticker for the level itself, with paper icon buttons of the same height beside it: a bin to delete, and on a published level two sheets to edit a copy. Deleting turns the row into a dashed-edged question with a coral Delete button and a white Keep button, and a line under the tabs says what was deleted.

## Animal tips
Each card is a paper card with a sky-blue picture framed in ink: the animal on plank-brown truck bed, with small cartons where the trick needs them and the red dashed line of the open back when the trick sends something out of it. The picture loops every 3.2 seconds and stands still under reduced motion. Under it come the animal's name and one sentence, then the sun Got it button. Shown again beside the animal, it is the same card without the button.

## Copy
voice: plain, specific sentences that name the piece ("The small carton broke.")
banned openers: Empower, Unlock, Transform, Elevate, Supercharge, Seamless

## Life in the scene
Trees lean a degree or so in the wind, chimneys smoke and the windmill turns. In the field snails, ladybirds and mice walk to and fro, a frog hops on the spot, and bees and flies beat their wings under three times a second. Reduced motion stills all of it.

## Home screen commitments
1. FOCAL POINT: the truck, drawn large on the road, loaded far past its load limit.
2. TENSION: a carton tumbling off the open back, crossing out of the picture towards the text.
3. SIGNATURE ASSET: ink outline with a solid offset shadow, on the title letters, the docket and the button.
4. THE DECISION COMPETITORS WOULD NOT MAKE: the home screen is the game's own world, not a dark page with a screenshot.
5. NAMED EXCEPTION: the docket for today's load is the only element set at an angle (-2deg), slapped on like a sticker.
6. THE DOCKET: a tear-off calendar sheet with the day, the job's name, the streak as a flame sticker (a tick once today's is done), one sun button for today's truck, and two paper buttons under it, Tutorial with Sam's face and Levels. No other words on the screen but the title.
