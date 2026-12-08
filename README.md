# Pack the Truck

A physics packing game for Reddit, built with Devvit Web for Reddit's Game of the Day hackathon.

Load a moving-day haul into a side-on truck with an open back, then drive it over a bumpy road and see what arrives. The game has eleven levels: five Draku built in the level editor, and six in the same short, bumpy style that bring the four animals and the other worlds. In the Reddit feed the post shows a home screen with today's load, and the game opens full screen from its Today's truck button. Tutorial beside it opens a short truck of its own, with Sam's tips from the start: four different pieces, a carton, a suitcase, a bench and an ice cube, and a short road with one gentle hill, to learn putting pieces in, moving them and turning them, and that a piece with a star on its card has an ability of its own that tapping the card explains, before the first real delivery. Levels opens the list of levels. The truck logo in the game's top corner goes back to the home screen: in the Reddit post it closes the full-screen game.

## The delivery of the day

Every day at midnight UTC one of the levels becomes the delivery of the day. Played from the home screen it stands alone: the header shows its name and Today, with no way to the other levels, and its result card offers Play more levels, which opens the list. They come round one a day in the order of the Levels tab, starting with the first on 9 December 2026, the first day of judging (`src/shared/daily.ts`). A level added to the end joins the round. The home screen shows it, and the game opens on it. It has its own leaderboard for that day, which starts empty each day and is kept for a week, next to the delivery's all-time board. Finishing it on days in a row builds a streak, shown on the home screen and the result card. In the Reddit post the streak follows the account, and without a server it is kept in the browser.

## The levels

The Levels tab, in order, and the delivery of the day in the same order:

1. **Shelly's first ride** (town): a tortoise and five pieces, two obstacles.
2. **Moving in** (green hills): Draku's. Benches, armchairs, a wardrobe and parcels through two patches of mud.
3. **Garden clearout** (green hills): Draku's. Two wardrobes, a bust and two fallen branches made heavy and tough.
4. **Wool and glass** (seaside): a sheep beside a glass panel, books and a barrel.
5. **Picnic run** (green hills): Draku's. Baskets, rolled rugs, bicycles and a ramp.
6. **Snap's scrapyard** (canyon): a crocodile with barrels, a long crate and a wrench on a washboard road.
7. **Bombs on ice** (pine hills at dusk): Draku's. Two bombs, an ice cube and two crescents over ice and mud.
8. **Mo's mountain pass** (mountains): a sloth under a low branch, with ice on the climb.
9. **Hot sand duo** (pyramids): a tortoise and a sheep with ice, oil and traffic cones through mud and cattle.
10. **Rattle road** (green hills): Draku's. A sloth under ladders, lamps, a coat rack and a scrap panel over four stretches of bumps.
11. **Night zoo convoy** (pine hills at dusk): all four animals and a low bridge.

