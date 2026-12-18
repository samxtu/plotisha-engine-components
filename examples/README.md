# Examples

Five small apps show the same page in each framework: a plot map with a legend, the details panel, three CTAs (two built-in inquiry forms and one handled by the page), event handling and a custom theme. CI builds each app from the packed packages and runs the same browser test on all five.

| | Run it |
|---|---|
| [vanilla](vanilla) | `npm install && npm run dev` |
| [react](react) | `npm install && npm run dev` |
| [vue](vue) | `npm install && npm run dev` |
| [svelte](svelte) | `npm install && npm run dev` |
| [angular](angular) | `npm install && npm start` (Node 22.22+ or 24) |

## Your key and project

The Vite apps read these environment variables (create `.env.local`):

```bash
VITE_PLOTISHA_KEY=pk_test_YOUR_PUBLISHABLE_KEY
VITE_PLOTISHA_PROJECT=kibaoni-chunya-mjini-chokaa-chunya-plots
```

The Angular app sets `PLOTISHA_KEY` and `PLOTISHA_PROJECT` under `define` in `angular.json`, or on the command line:

```bash
ng build --define PLOTISHA_KEY='"pk_live_…"'
```

Use a **publishable** key (`pk_`). A `pk_live_` key also needs your site's origin in the [plotisha.tech console](https://plotisha.tech/console). Development keys (`pk_test_`) can read Plotisha's shared demo project.

## Testing against your local build

From the repository root:

```bash
npm run build && npm run pack:all
npm run examples:install   # installs each example from .tarballs/ and builds it
npx playwright test
```
