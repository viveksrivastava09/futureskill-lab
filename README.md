# FutureSkill Lab website

The website of FutureSkill Lab Ltd., live at **https://www.futureskilllab.ca/**

It is a static site: plain HTML, CSS and JavaScript with no framework and no server. GitHub Pages hosts it from the `main` branch of this repository, and every push goes live in a minute or two.

## Updating the site

1. Edit the files (most content is in `assets/js/data.js`, see [Editing content](#editing-content)).
2. If you changed a project or the data catalogue, rebuild the generated pages: open a terminal in this folder and run `python tools/build_pages.py`.
3. If you changed a `.css` or `.js` file, raise `ASSET_V` in `tools/build_pages.py` and the matching `?v=` number on every link in `index.html` (for example `?v=14` to `?v=15`), then rebuild. This stops browsers mixing a new page with an old cached file.
4. Preview it: run `python -m http.server 8000` in this folder and open http://localhost:8000/.
5. In GitHub Desktop, write a short summary, click **Commit to main**, then **Push origin**.

## What is in this folder

```
website/
├── index.html              the home page: six services, one live model, six featured projects
├── demos/                  the sector demos (built by tools/build_pages.py from tools/pages/demos.html)
├── research/               funding, publications, figures, career path and partners
│                           (built from tools/pages/research.html and tools/pages/career.html)
├── projects/               all projects (projects/index.html) and one page per project in projects/<slug>/
│                           (all built by tools/build_pages.py)
├── digital-forestry/       digital forest twin service page (built by tools/build_pages.py, text in digital_page())
├── data/                   open data catalogue page (built by tools/build_pages.py from tools/open_data.py)
├── 404.html                "page not found" page (built by tools/build_pages.py)
├── CNAME                   the site's domain for GitHub Pages (www.futureskilllab.ca)
├── robots.txt, sitemap.xml help search engines find the site (sitemap built by tools/build_pages.py)
├── .nojekyll               tells GitHub Pages to serve files as they are
├── tools/build_pages.py    rebuilds the project, tools, research and catalogue pages, sitemap, 404 page and footer project links
├── tools/pages/            page bodies for /demos/ and /research/ (edit here, then rebuild; paths are written for a page one folder down)
├── tools/open_data.py      the open data catalogue: dataset list and page parts
├── tools/sentinel_hero.py  rebuilds the satellite hero images from Sentinel-2 (needs GDAL)
├── tools/sector_cards.py   rebuilds the three sector-card images from Sentinel-2 (needs GDAL)
├── tools/twin_ref.py       reference copy of the forest twin model in Python (twin.js must give the same numbers)
├── assets/
│   ├── css/style.css       all styling
│   ├── js/data.js          ALL CONTENT: projects, publications, grants, timeline, contact details
│   ├── js/main.js          menu, reveal, videos and contact form on every main page; home projects and climate model;
│                           funding chart, publications and career path on the research page
│   ├── js/atlas.js         satellite hero: true colour / NDVI swipe, scale bar, NDVI readout
│   ├── js/covers.js        project covers: photo map with credits, then drawn illustrations (home and project pages)
│   ├── js/project.js       project pages: menu, "on this page" highlight, share and copy-citation buttons
│   ├── js/catalogue.js     open data catalogue: sector filters and search
│   ├── js/agri.js          tools page farm demos: spray calculator, field-report hex map, degree-day forecast
│   ├── js/tools.js         tools page: sector tabs, forest disturbance classifier, watershed canopy explorer
│   ├── js/twin.js          digital forest twin on the digital forestry page (model, 3D and map views, charts)
│   ├── img/                logo, favicon, og-image.png (link preview; when you replace it, raise the ?v= on the og:image tags so LinkedIn fetches the new one), vivek.jpg (About photo)
│   └── media/              satellite images, sector-card scenes, banner photos, watershed video,
│                           figs/ (published CC BY figures and work-in-progress figures),
│                           cine/ (opening film, three film bands, service photos, covers/ project photos)
└── README.md
```

## Editing content

Everything you would normally change is in **`assets/js/data.js`**, written as plain lists:

- **Add a project:** copy an existing `{ ... }` block in `projects`, change the text, give it its own `id` and `slug` (the page address, lowercase words joined by hyphens), and set `status` to `"current"` or `"completed"`. `sectors` sets the sector tags on its page and which related projects it lists. Every project needs a `takeaway`: one or two plain sentences with the result, shown first on its page in the "In short" box (the build stops if it is missing). Optional: `numbers`, up to three real key figures shown under the takeaway, and `image`, a crop of a real study figure used as the cover instead of the illustration. Then rebuild.
- **The line under the company name** ("Forest, watershed and farm analytics") is `BRAND_TAG` in `tools/build_pages.py` and appears twice in `index.html` (header and footer). Change all three together.
- **Service pages** (`/services/` and one page per service) come from the `SERVICES` list in `tools/build_pages.py`. Each page exists so a search for that service lands on a page about exactly that. Keep every offer true and already on the site, keep `desc` to 160 characters (the build stops if it is longer), and list the project ids that prove the service. If you add or rename a service, also update `hasOfferCatalog` in the JSON-LD at the top of `index.html` and the "More on..." links under the home page service cards.
- **Featured projects:** the six cards on the home page are set by `PROJECT_FIRST` in `assets/js/main.js`; `ORDER_FIRST` in `tools/build_pages.py` puts the same six first on the projects page. Keep the two lists the same.
- **Tools and research pages:** the sector demos, their service lists and the "About these demos" note are in `tools/pages/demos.html`; the research figures and press list in `tools/pages/research.html`; teaching, service and partners in `tools/pages/career.html`. Grants, papers and the career path still come from `assets/js/data.js`. Rebuild after editing. Old home page links such as `/#watersheds` and `/#research` forward to the new pages.
- **Papers, grants and demos on project pages** are paired in the lists at the top of `tools/build_pages.py`. Project-page figures are listed in `FIGURES` there.
- **Add a paper:** add a line to `publications`. Wrap species names in underscores to italicise them: `_Pinus contorta_`.
- **Grants and timeline:** the same pattern.
- **Contact:** `emailUser` and `emailDomain` (split in two to slow down spam harvesters) and `bookingUrl`, which every "Book a free call" button opens.

Keep the commas between blocks. If the page goes blank after an edit, a comma or quote is usually missing: undo the last change.

**Open data catalogue:** to add a dataset, copy an entry in `tools/open_data.py`, keep the official title, publisher and licence, and rebuild. The build first checks that every catalogue link still answers; if one fails it stops and names it (fix the link, or run with `--no-link-check`).

**Forest twin:** the model lives in `assets/js/twin.js` and the page text, including "How the model works", in `digital_page()` in `tools/build_pages.py`. If you change a model number (growth curve, fire, beetle, salvage, carbon), make the same change in `tools/twin_ref.py`, run `python tools/twin_ref.py` and check the totals match what the page shows for the same settings, then update the method text. Every number is illustrative and the landscape is synthetic; the page says so and must keep saying so.

## Content rules

- **Demos** use synthetic data and say so, and say they are simplified versions of much larger client tools. They are not outputs of any funded project, and funders are named for transparency only.
- **Money:** consulting contract values are not shown. Competitive research grants are shown, because they are public.
- **Published figures** come only from papers under CC BY 4.0, each credited with its DOI and licence. Papers under NC or ND licences, or behind a paywall, cannot be used on a business site.
- **Work-in-progress figures** are labelled preliminary, and IRIS figures carry the "not an official Government of Canada product" line. No AI-generated images.
- **No logos** of clients or government (the Government of Canada signature cannot suggest endorsement). Name individual collaborators only with their permission.
- **Satellite images** are Copernicus Sentinel-2 data processed by `tools/sentinel_hero.py` and `tools/sector_cards.py`, which reproduce the files exactly. The Copernicus credits must stay on the page.
- **Photos and video** are public domain or Creative Commons and credited in the footer ("Image credits"). To use your own field photos, put them in `assets/media/`, swap the file names in `index.html` and remove that image's credit line.
- **Films** in `assets/media/cine/` each come in a full and a `-960` phone version with a `.jpg` poster. They play only while on screen, have a pause button, and stay as still posters for visitors who ask for reduced motion or data saving.
- **Project card photos** are listed in the `photos` map in `assets/js/covers.js` (caption, author, source, licence) and the same project ids in `PHOTO_COVERS` in `tools/build_pages.py`. Keep the two in step, and keep the footer credit list in `index.html` matching. A project with a study figure (`image`) uses the figure; one with neither gets a drawn illustration. Every photo is labelled illustrative, not from the project.

## Visitor statistics

Visits are counted with [GoatCounter](https://www.goatcounter.com/), which uses no cookies and stores no personal data, so no cookie banner is needed. The dashboard is at https://futureskilllab.goatcounter.com/. The counting tag sits at the end of `index.html` and in the footer template in `tools/build_pages.py`; visits from `localhost` are not counted.

## Search engines

The domain is verified in Google Search Console and imported into Bing Webmaster Tools, with `sitemap.xml` submitted. After adding or changing a page, rebuild (which updates the sitemap), push, and use **URL inspection > Request indexing** in Search Console for that page.

## How it is hosted (for reference)

This is already set up and needs no changes.

- **GitHub Pages:** repository Settings > Pages deploys from the `main` branch, root folder, with the custom domain `www.futureskilllab.ca` (from the `CNAME` file) and **Enforce HTTPS** on.
- **DNS at Namecheap** (Advanced DNS): four A records for `@` pointing to `185.199.108.153`, `185.199.109.153`, `185.199.110.153` and `185.199.111.153`, and a CNAME record for `www` pointing to `viveksrivastava09.github.io.`. The address without www redirects to www.
- **Email** to the domain goes through Namecheap email forwarding. Leave the Mail Settings section and the MX and TXT email records alone.
- **If the address ever changes**, update it in `CNAME`, `SITE_URL` in `tools/build_pages.py`, `index.html`, `robots.txt`, then rebuild.

## What is on the site

- A satellite hero: a real Sentinel-2 scene of the Fraser Valley near Agassiz (19 July 2023). Drag or use the arrow keys to compare true colour with NDVI; hovering shows the NDVI value.
- Three sector cards with real Sentinel-2 scenes: the Elephant Hill wildfire burn (2018, shortwave infrared), Sooke Lake Reservoir and canola in flower in Alberta (2024).
- "What I bring": six skill tiles with small figures, tools and links to the projects that used them.
- **Try the tools**, one tab per sector, all on synthetic data: a forest disturbance classifier, a watershed canopy explorer and farm pest decision tools.
- 12 projects with their own pages: the challenge, the work, outcomes, tools, research funding, papers with DOI links, figures and related projects, each with its own search engine metadata.
- A digital forestry page (`/digital-forestry/`) offering digital forest twins: inventory, growth and yield, disturbance, climate and carbon layers, questions a twin can test, how a project starts and the projects it builds on. It cites the Natural Resources Canada release of October 14, 2026 on the New Brunswick Strategic Innovation Centre in Digital Forestry and states that FutureSkill Lab is not part of that centre. Its lists and the source link are at the top of `digital_page()` in `tools/build_pages.py`.
- An open data catalogue of 29 free public datasets for forests, watersheds, agriculture and climate in Canada.
- An interactive species distribution model, all publications (searchable), a funding chart with a table view, and figures from published open-access papers.
- About, career timeline, ways to work together and a contact form that opens a pre-filled email. No form data is stored.
- Keyboard navigation (including the maps), screen-reader labels, reduced-motion support and a mobile layout.