They are kept in `src/shared/house-levels.ts`, and `levelOrder` in `src/shared/levels.ts` sets their order. `node tools/add-level.mjs level.json` adds a level copied from the editor; it goes on the end of the list, and so of the round of the delivery of the day, until `levelOrder` gives it a place. The levels written by hand before them (the 23 classic deliveries, the new, normal and Maksym's levels below) are no longer listed or played as the delivery of the day. They keep their numbers, which their old scores are kept under.

## The deliveries

Three deliveries are special missions: get a wedding cake there in one piece, keep a family of four tortoises on board, and don't crack a glass aquarium full of fish. Twelve carry animals. The game has four of them: Shelly the tortoise, Wooly the sheep, Mo the sloth and Snap the crocodile. One carries a bomb that goes off on a hard hit.

An animal with a trick of its own gets a card: a short looping picture of the trick on a truck bed, drawn with the game's own art, and one sentence about it. A delivery that carries such an animal opens with the card, before the first piece goes in, the first time the player meets that animal; with several new animals aboard the cards come one after the other. In the level editor, and for a card the player closed early, it opens the first time the animal is picked. Resting the pointer on the animal for a second, holding a finger on it, or keeping the keyboard focus on it shows the card again beside it. Each of the four animals has a card. The cards are in `src/client/truck/animal-tips.ts`.

Deliveries 17 to 20 bring special cargo. Ice cubes have the lowest friction. Glass panels shatter on their first impact on the road. Statues are compact, weigh 60, and can slide and topple. Gravity orbs pull nearby loose cargo towards them, with a strength of 0.00003, and score no points. Loads grow from delivery 9 on, and deliveries 17 to 20 need 13 to 15 pieces each.

Pieces have no health. Only pieces tagged Fragile can break: the lamp, the potted plant, the oil bottle, the wedding cake, the aquarium, the glass panel and the bomb, which goes off when it breaks. A fragile piece breaks on its first hit faster than its break speed, which is set for each piece in Item settings (Breaks at hit speed). Ice has no tag but works the same way, melting away into a puddle on a hard hit. Everything else, animals included, never breaks, and its points don't depend on the ride (`src/shared/fragile.ts`).

Some deliveries supply glue, which is optional and scores nothing. Pick Glue in the cargo list and tap a piece or the floor to coat it, two or three times per delivery. The glue applications setting in Item settings scales that allowance. Coated pieces grip harder, and the coating stays visible, survives a repack and shows in replays. From the keyboard, select a piece, press G, then Enter; with nothing selected, Enter coats the middle of the floor. With some pieces already placed, Auto-pack fits the rest around them and keeps their glue. On an empty or full truck, or when the rest won't fit around them, it packs the whole truck afresh and refills the glue.

Every delivery has its own road, and the first is almost flat. Later ones mix long climbs, high summits, valleys and runs of small hills, while bulky animal loads and fragile missions get smoother roads. A delivery opens with one sentence in the message line that says what it asks, so the first piece can go in straight away. View route shows the whole road: hills, bumps, slow zones, any traffic light or stop, and the depot at the end. On the road, a traffic light makes the truck brake hard and pull away fast, and an oil bottle that breaks leaves a slippery puddle.

## Maksym's levels

Six hard deliveries, each with a truck bed and a road built for its load. Auto-pack rarely gets through them, so where things go is up to you.

- **The morning round.** Four stops on one truck, last in, first out.
- **Glass house.** Rack the glass and keep the gravity orb clear of it.
- **Hot potato.** Carry an impact bomb over a washboard road and hand it over.
- **Zoo break.** Give each animal a bay of its own before they start on each other.
- **Auction on the pass.** More lots than fit, on a mountain road. Save the mirrors and choose the rest.
- **Melting point.** Built around the pedals, with far more Slower than any other level. Rush the crests and the load takes off, and a hard landing melts the ice. Climb a hill below `SLOW_CLIMB_SPEED` (`src/client/truck/climb.ts`) and the engine strains, shaking the load towards the open back, so keep your speed up the hills. The flat, the way down and the small crests never strain it.

## Pedals and the clock

Every delivery has a Faster and a Slower pedal, held with a thumb, with D and A, or with the arrow keys, that take the truck between 0.45 and 1.6 times the road's speed. It never stops, and it drifts back to cruising when you let go. Each level gives a set number of seconds of each. A pedal is its own fuel gauge: its colour drains while it is held, it shows the seconds left, and when it is empty it pops up and does nothing. It spends nothing while the truck is braking, standing at a stop or waiting at a red light.

**Time does not score at the moment.** The team found that points for arriving early ruined the game, so `TIME_SCORES` in `src/shared/clock.ts` is off: the pedals are only a choice the driver makes, the clock is hidden and every delivery's clock is worth nothing, on the server too. With it on, the clock works as follows. The clock counts down from the earliest time the truck can arrive on that level, worked out by driving the real speed rules with Faster held. Until it reaches zero the speed points stay full, a quarter of what the load is worth. After that they fall, past zero at the time of a run with no pedals, and into a penalty that grows faster the later the truck gets, as far as minus a quarter of the load. The score never goes below zero. Stars and missions count the load only, so a slow, careful run keeps its stars and just scores less on the leaderboard.

The seconds per level are in `PEDALS` in `src/shared/levels.ts`. The level editor has a stepper for each pedal, and "Items and levels" can change them on any built-in level. The rules are in `src/shared/clock.ts` and `src/client/truck/drive.ts`.

## New levels

The delivery's name in the header (and Levels on the home screen) opens a list with two tabs: Levels, the game's levels with this browser's best and their tries, and Create, for building levels, the player's drafts and levels, and the levels other players published. New levels holds ten longer, harder deliveries. Their roads run 4,200 to 6,000 instead of 3,000, and Next level went round the ten of them. Auto-pack knows their rules: it puts the pieces for a stop in the blue strip first and stacks nothing on them, and where not everything fits it loads what is worth most for its room and leaves the rest at the warehouse, keeping any pieces the player already chose. Each asks for a choice the classic deliveries don't:

- **A stop on the way.** The truck pulls in at a post office, a vet, a bomb range or a pond, and the workers unload the pieces for it (marked with a blue tag) that are within the blue strip by the open back. A piece out of reach rides on and scores nothing, and taking a piece from under a stack can bring the stack down. So the pieces for the stop have to ride where things fall out.
- **More cargo than fits.** On Antique fair, Garage sale and The grand tour any load can set off. What stays at the warehouse scores nothing, antiques are worth twice their size, and the stars count against a par score rather than the whole load.
- **A hot day.** The desert. Ice no longer melts on its own: as everywhere, a hard hit melts it away into a puddle, and it counts as broken.
- **Missions of their own:** hand everything over at the stop, break nothing, deliver at least so many pieces, or bring every animal home (`MissionKind` in `src/shared/levels.ts`).

A result that left pieces behind or carried them past their stop reports them as `missed`, which the server accepts only on a delivery that has a stop or more cargo than fits.

## Normal levels

The second tab holds levels built around one idea and played through by hand until a thought-out load passes and a careless one fails. A delivery can have several stops (`stops` on a `Job`): the truck pulls in at each in turn, each stop unloads only its own pieces, and the pieces carry their stop's number and colour.

**Three doorsteps** is the first: flour for the bakery, books for the school, then a heavy statue for the museum, all from one strip by the open back that is too narrow for them side by side. It is a last-in, first-out puzzle. The barrels fit laid down and stacked at the back, the books in a column beside them and the statue on the strip's inner line. Anything for a later stop, or for the depot, that rests on an earlier stop's pieces comes down when they leave. Everything by the open back creeps towards it, so the statue, worth the most and the last to go, belongs as far in as the strip allows; at the very back, where Auto-pack puts it, it falls out on the hill. Standing, it can also tip over on the bumps before the museum, and laid on its side it never did. In test runs on the phone and desktop layouts, with that strip and different loads behind it, all three stops were served five times out of five with the statue laid down, for two or three stars depending on the rest of the packing, and five times out of six with it standing.

## Levels from players

The Create tab holds Build a level, the player's own drafts and levels, then the deliveries built by other players. Every player level is labelled as such: the header reads "Player level by u/name" (or "Your level, not published yet" on a test drive), and the list signs each with its author.

**Build a level** opens the editor. The player picks everything from lists: the truck's length and height, a roof, glue, how many of each of 18 kinds of cargo, any of the eight animals, one of the seven worlds, up to three stops (a place, what is unloaded there, and after which part of the road), two to six parts of road (flat, hill, mountain, valley, bumps, washboard), and up to 60 seconds of each speed pedal. Nothing is free text, so a published level carries no words of its author's own; its name is made from its stops ("Post office and vet run").

**Drafts.** Build a level starts a new draft, and a player can have as many as they like, listed under Your drafts with the newest first. Every change is saved in the browser at once. The drafts also go to the server when the editor closes, a test drive starts or the Create tab opens, and the server keeps them under the player's name, so they follow the player to another device. The newest copy of a draft wins, and a draft deleted on one device does not come back from another. Signed out of Reddit, or on a copy with no server, the drafts stay in the browser. Publishing a draft moves it from the drafts to the player's levels. While levels are being made, a draft that is a whole level also has a button in the list that puts it at the end of the Levels tab, in that browser only, with no server and no test drive. Putting the same draft in again replaces it, and its bin takes it out. On a copy with no server, Publish this level on the result card puts the draft there too and says that it is not online. Publishing and opening the Create tab always ask the site, even in a page that was open before the site had a database. This is a tool for the team, not for players: it is never on in the Reddit post, and `TEAM_LEVELS_IN_NEW` in `src/shared/custom.ts` takes it off the website as well. The clipboard button beside it copies the draft as text. Saved in a file, `node tools/add-level.mjs level.json "Its name"` adds that level to the end of the Levels tab for everyone, with its own scores, in `src/shared/house-levels.ts`. Only ever add to the end of that list: a level's place in it is its number. The code is in `src/client/truck/drafts.ts` and `src/server/core/custom.ts`.

**Obstacles** go on the road map in the editor: a side view of the whole road, in close-up (it scrolls) or fitted to the width. The player picks one of 20 obstacles and taps the road to put it there, or taps one to select, move or remove it; with the keyboard, the arrow keys move a marker or the selected obstacle, Enter puts one down, `[` and `]` select, and Delete removes. A road takes up to 40, and nothing stops ten in a row, but the level still has to be finished with two stars before it can be published. Each obstacle acts on the truck or the load by itself:

- The shape of the road: speed bump, pothole, log, rock, railway crossing, cattle grid, tree roots, kerb, steps, ditch, ramp (the truck takes off) and humpback bridge.
- The truck's speed: a stop sign brakes it almost to a stop, mud and roadworks slow it down, ice speeds it up.
- From above, on an open truck: a low bridge, a low branch and a height bar hit anything stacked higher than 2.2, 2.7 or 3.2 metres. They are solid bodies carried past the bed, and the lowest one is drawn as a red line in the truck while packing. A gust of wind pushes whatever sticks up above the cab toward the open back. A roof keeps all four off.

The rules are in `src/shared/obstacles.ts`. In a `CustomSpec` each obstacle is its kind, its part of the road and how far along that part it is in percent; `customLevel` places it so it never reaches a stop's flat stretch. Levels published before obstacles have none and play as before.

**Test drive** plays the draft. A run that completes the mission with two stars' worth of the load proves the level can be done, and only then does the result card offer **Publish this level**. The browser remembers the proven run with the draft, so a draft can also be published from its row on the Create tab, until it is changed: a draft with no proof of its own has **Test drive to publish** there instead. A run with custom item settings proves nothing. `PUBLISH_WITHOUT_PROOF` in `src/shared/custom.ts` is a switch for the team and is off. Set to true, every draft that is a whole level has Publish in its row at once and the server takes it with no run, for every player and not only the team. Published levels are listed newest first with how other trucks fared: "3 of 7 wrecked". A run by another player that loses, breaks or misses anything, or fails the mission, is a wreck for the author; the author's own runs don't count. After a run the card says where the player stands among the level's drivers. A player can publish as many levels as they like. Under Your levels the player can play each of their levels, edit it, edit a copy of it as a new draft, or delete it with its board and its count of wrecks. Editing a published level opens a draft tied to it (`of` in `CustomDraft`), and players get the old level until the changes are proven and published. They replace the level under the same id, and its board and its counts start again (`updateCustom`). If the level was deleted in the meantime, they are published as a new one.

**Balance on this level** in the editor changes how big, heavy and strong each piece on board is, for that level only, in the steps of `BALANCE_STEPS`. It is part of the `CustomSpec`, so it is published with the level and checked by the server. A bigger piece is worth more points. Size changes the piece's scale in the job; weight and strength go along as `job.balance` and are put on top of the game's own item settings (`balancedSettings`). The packing hint says what is unusual about a piece. Deleting a draft or a level asks first, in its own row.

The description is a `CustomSpec` (`src/shared/custom.ts`), checked by `parseCustomSpec` on the client and the server, and `customLevel` turns it into the same `Job` and road the built-in levels use, with a flat stretch as long as the truck at each stop. The game plays it in the level slot `CUSTOM_LEVEL`. The server side is `src/server/core/custom.ts` with the routes `GET /api/custom`, `GET /api/custom/:id`, `POST /api/custom` and `POST /api/custom/:id/run`; on the web they share the score rate limit.

## The garage

Playing earns paints, wheels and extras for the truck and outfits for the driver in the cab. There are ten paints (Classic coral to start with, then Sky blue, Sunny yellow, Mint green, Rose pink, Sea teal, Plum purple, Racing red with a white stripe, Midnight blue and Gold with a star on the door), six sets of wheels (cream hubcaps to start with, then chrome hubcaps, red rims, whitewall tyres, five-spoke sport rims and gold rims), three extras for the cab (a pennant on an aerial that flutters as the truck goes, a roof light that flashes while it moves, and fuzzy dice that swing in the window), and seven outfits over the driver's usual green cap (a red driver's cap, a party hat, a bobble hat, sunglasses, a flower on the cap, headphones and a crown). The first ones come within a first session: Sky blue for finishing any delivery, the party hat for finishing the delivery of the day. The last ones take days: Gold needs three stars on ten deliveries, and the crown a seven-day streak. The result card says what a run earned, and the **Garage** button beside the packing controls lists everything, with the rule and the progress ("3 of 5") for what is still locked. Picking one puts it on straight away, for every ride, replays included. The animals are not dressed from the garage: each kind gets a look at random when a delivery opens (a cap, a party hat, a flower, a crown, a bow, a beanie, a top hat, bunny or cat ears, sunglasses, or quite often nothing), keeps it for the whole delivery, and gets a new one on the next attempt.

