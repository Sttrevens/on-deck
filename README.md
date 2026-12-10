# On Deck

A two-handed 3D rhythm narrative game and 3D-printed mechanical DJ controller prototype. The right hand holds the stage performance on a platter while the left hand plays through memories on nine pads, built around a 6:40 DJ set mixed by Zimo.

![On Deck](video/preview.jpg)

## Video

- 90-second documentation video: [`video/On_Deck_90s.mp4`](video/On_Deck_90s.mp4) (1920x1080, 30 fps, stereo)
- Full-bitrate master: [Releases `v1.0`](https://github.com/Sttrevens/on-deck/releases/tag/v1.0)

## Play

Open `On_Deck.html` in a browser, or run locally:

```bash
npm install
npm run dev
```

Rebuild the standalone HTML or run tests:

```bash
npm run build:standalone
npm test
```

## Controls

- `E` / `W A S D`: stand up and walk to the booth
- `Q W E` / `A S D` / `Z X C` (or `1`–`9` in USB controller mode): left-hand nine pads
- `←` `→` (or horizontal mouse movement in USB controller mode): right-hand platter

## Files

- `On_Deck.html`: standalone playable build
- `video/`: final 90-second video and preview frame
- `src/`: Three.js source, Web Audio driver, 3D characters, audience, and classroom art
- `public/`: 6:40 DJ mix (`zimo-set.mp3`) and beatmap/section JSON
- `hardware/cad/`: parametric Blender model (`build.py`, `controller_v4_2.blend`) and 3D-printable STLs for the 482 x 272.8 mm mechanical controller
- `hardware/firmware/`: RP2040 CircuitPython USB HID reference firmware (9-key + AS5600 magnetic encoder)
- `test/`: 78 automated tests

## Credits

- Base character meshes: [MakeHuman](https://static.makehumancommunity.org/assets/assetpacks.html) (CC0 1.0), see `src/assets/actors/CREDITS.md`
- Concert audience models and animations: Quaternius and Kay Lousberg (CC0 1.0), see `src/assets/audience/CREDITS.md`
