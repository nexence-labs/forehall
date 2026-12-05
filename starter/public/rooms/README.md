# Room assets

Models, textures and images that rooms load go here. CI's size check
(`pnpm size`) counts this folder against the v0.1 budget: at most 1.5 MB of
assets and 32 MB of estimated texture memory, together with the Forehall
packages. The default room needs no assets: its studio is drawn in code.

`poster-light.svg` and `poster-dark.svg` are the room page's poster: what it
paints first while the 3D view loads, and all a device gets without WebGL2,
with data saver on, or when the 3D view isn't ready within 5 seconds. They
are files, not data URIs, so the browser caches them. `pnpm size:room` lists
their sizes.