The rules are in `src/shared/garage.ts` (`REWARDS`, `countRun`), and the colours, drawings, storage and dialog in `src/client/truck/garage.ts`. Progress is kept in the browser. Runs with custom item settings don't count, and a level from a player counts as a delivery, with its animals and stops, but not for stars or missions.

## Animals and cargo

The animals have names (Shelly the tortoise, Snap the crocodile) and react to the ride by size: small ones wobble and squash on bumps, while big ones barely sway. Anything put on an animal's back slides off. They panic with their mouths open near the open back, and yelp when they fall out. A family of one kind, like the four tortoises, has no names of its own. They have no health and never get hurt: they land on the road and run after the truck, offended. As they are counted at the depot, each one says what it thought of the ride in a speech bubble (hanging off or nearly falling out of the open back, a trip spent scared, being woken up, or sliding about), and an animal that arrives always scores its full points. Those that arrive dance. Mo the sloth sleeps until something lands on it, then wakes up grumpy and throws it towards the open back.

A trick going off is felt as well as seen: the sheep's wool goes boing and puffs a few tufts, a bump on the tortoise's head knocks on its shell and sets it rocking, the woken sloth jumps and its throw whooshes, and the crocodile's bite snaps, throws off stars and jolts the picture. While packing, an animal watches a piece held over the spot that sets off its trick, with a warning bubble over it: the sheep crouches with its ears up, the tortoise draws its head back, the sloth half raises its throwing arm, and the crocodile's jaws gape and twitch. None of it moves a piece; it is in `src/client/truck/animal-feedback.ts` and the drawing, and less motion turns the jumps, shakes and twitches off.

