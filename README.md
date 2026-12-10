# FutureSkill Lab website

A fast, static website for FutureSkill Lab Ltd. with no build step, no framework and no server. It is set up for free hosting on GitHub Pages at:

**https://viveksrivastava09.github.io/futureskill-lab/**

```
website/
├── index.html              the page
├── 404.html                friendly "page not found" page
├── robots.txt, sitemap.xml help search engines find the site
├── .nojekyll               tells GitHub Pages to serve files as they are
├── assets/
│   ├── css/style.css       all styling
│   ├── js/data.js          ALL CONTENT: projects, publications, grants, timeline, contact email
│   ├── js/main.js          site interactions (hero map, climate model, filters, pop-ups, funding chart)
│   ├── js/agri.js          farm tools: spray calculator, field-report hex map, degree-day forecast
│   ├── js/tools.js         sector tabs, forest disturbance classifier, watershed canopy explorer
│   └── img/                logo.svg, favicon.svg, logo-mark.png (square), og-image.png (link preview)
└── README.md
```

## Preview on your computer

Double-click `index.html`. Everything works offline, except the web fonts, which fall back to system fonts.

## Publish on GitHub Pages with GitHub Desktop (about 5 minutes)

This folder is already a Git repository with everything committed, so there is nothing to copy.

1. Open **GitHub Desktop** and sign in as **viveksrivastava09** if you aren't already.
2. **File → Add local repository…**, choose this `website` folder, then **Add repository**.
3. Click **Publish repository** (top bar).
   - Name: **futureskill-lab** (keep this name: the link-preview tags in `index.html` point to it).
   - **Untick "Keep this code private".** Pages on a free account needs a public repository.
   - Click **Publish repository**.
4. On github.com, open the repository: **Settings → Pages**. Under *Build and deployment* choose **Source: Deploy from a branch**, **Branch: main**, folder **/ (root)**, then **Save**.
5. Wait 1-2 minutes and refresh that page. It shows **"Your site is live at https://viveksrivastava09.github.io/futureskill-lab/"**.

**Updating later:** edit the files, then in GitHub Desktop write a short summary, click **Commit to main**, then **Push origin**. The site updates in a minute or two.

**If you choose a different repository name or a custom domain**, search the folder for `futureskill-lab` and update the addresses in `index.html` (four), `robots.txt`, `sitemap.xml` and `404.html` to match.

## A nicer address (optional)

- **Free:** create a free GitHub organization named, for example, `futureskill-lab`, and publish the repository there as `futureskill-lab.github.io`. The site is then at `https://futureskill-lab.github.io`.
- **Own domain (about $15-25 a year):** buy e.g. `futureskilllab.ca` (`.ca` needs a Canadian presence, which you have). In **Settings → Pages → Custom domain** enter it and save, add the DNS records GitHub lists at your registrar, and tick **Enforce HTTPS** once it is offered.
- Either way, update the four addresses in `index.html` (see above) so LinkedIn previews keep working.

## After it's live

1. **Check the link preview:** paste the site address into LinkedIn's Post Inspector (linkedin.com/post-inspector). It should show the dark "Spatial intelligence for forests, watersheds and agriculture" image.
2. **LinkedIn:** add the address to your profile (Contact info, Featured) and the Company Page.
3. **Contact email** (`assets/js/data.js`, top) is your Gmail. If you later get an address on your own domain, change `emailUser` and `emailDomain`. It is split in two to slow down spam harvesters.

## Editing content

Everything you'd want to change is in **`assets/js/data.js`**, written as plain lists:
- **Add a project:** copy an existing `{ ... }` block in `projects`, change the text, and set `status` to `"current"` or `"completed"`. `sectors` controls which filter buttons show it.
- **Add a paper:** add a line to `publications`. Wrap species names in underscores to italicise them: `_Pinus contorta_`.
- **Grants and timeline:** the same pattern.

Keep the commas between blocks. If the page goes blank after an edit, a comma or quote is usually missing: undo the last change.

## What's on the site

- An animated contour "risk surface" hero with three sector cards: Forests, Watersheds, Agriculture.
- Impact counters, six services and a four-step way of working.
- **Try the tools**, one tab per sector, all on synthetic data:
  - Forests: a satellite time-series classifier (k-nearest neighbours with dynamic time warping) that tells bark beetle, wildfire and harvest apart. You can change k and the image quality and see the mistakes.
  - Watersheds: canopy change since 1986 with a year slider, play button, sub-basin bars and a ranked field watch list.
  - Agriculture: a spray-decision calculator (economic injury level), a field-report app feeding a hexagon risk map, and a degree-day pest timing forecast.
- 11 projects (4 current, 7 completed), each with a filter and a detailed pop-up.
- An interactive species distribution model, all 22 publications (searchable) and a funding chart with a table view.
- About, career timeline, ways to work together and a contact form that opens a pre-filled email. No data is stored.
- Accessibility: keyboard navigation (including the maps), screen-reader labels, reduced-motion support and a mobile layout. Tested in headless Edge at 1440 px and 390 px with no console errors.

The demos state that they are illustrations on synthetic data, not outputs of any funded project, and that funders are named for transparency only.
