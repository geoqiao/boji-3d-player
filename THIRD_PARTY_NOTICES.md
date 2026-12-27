# Third-party notices

The license in the repository root covers Boji’s original contributions. This file preserves the third-party licenses for the player, the example data, and the bundled renderer. Redistribution of the application must include the notices applicable to the copy.

- TalktoFit supplies the player foundation, shared body rig, skin, bench-press clip, and distribution-format equipment. The CPU skinning, muscle tinting, and smoothed form transitions build on that player. [TalktoFit pinned source and MIT license](https://github.com/cihataykas/talktofit-3d-exercises/tree/f28f0b3bc43bdb826dd366a48aceba1b00261d20) · [Asset provenance](https://github.com/cihataykas/talktofit-3d-exercises/blob/f28f0b3bc43bdb826dd366a48aceba1b00261d20/PROVENANCE.md).
- Gym3D supplies source equipment geometry used by TalktoFit. The bar and bench files in this repository match the converted distribution files from TalktoFit. [Gym3D pinned source and MIT license](https://github.com/devteamdrew/gym3d/tree/6d4d3183bb5e8739a1fef5063fe048bd7049dfdf).
- Three.js r188 provides WebGL rendering and OrbitControls. [Three.js r188 MIT license](https://github.com/mrdoob/three.js/blob/r188/LICENSE).

## Example file verification

Paths are relative to [public/media/talktofit](public/media/talktofit). All ten files were compared byte for byte with the pinned TalktoFit distribution. The Gym3D notice also matches the pinned Gym3D license directly.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| LICENSE.txt | 1,077 | 7e6bfd79d84a38822a178600383599a302d0ad5b84738d9fd6024630c1241a90 |
| clips/barbell-bench-press-male.bin | 153,968 | 71918f5f40df95f52213b95d4414570338abc1ae616984f4dca64a1b5dc1a9d8 |
| equipment/bar-heavy.bin | 454,676 | 79929aa6d3540de7351da171f4cdc22b5a1dd2fa0b6e027a640dbbd1f110f2ef |
| equipment/bar-heavy.json | 151 | efdebbddaf5bd76e2b6c7ad1a615c0ec9479ebb7eb41204d8259fc3a6ad496ea |
| equipment/gym-olympic-flat-bench.bin | 348,212 | fdcb6160b07f0edf622c9499ab77b30ecd0136d0791ec0fee9c6aa21060706ea |
| equipment/gym-olympic-flat-bench.json | 163 | d96ce06889ecc420e49239f771a095142ca85c43a70faa37b9dec89a63f17c03 |
| equipment/gym3d-LICENSE.txt | 1,068 | 4ecfd208cb0529e99a8865a7977683647a2d0e10dff4783449c07513e1c34cd5 |
| rigs/body-grip-male.bin | 1,230,912 | 74dbf25e5123e25fbd6178ea344805875edd8fe1729af413f0da38d81c71ab24 |
| rigs/body-grip-male.json | 355 | 1362de709f17f1cbe4adf7c3f5b656d5b4e6c8eb760c13bcaa530e547248e9f5 |
| skins/male.jpg | 752,393 | 69a9465992434333a81b7bb52f1b449f0ac1d00bdc8b016fdad604293d936af3 |

## TalktoFit

~~~text
MIT License

Copyright (c) 2026 Mustafa Cihat Aykaş

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
~~~

## Gym3D

~~~text
MIT License

Copyright (c) 2026 devteamdrew

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
~~~

## Three.js

~~~text
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
~~~