Until 7 December 2026 the game had more animals: a rabbit, a penguin, a cat, a duck and her ducklings, a goose, a gorilla, a giraffe and an elephant. A player level or draft made before then still loads, with one of the four in each one's place (`RETIRED_ANIMALS` in `src/shared/items.ts`).

Cargo that falls out is less lucky. Small boxes hop and tumble along the road, while fragile pieces smash. Every piece is made of something (cardboard, wood, metal, fabric, glass, ceramic, stone or ice) that sets how it grips, bounces and sounds. Soft pieces cushion falls, upright suitcases and bicycles roll on their wheels, wind on open trucks pushes whatever sticks up above the cab, and broken pieces scatter debris. The same load always gives the same ride, so Try again is a fair rematch. Each built-in delivery has two tries, and pressing Drive uses one: a chip on the truck says Try 1 of 2, then Last try, and on the last try Stop and repack goes. With both used the delivery opens on a card that says so, with its leaderboard and the next delivery. The delivery of the day has two tries of its own that day. Tries are kept in the browser (`shared/tries.ts`), and player levels and the tutorial have no limit. The sounds are synthesized with Web Audio, with no files to load (`src/client/truck/sound.ts`). A hit sounds like its force, its weight and what was hit: cardboard thuds, wood knocks, a barrel clangs and rings on, glass clinks, a statue clacks and a suitcase only whumps. A piece that breaks tinkles, cracks, crumples, clangs or rips by the same rule, and the bomb booms. Packing has a pop for a piece put in, a click for each notch it is turned, a tick for undo and two low notes when something can't be done. The drive opens with the starter and an engine that chugs at idle and smooths out with speed, and it has a whoop as cargo goes out the back, a brake squeal at the red light and the horn at the depot. The count plays a climbing note for each piece, each star rings a bell, and a new paint or outfit gets four more. Everything shares a short room echo and a soft ceiling, so a pile-up gets denser and never distorts. A tab in the background is silent. A hard landing or a blast jolts the picture for a moment, unless the player asked for reduced motion. Sound can be switched off in the header.

