# Concert audience

The nine outfits, native listening and waving clips come from Quaternius’ [Ultimate Modular Men](https://quaternius.com/packs/ultimatemodularcharacters.html) and [Ultimate Modular Women](https://quaternius.com/packs/ultimatemodularwomen.html). Source GLBs were converted by [Luan Michel Ducate](https://github.com/LuanDucate/Ducz.CharacterCreator/tree/fcd215b58eec5c9ed97d0ba5f696d0e7dc085e08/public/models).

Dance comes from Quaternius’ [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html), Standard, in-place Dance_Loop. The applause uses Man_Clapping from Quaternius’ [Animated Men](https://quaternius.com/packs/animatedmen.html). The two-hand cheer comes from [KayKit Character Animations](https://kaylousberg.itch.io/kaykit-character-animations) by Kay Lousberg. All source models and clips use [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

Each game GLB retains an editable skeleton and five audience clips. The hoodie also retains the original walking clip for the younger performer. The in-game crowd shares sampled joint transforms and a lower-detail mesh for distant spectators. To regenerate, run `scripts/art/build-audience.py` with the four source paths described in its header, then `node scripts/art/crowd-lod.mjs`.
