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

## Geometry
radius:  12px controls, 16 to 18px cards
border:  2.5 to 3px ink
shadow:  a solid ink offset, 0 4 to 6px 0, no blur (the result card adds one soft shadow for lift)
Rule: an interactive element keeps at least two of {border, fill, hover/focus delta}.

## Motion
easing: ease-out for presses, cubic-bezier(0.2, 1.4, 0.4, 1) for pops
durations: press 70ms, colour 120ms, pop 380ms
applies to: feedback on action only
prefers-reduced-motion: honored

## Copy
voice: plain, specific sentences that name the piece ("The small carton broke.")
banned openers: Empower, Unlock, Transform, Elevate, Supercharge, Seamless

## Home screen commitments
1. FOCAL POINT: the truck, drawn large on the road, loaded far past its load limit.
2. TENSION: a carton tumbling off the open back, crossing out of the picture towards the text.
3. SIGNATURE ASSET: ink outline with a solid offset shadow, on the title letters, the docket and the button.
4. THE DECISION COMPETITORS WOULD NOT MAKE: the home screen is the game's own world, not a dark page with a screenshot.
5. NAMED EXCEPTION: the docket for today's load is the only element set at an angle (-2deg), slapped on like a sticker.