## Art

The truck, the cargo and the animals are drawn by the game's own code, as their shapes are the physics shapes. The world around them comes from six free background packs on OpenGameArt, all under CC0: Hills Scenery Background and Background Seaview Parallax by tigitalart, Seamless desert background in parts and Seamless HD landscape in parts by PWL, and the Fence and Free game backgrounds by bevouliin.com. Thank you to all three. No pack has a good town or good pyramids, so `tools/build-scenes.py` draws the far pictures of those two worlds itself, in the same manner: plain shapes one behind another, paler the further off they are.

Each delivery drives through one of seven worlds: green hills, town, seaside, pine hills at dusk, canyon, mountains and pyramids. A world has its own sky, far picture, roadside, road surface and field, and it changes nothing about the shape of the road or the load. A delivery can name its world, as `scene` on its `Job`. A player picks it for their level in the level editor, from seven picture cards, and the team picks it for a built-in level under Delivery settings. A delivery that names none gets its turn in a round where the green hills come up most often, and a hot day is always the pyramids. The names are in `src/shared/scenes.ts` and what each world is made of in `src/client/truck/scenes.ts`.

The far part of a world is its pack's own picture cut into bands, hills behind forest behind the roadside, each passing at its own speed as the truck drives (`backdrop.ts`). Everything near the road is drawn by the game in the pack's colours (`scenery.ts`, `scene-things.ts`), and a world has only what belongs in it: a barn, a windmill and a pasture fence in the green hills, a street of houses and shops in town, with lamps at even steps and a bus shelter or a bench between them, a cat on the sea wall and boats on the water, a wind pump and tumbleweed in the canyon, a caravan past the pyramids. Things stand on the ground, come in at an edge of the picture and pass with the road, and nothing stands behind the load while packing. The road is as wide as the truck needs, so the truck stands on it: asphalt with dashes in most worlds, kerb stones along it in town, and a sand track with ruts past the pyramids (`road` in `scenes.ts`). Its far edge follows the line the wheels run on.

Each world has one sheet, `src/client/truck/art/scenes/<world>.webp`, with the places of its pictures in `scene-frames.ts`, and a small picture for the level editor's list. `tools/build-scenes.py` writes all of them, with the home screen's clouds and fence, and its header lists each pack's page. `tools/build-home-art.mjs` draws the farm on the home screen with the game's own drawing code. The files they write are committed, so the scripts are only needed to change the pictures. Unpack each pack into a folder of the name the script gives it, all in one folder, and run it with Pillow and numpy installed.

```
python tools/build-scenes.py <folder with the unpacked packs>
node tools/build-home-art.mjs
```

