# FutureSkill Lab website

A fast, static website for FutureSkill Lab Ltd. with no build step, no framework and no server. It is hosted free on GitHub Pages, on your own domain:

**https://www.futureskilllab.ca/**

The domain is registered at Namecheap, and its DNS (Namecheap BasicDNS) sends visitors to GitHub. No Wix site or hosting plan is needed.

```
website/
├── index.html              the home page
├── projects/<slug>/        one page per project (built by tools/build_pages.py)
├── 404.html                friendly "page not found" page (built by tools/build_pages.py)
├── data/                   open data catalogue page (built by tools/build_pages.py from tools/open_data.py)
├── CNAME                   tells GitHub Pages the site's domain (www.futureskilllab.ca)
├── robots.txt, sitemap.xml help search engines find the site (sitemap built by tools/build_pages.py)
├── tools/build_pages.py    rebuilds the project pages, data catalogue, sitemap and 404 page
├── tools/open_data.py      the open data catalogue: dataset list and page parts
├── tools/sentinel_hero.py  rebuilds the satellite hero images from Sentinel-2 (needs GDAL)
├── tools/sector_cards.py   rebuilds the three sector-card images from Sentinel-2 (needs GDAL)
├── .nojekyll               tells GitHub Pages to serve files as they are
├── assets/
│   ├── css/style.css       all styling
│   ├── js/data.js          ALL CONTENT: projects, publications, grants, timeline, contact email
│   ├── js/main.js          home page interactions (menu, climate model, filters, funding chart, publications)
│   ├── js/atlas.js         satellite hero: true colour / NDVI swipe, scale bar, NDVI readout
│   ├── js/covers.js        project cover illustrations (home page and project pages)
│   ├── js/project.js       project pages: menu, "on this page" highlight, share and copy-citation buttons
│   ├── js/agri.js          farm tools: spray calculator, field-report hex map, degree-day forecast
│   ├── js/tools.js         sector tabs, forest disturbance classifier, watershed canopy explorer
│   ├── img/                logo.svg, favicon.svg, logo-mark.png (square), og-image.png (link preview), vivek.jpg (About photo)
│   └── media/              satellite hero layers (fraser-*), sector-card scenes (sector-*), the remote sensing tile (method-remote-sensing.jpg), watershed drone video, banner
│                           photos, figs/ (published CC BY figures and work-in-progress figures); credits in the footer and captions
└── README.md
```

## Preview on your computer

Double-click `index.html`. Everything works offline, except the web fonts, which fall back to system fonts. For the project pages and the 404 page, run a small local server instead: open a terminal in this folder, run `python -m http.server 8000`, and visit http://localhost:8000/.

## Step 1. Put the site on GitHub (GitHub Desktop, about 5 minutes)

This folder is already a Git repository with everything committed, so there is nothing to copy.

1. Open **GitHub Desktop** and sign in as **viveksrivastava09** if you aren't already.
2. **File > Add local repository...**, choose this `website` folder, then **Add repository**.
3. Click **Publish repository** (top bar). Name it **futureskill-lab**, **untick "Keep this code private"** (free Pages needs a public repository), then click **Publish repository**.
4. On github.com, open the repository: **Settings > Pages**. Under *Build and deployment* choose **Source: Deploy from a branch**, **Branch: main**, folder **/ (root)**, then **Save**.
5. On the same page, **Custom domain** should already show `www.futureskilllab.ca` (read from the `CNAME` file). If it is empty, type it and click **Save**. A DNS warning is normal until step 2 is done.

## Step 2. Point futureskilllab.ca at GitHub (Namecheap, about 10 minutes)

In Namecheap: **Domain List > Manage** (next to futureskilllab.ca) **> Advanced DNS**. Under **Host Records** you need exactly these five records, and nothing else for `@` or `www`:

