# Ghat at dusk

One Three.js scene that builds up in 9 stages, from plain boxes to a cinematic night ghat. Each stage adds one keyword:

| Key | Stage | Where to look in `scene.js` |
|---|---|---|
| 0 | Plain boxes | `stage 0: plain boxes` |
| 1 | Procedural modeling | `loft`, `shikhara`, `arch`, `pillar`, `haveli` |
| 2 | PBR materials | `makeTex`, `TEX`, `mkMat` |
| 3 | Instancing | `stage 3: 200 people` |
| 4 | Shadow mapping | `sun`, `LOOK.dusk` |
| 5 | Water shader | `WATERFX`, `river` |
| 6 | Emissive lighting | `stage 6: things that glow`, `lampLights` |
| 7 | Particle systems | `stage 7: particles` |
| 8 | Bloom & color grading | `bloom`, `finQ` |

## Watch it live

Browsers block modules opened straight from disk, so serve the folder and open the address it prints:

    npx serve .

Keys: `0`-`8` jump to a stage, `Space` plays, `H` hides labels, `R` records and downloads the video.

## Render the video

`R` records in real time, so a slow laptop drops frames. This renders every frame exactly (1080x1920, 30 fps). It needs `ffmpeg`:

    npm i playwright three@0.180.0 @fontsource-variable/anek-latin
    npx playwright install chromium
    node render.mjs ghat.mp4
    node render.mjs shots 3 19 41     # or just some still frames, by second

## Soundtrack

`soundtrack.py` synthesises the music and sound effects from scratch and places them on the stage times. If you change the stage lengths in `scene.js`, change `T` here to match.

    pip install numpy scipy
    python3 soundtrack.py soundtrack.wav
    ffmpeg -i ghat.mp4 -i soundtrack.wav -c:v copy -c:a aac -b:a 384k -shortest ghat-with-sound.mp4

## Finished-scene film

`FILM` in `scene.js` lists five camera shots of the finished scene, with no stages or labels:

    FILM=1 node render.mjs film.mp4
    python3 film_soundtrack.py film.wav

## Easy things to change

- Stage names, captions and lengths: `STAGES` (seconds are the third value)
- Colours: `C`. Light and sky: `LOOK`. Camera move: the `camera.position.set` line in `frame()`
- Glow strength: `bloom.strength`. Smoke and petal amounts: the counts in the `pInst` calls
