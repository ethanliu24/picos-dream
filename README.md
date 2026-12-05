# Pico's Dream

A frog wizard hates Mondays so much he swallows the Moon. Now the whole calendar is falling apart, and someone is on a mission to save the world.

In this single player 3D browser adventure, Pico the Ghost sets out from a cottage above the clouds. Explore across 7 worlds, help the odd creatures you meet, and find out what a pot of soup has to do with saving the week.

Play 👉 [picos-dream.onrender.com](picos-dream.onrender.com)

![Pico's Home](./plan/screenshots/home.png)

![Water World](./plan/screenshots/water-world.png)

![Void World](./plan/screenshots/void-world.png)

> [!NOTE]
> Play on a computer with a keyboard and mouse. Headphones are recommended. The game uses original field recordings for some of its sound effects and ambience.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| `Mouse` or `arrow keys` | Look around |
| `Space` | Jump |
| `E` | Interact |
| `E`, `Enter`, or `Space` | Continue dialogue |
| `F` or left-click | Attack when available |
| `L` | Skip a stage when the skip button is enabled |
| `Esc` | Release the mouse cursor |

Click the game to capture the mouse again.

## Local development

The game uses JavaScript, Three.js, and Vite. You'll need Node.js 20.19+ in the 20.x line or Node.js 22.12+, npm, and a browser with WebGL 2 support.

```sh
git clone https://github.com/ethanliu24/picos-dream.git
cd picos-dream
npm ci
npm run dev
```

Open the local URL Vite prints in the terminal. To build and preview the production version locally, run:

```sh
npm run build
npm run preview
```

The production build goes into `dist/`. Vite uses relative asset paths so the build can be hosted under a GitHub Pages project path.