| Type | Host | Value |
|---|---|---|
| A Record | `@` | `185.199.108.153` |
| A Record | `@` | `185.199.109.153` |
| A Record | `@` | `185.199.110.153` |
| A Record | `@` | `185.199.111.153` |
| CNAME Record | `www` | `viveksrivastava09.github.io.` |

1. Delete Namecheap's parking records (an A record to `192.64.119.137` and a URL Redirect for `@`) if they are still there.
2. The CNAME **Host must be `www`**, not `@`. A CNAME on `@` breaks the domain check.
3. Save each record with the green tick.
4. **Leave the Mail Settings section alone** (Email Forwarding), so email on the domain keeps working.

## Step 3. Turn on HTTPS

DNS changes usually show up within 30 minutes, though Namecheap says to allow up to 48 hours. Then go back to **Settings > Pages** on GitHub. When the domain check is green, tick **Enforce HTTPS** (the certificate can take up to an hour to issue). `futureskilllab.ca` without www redirects to `www.futureskilllab.ca` automatically.

**Recommended:** verify the domain on GitHub so no one else can ever attach it to their site. Click your profile picture > **Settings > Pages > Add a domain**, enter `futureskilllab.ca`, and add the TXT record it shows in Namecheap (**Advanced DNS > Add New Record > TXT Record**; for Host, enter only the part before `.futureskilllab.ca`), then click **Verify**.

**Updating the site later:** edit the files, then in GitHub Desktop write a short summary, click **Commit to main**, then **Push origin**. The site updates in a minute or two. If you changed a `.css` or `.js` file, also raise the number after `?v=` on its link in `index.html` (for example `?v=2` to `?v=3`), so browsers don't mix a new page with an old cached file.

**If the address ever changes**, update it in `CNAME`, `index.html` (four places), `robots.txt` and `sitemap.xml`.

## After it's live

