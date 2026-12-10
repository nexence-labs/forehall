# @forehall/space

The Forehall canvas for React Three Fiber apps. `Space` is the one place an
app mounts its 3D scene: it reads the device, picks a quality tier, renders
with WebGL2, steps down a tier when frames run slow, and shows your HTML
poster whenever 3D shouldn't or can't run.

**Status:** beta, starting with `0.1.0-beta.1`. The API will change before
1.0.

```bash
npm install @forehall/space@beta
```

## Usage

```tsx
import { Selectable, Space } from '@forehall/space';

export function Showroom() {
    return (
        <Space
            label="Product showroom"
            poster={<img src="/showroom.jpg" alt="The showroom" />}
        >
            <ambientLight />
            <Selectable id="chair">
                <mesh>
                    <boxGeometry />
                    <meshStandardMaterial />
                </mesh>
            </Selectable>
        </Space>
    );
}
```

App code never imports R3F's `Canvas`. Your scene's children are ordinary R3F
elements and hooks (`useFrame`, `useThree`).

## What it decides for you

- **Poster or canvas.** The poster shows on the server, without WebGL2, with
  software graphics, with reduced motion or data saver on, on a 2G or 3G
  connection, when `motion="off"`, and if the canvas fails to start.
  Turning reduced motion on mid-visit switches to the poster at once.
- **Poster as loading shell.** When the canvas runs, the poster stays over it
  until the first frame is drawn, so the page never shows an empty box while
  WebGL starts. `onReady` fires at that point. To keep three.js out of a
  page's first load, import the component that renders `Space` with
  `import()` and show the same poster while it loads.
- **Tier.** `high`, `standard` or `lite` from the device's GPU, cores, memory
  and screen. Each tier caps the pixel ratio and frame rate
  (`DEFAULT_TIER_SETTINGS`, or pass `tierSettings`). `motion="lite"` caps at
  the lite tier.
- **Slow frames.** When the 75th-percentile frame time runs 35% over budget
  for about three seconds, it drops a tier, and after the last tier, shows the
  poster.
- **Renderer.** WebGL2 through the default `defaultRendererPolicy`. Pass
  `policy` to decide differently. The decision's `backend` field is where
  WebGPU will plug in.

## Props

| Prop              | Default        | What it does                                                |
| ----------------- | -------------- | ----------------------------------------------------------- |
| `poster`          | (required)     | HTML shown whenever the canvas isn't, and while it starts   |
| `motion`          | `'full'`       | The visitor's choice: `full`, `lite` or `off`               |
| `controls`        | `'orbit'`      | Orbit-and-click (drag to orbit, click to select), or `none` |
| `camera`          | `[3,2,4]`, 50° | Starting position and field of view                         |
| `devOverlay`      | `false`        | Shows tier, reason, renderer counts and frame time (p75)    |
| `onDecision`      |                | Called with each canvas-or-poster decision                  |
| `onReady`         |                | Called once the canvas has drawn its first frame            |
| `policy`          |                | Replaces the renderer policy                                |
| `tierSettings`    |                | Per-tier pixel ratio and frame rate caps                    |
| `facts`           |                | Device facts to use instead of reading the browser          |
| `label`           |                | Accessible name for the scene                               |
| `roleDescription` | `3D room`      | What screen readers call the focusable scene                |

`Selectable` makes its children selectable by click; `useSelection()` reads
and sets the selection. Clicking empty space or pressing Escape clears it.

While the canvas shows, the Space is one tab stop (Tab moves on out of it,
never trapped). With it focused, Enter or Space selects the selected object,
or else the first `Selectable`, as a click would. Escape clears the selection,
or moves focus out of the Space when nothing is selected. `+` or `=` and `-`
zoom by `ZOOM_STEP` (0.4 m), within the default controls' `minDistance` and
`maxDistance`: the `orbit` preset, or your own controls with `makeDefault`.
Keys typed into inputs, textareas, selects or contenteditable elements, and
key presses with Ctrl, Cmd or Alt held, are left alone. The orbit and
select-next keys in `KEYBOARD_MAP` are named but not wired up yet. Style the
focus ring through `className` (it goes on the focusable element).

The dev overlay flags frames over the v0.1 budget: 40 draw calls and 100k
triangles (`FRAME_BUDGET`). It also shows the 75th-percentile time between
drawn frames over the last 120 frames, next to the tier's frame budget, so a
frame-time check (with CPU throttling in DevTools, say) can be read straight
from the page. Pauses longer than 250 ms, such as a hidden tab, aren't
counted, and neither are the first two seconds of drawing (`WARMUP_MS`:
shader compiles and first uploads), so the p75 is steady state only. Next to
the texture count it shows the textures' estimated GPU memory, for the 32 MB
texture budget: CI's size check sees texture files only, not textures made at
runtime. While an object is selected, the overlay shows the idle numbers and
the selected ones as two rows, so both can be recorded.

## Example

```bash
pnpm --filter @forehall/space example
```

It opens a spinning cube. Add `?webgl=off` to see the poster, or `?motion=lite`
or `?motion=off` to try the Motion choices.

## Peer dependencies

| Package              | Range              |
| -------------------- | ------------------ |
| `@react-three/fiber` | `^9.8.0`           |
| `@react-three/drei`  | `^10.7.0`          |
| `three`              | `~0.187.0`         |
| `react`, `react-dom` | `>=19.0.0 <19.4.0` |

## Licence

MIT. See [LICENSE](./LICENSE). The software is provided "as is", without
warranty of any kind.
