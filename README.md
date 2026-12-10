# FutureSkill Lab website

A fast, static website for FutureSkill Lab Ltd. with no build step, no framework and no server. It is hosted free on GitHub Pages, on your own domain:

**https://www.futureskilllab.ca/**

The domain stays registered with Wix. Wix only holds the DNS records that send visitors to GitHub. No Wix site or Wix premium plan is needed.

```
website/
├── index.html              the page
├── 404.html                friendly "page not found" page
├── CNAME                   tells GitHub Pages the site's domain (www.futureskilllab.ca)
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

## Step 1. Put the site on GitHub (GitHub Desktop, about 5 minutes)

This folder is already a Git repository with everything committed, so there is nothing to copy.

1. Open **GitHub Desktop** and sign in as **viveksrivastava09** if you aren't already.
2. **File > Add local repository...**, choose this `website` folder, then **Add repository**.
3. Click **Publish repository** (top bar). Name it **futureskill-lab**, **untick "Keep this code private"** (free Pages needs a public repository), then click **Publish repository**.
4. On github.com, open the repository: **Settings > Pages**. Under *Build and deployment* choose **Source: Deploy from a branch**, **Branch: main**, folder **/ (root)**, then **Save**.
5. On the same page, **Custom domain** should already show `www.futureskilllab.ca` (read from the `CNAME` file). If it is empty, type it and click **Save**. A DNS warning is normal until step 2 is done.

## Step 2. Point futureskilllab.ca at GitHub (Wix, about 10 minutes)

In Wix: **Domains > Domain Actions (the ... icon next to futureskilllab.ca) > Manage DNS Records.**

1. **A (Host)** section: click **+ Add Record** four times, leaving **Host Name** blank (that means the root, "@") each time, with these values:
   `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`.
   Then **delete the old A record(s)** for the blank/root host name that point to Wix. Only these four should remain.
2. **CNAME (Aliases)** section: edit the existing **www** record (or delete it and add a new one) so that **Host Name** `www` points to **Value** `viveksrivastava09.github.io` (no repository name, no `https://`).
3. **Leave MX, TXT and any other records alone**, so any email on the domain keeps working.
4. Click **Save** / **Save Changes**.

## Step 3. Turn on HTTPS

DNS changes usually show up within an hour, though Wix says to allow up to 48 hours. Then go back to **Settings > Pages** on GitHub. When the domain check is green, tick **Enforce HTTPS** (the certificate can take up to an hour to issue). `futureskilllab.ca` without www redirects to `www.futureskilllab.ca` automatically.

**Recommended:** verify the domain on GitHub so no one else can ever attach it to their site. Click your profile picture > **Settings > Pages > Add a domain**, enter `futureskilllab.ca`, and add the TXT record it shows in Wix (**TXT** section of Manage DNS Records), then click **Verify**.

**Updating the site later:** edit the files, then in GitHub Desktop write a short summary, click **Commit to main**, then **Push origin**. The site updates in a minute or two.

**If the address ever changes**, update it in `CNAME`, `index.html` (four places), `robots.txt` and `sitemap.xml`.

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