The game doesn't wait for a sheet. Until it has loaded the world is drawn in its plain colours, and stays that way if the sheet never arrives. The sheets of the last two worlds played are kept, and older ones are let go.

The special pieces (the ice cube, the glass panel, the statue, the gravity orb, the bomb, the wedding cake, the aquarium, the oil bottle and the glue) are drawn in the manner of the traced animals: flat facets of a few colours inside one brown line (`cargo-art.ts`).

The four animals, the crocodile, sloth, sheep and tortoise, are traced from the team's own picture of them, `tools/art/animals-still.webp`. The picture has an elephant too, which the script still traces but the game no longer uses. `tools/trace-animals.py` turns the picture into flat shapes, cuts each animal into the parts that move (legs, an ear, a jaw, a head that hides), and fits a collision body to its outline. It writes all of that to `src/client/truck/art/animal-cutouts.ts`, which is committed, so the script is only needed when the picture or a rig in it changes. It needs Pillow, numpy and shapely.

```
python tools/trace-animals.py --debug <folder for check pictures>
```

Standing still, as in the cargo list, each of the four is the picture unchanged. `src/client/truck/animal-art.ts` moves the parts for everything they do: the sloth and the crocodile sleep on the bed, the crocodile with its jaws held open until something lands on its mouth, which it bites and holds down for the rest of the ride, the sheep's wool squashes and springs back, the tortoise pulls its head and feet into its shell. `node tools/check-cutout-art.mjs` draws them with the game's own code into `test-artifacts` for a look.

## Scores and leaderboards

Pieces have no health or condition: every piece that arrives scores its full points, which grow with its size, and a piece that broke or fell out scores nothing. At the end of the route the camera zooms onto the truck and counts the cargo: the small pieces tick past together in about a second, then each big one gets its own turn, the most valuable counted slowest. The result card shows the stars, the score and your place on the leaderboard, with everything else folded under More about this run. There it puts two photos side by side, taken from the game itself: the truck as it set off and the truck at the depot. Under them it lists what was lost on the way, "Two small cartons fell out." with each piece's picture, and each lost animal stands to the side under a little rain cloud, cross, with a Lost sticker and its name. After a delivery the passengers review the ride, and the closest call gets a mention ("Close call: Snap the crocodile held on 3 pixels from the edge.").

