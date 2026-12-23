# LangCore standalone mascot adapter

The running adapter is the readable `../public/pio/langcore/player.mjs` and `frame.html`. The untouched Banana 0.18.0 core files are in `vendor/`; character assets are the original 47-part rig and PNGs in `model/`. See `source/README.txt`, `source/AGPL-3.0.txt` and `model/NOTICE.txt`.

The dependency lock in this directory records the exact npm release used. Running `pnpm install --frozen-lockfile --ignore-scripts` restores the original package for provenance/reproducibility. The blog consumes the independent static iframe, not this Node package. No camera, microphone or hosted Studio is required. See the upstream source archive in `../public/pio/langcore/source/` for the actual renderer and build scripts.
