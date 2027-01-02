# Credits: realistic cast (Web/people/real)

All 37 models (26 people, Seiko and his 11 outfits) are built from the **Microsoft Rocketbox Avatar Library**,
https://github.com/microsoft/Microsoft-Rocketbox, released under the **MIT License** (full text in LICENSE-Rocketbox.md), which allows
use, modification and distribution in a commercial game provided the copyright notice and licence text ship with it.

Copyright (c) 2020 Microsoft.

Modifications (Salary Man): head grafts and skin-tone matching (Game/tools/build-people.py), texture resizing, and added roughness,
ambient-occlusion and skin-mask maps derived from the original specular and normal maps (Tools/characters/build_real_people.py).

The way people walk, run, stand, talk and sit (motion.bin, motion.json) is the motion capture of the same library (Assets/Animations, MIT),
trimmed, resampled and packed by Tools/characters/build_motion.cjs.