Each delivery has its own leaderboard. In the Reddit post it ranks Reddit usernames and keeps a recording of every best score, which others can watch from the leaderboard. Every finished run goes on the leaderboard by itself, and the board keeps each player's best. The result card shows your place among the drivers ("#12 of 180") in a sky-blue sticker beside the score, and under More about this run a headline such as "Top 7%" and a bell curve of the scores (the normal distribution with their average and spread) with your score as a red dot and what it beat shaded. On a delivery's own board the curve counts every attempt for good, a repeat of the same score included: "Top 7% of 412 runs", with this run as the dot, so the curve and the number of runs move after each one. A board from before runs were counted starts from its players' bests, one run each. On the delivery of the day the card shows the day's board, where the curve has one best per driver: "Top 7% of 180 drivers", with your best as the dot, so it changes as drivers join or beat their bests. Under it are a link to post your result as a comment (with one picture of the truck as it set off and as it reached the depot, made by `share-photo.ts`, uploaded with Devvit's media plugin and put in the comment as rich text; if the upload fails the comment goes out as text and the player is told), how often other drivers in the subreddit lost the same pieces, and how much the subreddit has delivered together. Its buttons are a red Leaderboard and a yellow Try again side by side, with Next delivery across the bottom; today's delivery is on the home screen. After a run that lost or broke something, Watch the crash plays the worst two seconds of it again in slow motion: the stretch in which the most points were lost, an animal counting double. On the delivery of the day the biggest such crash of the day is kept on the server with its ride: the Today board opens with "Crash of the day", who had it and what it cost, and its Watch button plays it for anyone (`GET /api/crash/:day`). A score that can't be sent, offline or when the server fails, waits in the browser and goes on the leaderboard by itself later. Each run carries an id, so sending it again, after a timeout or under a new name, never counts it twice in the curve or the totals.

The web version at https://pack-the-truck.vercel.app has a leaderboard of its own, separate from Reddit's. There, a new player's first score goes up under a made-up name such as Driver 4821, which they can change from the result card. Changing it moves their scores on every board, their streak and the player levels they built to the new name, and frees the old one. The browser keeps a secret key that stops anyone else saving under that name. Web names never get a u/ prefix. The game also keeps your best scores in the browser.

The web API limits each client address (hashed, never stored in plain form) to 30 score posts a minute and 5 new names an hour; saving again under a name you already own is free. Over a limit the API answers HTTP 429 with a `Retry-After` header. The counters are expiring rows in the same database (memory locally); limits are in `src/server/web/limit.ts`. To see it with `npm run preview` running, post an empty result 32 times: the first 30 are answered as usual (400, or 409 when the balance changed) and the last two get 429.

```
for i in $(seq 1 32); do curl -s -o /dev/null -w "%{http_code} " -X POST localhost:5199/api/score -d '{}'; done
```

Items and levels is the team tuning tool available during packing. It edits item physics and delivery cargo, tests drafts locally, and publishes shared defaults through GitLab. Custom test runs stay off the leaderboards. The Reddit post leaves the button out unless custom settings are already in use there, so players never see the GitLab token field; use the web build or the local preview to tune. See Shared team editor below for setup.

## Playing

Pick a piece, tap inside the truck to place it, and drag any loaded piece to move it. On a phone the view closes in on the truck while you pack and pulls back to the road when the drive starts. A selected piece has a ring around it: drag the ring to turn the piece to any angle. R turns the selected piece fifteen degrees to the right and Q to the left, with Shift for one degree, in any keyboard layout. A turned piece rises just clear of whatever it rests on and settles again, so a bench on the floor can be stood on its end. Right-click or Delete takes a piece back out. A piece that has settled stays put while you think. Auto-pack lays long pieces flat, keeps cargo off the animals and, where it can, off fragile pieces, and of the layouts that fit it keeps the one with the least stacked high by the open back.

A new player is shown round their first delivery by Sam, the driver: one tip at a time, next to what it is about, starting with a dotted "Tap here" outline in the truck. Each tip moves on when the player does what it says, keyboard players get the keys instead of taps, and Skip turns the tips off. The first finished delivery ends them with confetti. They show once per browser, only for players with no finished delivery, and `?tips` in the address (for example http://localhost:5199/game.html?tips) shows them again.

The game also works from the keyboard alone. Focus the truck, press Enter to place a piece, move it with the arrow keys (Shift for small steps), and press Enter again to drop it. Escape cancels, and [ and ] select pieces already loaded. On the road, hold D for Faster and A for Slower; the pedals show the keys on their buttons.

## Developing

You need Node 24 or newer.

| Command | What it does |
| --- | --- |
| `npm run login` | Log the Devvit CLI into your Reddit account (once) |
| `npm run dev` | Playtest live on a test subreddit (`devvit playtest`) |
| `npm run preview` | Build, then play locally without Reddit at http://localhost:5199/, with a leaderboard that forgets everything when the server stops |
| `npm test` | Unit tests for levels, scoring, result validation and names |
| `npm run type-check` | TypeScript check for client, server and shared code |
| `npm run lint` | ESLint |
| `npm run build:vercel` | Build the web version in Vercel's output format |
| `npm run deploy` | Type-check, lint, test and upload a new app version |
| `npm run launch` | Deploy and submit the app for review |

The client is Phaser 4 with its built-in Matter.js physics, bundled by Vite. The server is a small Hono app, and leaderboards are Redis sorted sets: Devvit's Redis in the Reddit post, and on Vercel the same commands on a Turso (SQLite) database, or on Upstash if the project has that instead. Both run the same routes from `src/server/core/game-api.ts`. Vercel deploys every push to `main` once type-check, lint and tests pass, and gives other branches a preview link. The web leaderboard and published player levels need that database connected to the Vercel project (`TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`, or `KV_REST_API_URL` and `KV_REST_API_TOKEN`); without one the server says it isn't set up, and the game plays on. Only production has it, so a preview link has no leaderboard. The Turso plan and its monthly limits belong to the whole Vercel team, so the game shares them with the team's other Turso databases.

Leaderboard and personal-best keys carry a version (`board:v7`). Change it whenever routes or scoring change, so old scores don't mix with new ones.

```
DESIGN.md              the visual system and the home screen's commitments
src/shared/            levels, the delivery of the day, materials, scoring rules, names and API types, used by both sides
src/client/
  splash.*             the home screen: the post's feed view and the web version's front page
  game.*               the full-screen game page and Phaser setup
  truck/
    TruckScene.ts      fixed 60 Hz physics step, pointer and keyboard input
    delivery.ts        one delivery: phases, the drive, breaking, scoring
    fixtures.ts        the truck bed and its interior features
    road.ts            each delivery's road and the truck's pose on it
    route-preview.ts   the route map shown before packing
    special-cargo.ts   ice, glass, statues and gravity orbs
    packer.ts          Auto-pack
    editor.ts          placing pieces by pointer or keyboard
    item-settings.ts   the Item settings dialog
    shapes.ts          cargo collision shapes, drawing and inventory icons
    animals.ts         animal behaviour and animation
    painter.ts         canvas-style drawing on Phaser Graphics, and pictures from a world's sheet
    scenes.ts          the seven worlds a delivery can drive through, and what each is made of
    backdrop.ts        a world's far picture: its sky, its bands of hills or sea, the life in its air
    scenery.ts         the ground behind the road, what stands on it, and the field with its small things
    scene-things.ts    the buildings, trees and small things themselves
    world-art.ts       the truck, the road and the depot
    art/               each world's sheet, where its pictures are in it, and the traced animals
    sound.ts           sound effects and the sound switch
    hud.ts             status, inventory, controls and the result card
    coach.ts           Sam's tips for a new player's first delivery
    leaderboard.ts     the leaderboard dialog
    api.ts             server calls with timeouts and offline handling
    storage.ts         personal bests, the streak kept in the browser, and the web player's name
src/server/
  core/                leaderboards (all time and by day), streaks, stats and the shared API routes, on a swappable store
  routes/              Devvit routes: the API, post menu, install trigger
  web/                 the web version's API: names, Turso, Upstash, memory store, Vercel entry
tools/                 local preview server, web API bundle, Vercel output, the builders of the worlds' sheets and the home screen's farm, the animal tracer
```

The game began as a single-file prototype written with HTML and matter-js. Its physics, levels and tuning carry over unchanged.

## Shared team editor

During packing, open **Items and levels**. The piece picker includes every item, glue, **Delivery settings**, and **GitLab publishing**. Item settings apply across deliveries; delivery settings change the selected truck and that delivery's cargo quantities and sizes. Zero removes ordinary cargo. Mission cargo must retain at least one piece. Apply settings starts the selected delivery with the draft. Draft runs do not submit scores.

To publish from the web game or local preview:

1. Open **GitLab publishing**. Enter your own GitLab personal access token with the **api** scope and a branch you can write to (normally **main**). Connect once per tab. Being signed into gitlab.com does not give another website access to your account.
2. Adjust the draft and press **Commit to GitLab**. This updates only **src/shared/team-balance.json**. On main, the existing Vercel build publishes it after checks pass. Reload the game after that build to receive the team's new defaults. Other branches get their normal preview deployments.
3. Each teammate uses their own account and existing repository permissions. Protected branch rules still apply. No shared credential is bundled or stored in browser storage. Tokens are held in tab memory and sent directly to the fixed GitLab API endpoint, never to the game's leaderboard server. Disconnect or close the tab to forget them.

The publisher checks the balance file revision before saving and supplies GitLab's last_commit_id for the write, so a concurrent edit is rejected rather than overwritten. An older game build cannot connect over a newer branch balance. Export draft gives a JSON backup without credentials; import draft restores it for testing. GitLab publishing requires network access and a browser that permits the GitLab request, so use the web version if Reddit blocks it. Offline testing and draft export still work.

Committed balance data is shared by the client and server. The boards are frozen for judging: leaderboards, stats, replays and personal bests stay in one namespace, `BOARD_SEASON` in `src/shared/team-balance.ts`, whatever the balance. Change it on purpose to start every board afresh. A game built for older tuning still has to reload before it can save a score, and queued offline results stay with their original balance. The original level and physics fixtures stay available to regression tests, while result-validation tests also check the currently configured rules.

## Global physics tuning

In the game menu, open **Items, physics and levels**, then select **Physics settings**.
Apply settings restarts the selected delivery; values persist in that browser.
Reset selected values restores the committed physics. Cancel discards unapplied changes.
The existing draft export, import and GitLab publishing controls include physics.
Custom physics runs use separate local bests and stay off the public leaderboard.

The default ride uses 1.55 times the lateral road response and 2.2 times the vertical
response, 0.78 times contact friction, 0.7 times air damping and 0.08 extra bounce on
visible impacts. Glue and ice retain their special contact rules. Packing uses its
existing physics so editing a ride does not disturb placement.

Pieces have no health. Only a piece that can break, one tagged Fragile or ice,
breaks, and it breaks on its first hard hit. A hit is hard when its closing speed
along a contact normal, rotating corners included, gets past the piece's break
speed (Breaks at hit speed in Item settings, shown for fragile pieces and ice)
plus the extra safe impact speed, then eases in over the next two speed units
scaled by the hard hit multiplier. Cushions and mass response still apply.
Animals, untagged cargo and anything invulnerable never break, and the bomb's
blast only pushes. Leaderboards started afresh with this rule (`BOARD_SEASON`).

Edge forgiveness is a developer setting, with no gameplay indicator. Within 55
bed units of the open back it smoothly reduces extra road response and gently
damps outward drift and spin (strength 0.18). It fades as the piece loses support,
never adds inward velocity, and does not change gravity or recover lost cargo.
Set forgiveness to zero to disable it.

Implementation: `src/shared/physics.ts`, `src/client/truck/physics-settings.ts`,
and the contact and road-force rules in `delivery.ts`. Check with the normal
type, lint, test and build commands. The dynamic-physics CI browser job also
tests the settings at phone and desktop sizes and saves screenshots and drive metrics.