1. **Check the link preview:** paste the site address into LinkedIn's Post Inspector (linkedin.com/post-inspector). It should show the light "Spatial intelligence for forests, watersheds and agriculture" image.
2. **LinkedIn:** add the address to your profile (Contact info, Featured) and the Company Page.
3. **Contact email** (`assets/js/data.js`, top) is vivek@futureskilllab.ca (Namecheap email forwarding to Gmail; replies go out through Gmail's "Send mail as"). To change it, edit `emailUser` and `emailDomain`. It is split in two to slow down spam harvesters.
4. **Booking link (optional):** paste a booking page address (for example a Google Calendar appointment schedule) into `bookingUrl` in `assets/js/data.js`. Every "Book a free call" button then opens it.

## Editing content

Everything you'd want to change is in **`assets/js/data.js`**, written as plain lists:
- **Add a project:** copy an existing `{ ... }` block in `projects`, change the text, give it its own `id` and `slug` (the page address, lowercase words joined by hyphens), and set `status` to `"current"` or `"completed"`. `sectors` controls which filter buttons show it. Optional field: `image` (a crop of a real study figure used as the cover instead of the illustration, labelled "Study figure"). The six cards shown before "Show all" are set by `PROJECT_FIRST` in `assets/js/main.js` and `ORDER_FIRST` in `tools/build_pages.py`; keep the two lists the same.
- **After any project change, rebuild the pages:** open a terminal in this folder and run `python tools/build_pages.py`. It rewrites `projects/`, `data/`, `sitemap.xml`, `404.html` and the project links in the footer of `index.html`. It first checks that every data catalogue link still answers; if one fails it stops and names it (fix the link in `tools/open_data.py`, or run with `--no-link-check`). Papers, grants and demo links shown on a project page are paired in the lists at the top of that script.
- **Add a paper:** add a line to `publications`. Wrap species names in underscores to italicise them: `_Pinus contorta_`.
- **Grants and timeline:** the same pattern.

Keep the commas between blocks. If the page goes blank after an edit, a comma or quote is usually missing: undo the last change.

## What's on the site

- A satellite hero: a real Sentinel-2 scene of the Fraser Valley near Agassiz (19 July 2023), with forest, river and farmland in one frame. Drag (or use the arrow keys) to compare true colour with NDVI; on a computer, hovering shows the NDVI value under the pointer. Scale bar, north arrow, legend and the Copernicus credit sit on the image.
- Three sector cards, each led by a client question, with close-ups from the same scene.
- Impact numbers, six services as a plain list and a four-step way of working.
- **Try the tools**, one tab per sector, all on synthetic data:
  - Forests: a satellite time-series classifier (k-nearest neighbours with dynamic time warping) that tells bark beetle, wildfire and harvest apart. You can change k and the image quality and see the mistakes.
  - Watersheds: canopy change since 1986 with a year slider, play button, sub-basin bars and a ranked field watch list.
  - Agriculture: a spray-decision calculator (economic injury level), a field-report app feeding a hexagon risk map, and a degree-day pest timing forecast.
- 12 projects (5 current, 7 completed) with filters. Each has its own page: the challenge, the work as numbered steps, outcomes, tools, key facts, research funding, published papers with DOI links and copy-citation buttons, a link to the matching demo, related projects and next/previous links. Each page has its own title, description, canonical address and structured data for search engines.
- An interactive species distribution model, all 22 publications (searchable), a funding chart with a table view, and four figures from published open-access papers with plain-language captions.
- Funders, partners and employers named with one line each on the work, without logos.
- About, career timeline, ways to work together, a free-call strip and a contact form that opens a pre-filled email, with copy buttons for visitors who have no email app. No data is stored.
- Accessibility: keyboard navigation (including the maps), screen-reader labels, reduced-motion support and a mobile layout. Tested in headless Edge at 1440 px and 390 px with no console errors.

The demos state that they are illustrations on synthetic data, not outputs of any funded project, and that funders are named for transparency only.

## Photos, video, satellite images and figures

- **Satellite images** are real Copernicus Sentinel-2 data. The hero is processed by `tools/sentinel_hero.py` and the sector cards by `tools/sector_cards.py` (Elephant Hill burn 2018 in shortwave infrared, Sooke Lake Reservoir 2024, Alberta canola 2024). Both scripts reproduce the files exactly. The Copernicus credits in the hero caption and the footer must stay on the page.
- **Open data catalogue** (`/data/`): 29 free public datasets for forests, watersheds, agriculture, climate and imagery. Titles, publishers and licences come from the Open Government Portal and BC Data Catalogue; every link goes to the official source and nothing is hosted here. To add one, copy an entry in `tools/open_data.py`, keep the official title and licence, and rebuild.
- **Project money:** consulting contract values are deliberately not shown. Competitive research grants are shown (they are public).
- **Figures from published studies** (`assets/media/figs/`) come only from papers published under CC BY 4.0, each credited in its caption with the DOI and licence. Papers under NC or ND licences, or behind a paywall, cannot be used on a business site. Do not add government logos (the Government of Canada signature cannot be used to suggest endorsement), and name individual collaborators only with their permission (Tyler Wist, Allan Carroll and Debra Wertman are approved).
- **Figures from current projects** (also in `assets/media/figs/`) are Vivek's own unpublished figures, used with his approval. Each is labelled work in progress or preliminary, and IRIS figures carry the project's "not an official Government of Canada product" line. Do not use AI-generated images from the project folders. The watershed figure was redrawn from the stand's Landsat record and has a stacked version for phones (`-tall.jpg`). Project-page figures are listed in `FIGURES` in `tools/build_pages.py`.

- Every photo and video is either public domain or Creative Commons and is credited in the footer ("Image credits"). CC BY images also carry a credit in their caption.
- They are illustrative landscapes, not project photos. To use your own field photos, put them in `assets/media/` and swap the file names in `index.html`; then remove that image's line from the credits.
- Videos only play while on screen, stay paused for visitors who turn on reduced motion or data saving, and always have a pause button.
