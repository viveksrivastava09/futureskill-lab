"""Open data catalogue: the list of datasets and the page builder for /data/.

Every entry links to the official source. Titles, publishers and licences were taken from the
Open Government Portal (open.canada.ca) and BC Data Catalogue APIs in December 2026; the other
sources were checked by hand. build_pages.py checks that every link still answers before it
writes data/index.html (skip the check with --no-link-check).

To add a dataset: copy an entry, keep the official title, and use the licence the source states.
"""
import html, urllib.request

CHECKED = "December 2026"
OGL_CA = ("Open Government Licence - Canada", "https://open.canada.ca/en/open-government-licence-canada")
OGL_BC = ("Open Government Licence - British Columbia", "https://www2.gov.bc.ca/gov/content/data/policy-standards/data-policies/open-data/open-government-licence-bc")
CA = "https://open.canada.ca/data/en/dataset/"
BC = "https://catalogue.data.gov.bc.ca/dataset/"

GROUPS = [
    ("forests", "Forests", "Forest inventory, disturbance, insects and wildfire."),
    ("watersheds", "Watersheds", "Rivers, lakes, watersheds, terrain, flow and water quality."),
    ("agriculture", "Agriculture", "Crop maps, rotations, soils, land capability, drought and crop statistics."),
    ("climate", "Climate and satellite imagery", "Useful for every sector: land cover, weather, climate projections and free imagery."),
]

# (group, title, publisher, coverage, what it is, formats, licence or None, url)
DATASETS = [
    ("forests", "SCANFI v2: the Spatialized CAnadian National Forest Inventory data product", "Natural Resources Canada", "Canada",
     "30 m maps of land cover, canopy height, crown closure, tree biomass and the share of major tree species, every 5 years from 1985 to 2025.",
     "TIFF", OGL_CA, CA + "07653869-f303-46c2-a04e-9ab479b73cbf"),
    ("forests", "Canada Landsat Disturbance (CanLaD), including forest insect pests", "Natural Resources Canada", "Canada",
     "Annual 30 m maps of forest disturbance type across Canada from 1985 to 2024, including insect pests, from Landsat.",
     "GeoTIFF", OGL_CA, CA + "902801fd-4d9d-4df4-9e95-319e429545cc"),
    ("forests", "Canada Landsat Burned Severity (CanLaBS v2)", "Natural Resources Canada", "Canada",
     "Wildfire burn severity across Canada at 30 m since 1985, from Landsat.",
     "GeoTIFF", OGL_CA, CA + "2af751e7-79f9-4da8-9b45-14688818dca3"),
    ("forests", "Fire Behaviour Prediction (FBP) Fuel Types 2024, 30 m", "Natural Resources Canada", "Canada",
     "National 30 m map of Canadian Forest Fire Danger Rating System fuel types, built from SCANFI, ecozones and the National Burned Area Composite.",
     "GeoTIFF, WMS", OGL_CA, CA + "4e66dd2f-5cd0-42fd-b82c-a430044b31de"),
    ("forests", "National Forest Inventory (NFI)", "Federal, provincial and territorial partners", "Canada",
     "Statistics, maps and reports on the state of Canada's forests from a network of about 20,000 sampling points.",
     "Reports, tables", None, "https://nfi.nfis.org/en"),
    ("forests", "VRI - 2025 - Forest Vegetation Composite Rank 1 Layer (R1)", "BC Forest Analysis and Inventory Branch", "British Columbia",
     "The provincial forest inventory: stand polygons with age, species, height and volume, updated for harvest and projected for growth each year.",
     "File geodatabase, KML, WMS", OGL_BC, BC + "vri-2025-forest-vegetation-composite-rank-1-layer-r1-"),
    ("forests", "Pest Infestation Polygons", "BC Forest Science, Planning and Practices Branch", "British Columbia",
     "Forest damage mapped by the annual provincial aerial overview survey, labelled by year, damage agent (such as bark beetles and defoliators), severity and host.",
     "ZIP, custom download", OGL_BC, BC + "pest-infestation-polygons"),
    ("forests", "BC Wildfire Fire Perimeters - Historical", "BC Wildfire Service", "British Columbia",
     "Perimeters of wildfires from all past fire seasons. The previous season is added each year on April 1. Not for legal use.",
     "KML, KMZ, WMS, custom download", OGL_BC, BC + "bc-wildfire-fire-perimeters-historical"),

    ("watersheds", "National Hydro Network (NHN) - GeoBase Series", "Natural Resources Canada", "Canada",
     "Lakes, reservoirs, rivers, streams, the drainage network and named water features for all of Canada, at 1:50,000 or better.",
     "File geodatabase, GeoPackage, Shapefile, GML, KMZ, WMS", OGL_CA, CA + "a4b190fe-e090-4e6d-881e-b87956c07977"),
    ("watersheds", "HYDAT: National Water Data Archive", "Water Survey of Canada, Environment and Climate Change Canada", "Canada",
     "Historical river flow and water level records from Water Survey of Canada stations, as a single database download.",
     "SQLite, Microsoft Access", None, "https://collaboration.cmc.ec.gc.ca/cmc/hydrometrics/www/"),
    ("watersheds", "High Resolution Digital Elevation Model (HRDEM) - CanElevation Series", "Natural Resources Canada", "Canada (growing coverage)",
     "Terrain and surface models from airborne LiDAR in the south and satellite imagery in the north, with slope, aspect and shaded relief.",
     "GeoTIFF, Shapefile, KMZ, ESRI REST", OGL_CA, CA + "957782bf-847c-4644-a757-e383c0057995"),
    ("watersheds", "CABIN Canadian Aquatic Biomonitoring Network", "Environment and Climate Change Canada", "Canada",
     "Benthic invertebrate samples used to assess the health of rivers and streams, collected by a national network of partners.",
     "CSV, WMS", OGL_CA, CA + "13564ca4-e330-40a5-9521-bfb1be767147"),
    ("watersheds", "Fraser River Long-term Water Quality Monitoring Data", "Environment and Climate Change Canada, with British Columbia", "British Columbia",
     "Nutrients, metals, major ions and other water chemistry from more than 14 long-term sites in the Fraser River Basin.",
     "CSV", OGL_CA, CA + "1e0e8033-3113-4297-a813-13ec6f239039"),
    ("watersheds", "Freshwater Atlas - Watersheds", "GeoBC", "British Columbia",
     "Fundamental watershed polygons covering the whole province.",
     "File geodatabase, KML, WMS", OGL_BC, BC + "freshwater-atlas-watersheds"),
    ("watersheds", "Freshwater Atlas - Stream Network", "GeoBC", "British Columbia",
     "The province's connected stream network, with flow direction and a hierarchical key for tracing up and downstream.",
     "File geodatabase, KML, WMS", OGL_BC, BC + "freshwater-atlas-stream-network"),
    ("watersheds", "Community Watersheds - Current", "BC Forest Science, Planning and Practices Branch", "British Columbia",
     "Boundaries of designated community watersheds: drainage areas above licensed drinking-water intakes that need special management.",
     "KML, WMS, custom download", OGL_BC, BC + "community-watersheds-current"),

    ("agriculture", "Annual Crop Inventory 2024", "Agriculture and Agri-Food Canada", "Canada",
     "30 m map of crop types for every province, from Landsat, Sentinel-2 and RADARSAT Constellation imagery checked against ground data. Earlier years are also available.",
     "GeoTIFF, CSV, ESRI REST, WCS", OGL_CA, CA + "5489d54a-9925-44e3-a1a8-b26c1f64e811"),
    ("agriculture", "Crop Rotations in Canada", "Agriculture and Agri-Food Canada", "Canada",
     "Crop rotations used across Canada's farmland over the last four complete growing seasons, derived from the Annual Crop Inventory.",
     "GeoTIFF", OGL_CA, CA + "31226205-3654-4462-b50a-10ba53d7f362"),
    ("agriculture", "Soil Landscapes of Canada Version 2.2", "Agriculture and Agri-Food Canada", "Canada",
     "Soil and landscape polygons for Canada, linked to tables of soil components, landscapes and soil carbon.",
     "File geodatabase, GeoPackage, CSV", OGL_CA, CA + "4b0ae142-9ff0-4d8f-abf5-36b2b4edd52d"),
    ("agriculture", "Canada Land Inventory (CLI)", "Agriculture and Agri-Food Canada", "Canada",
     "Land capability and limitations for agriculture, at several map scales.",
     "File geodatabase, GeoPackage, ESRI REST", OGL_CA, CA + "0c113e2c-e20e-4b64-be6f-496b1be834ee"),
    ("agriculture", "Canadian Drought Monitor", "Agriculture and Agri-Food Canada", "Canada",
     "Monthly drought maps (D0 abnormally dry to D4 exceptional drought), agreed by federal, provincial and academic scientists from climate, streamflow and vegetation data.",
     "Shapefile, GeoJSON, GeoTIFF, file geodatabase, ESRI REST", OGL_CA, CA + "292646cd-619f-4200-afb1-8b2c52f984a2"),
    ("agriculture", "Field crops and hay, Census of Agriculture, 2021", "Statistics Canada", "Canada",
     "Land in field crops and hay by crop, from the 2021 Census of Agriculture.",
     "CSV, XML", OGL_CA, CA + "b671472b-78bc-4466-bfb1-63042918edf1"),
    ("agriculture", "Estimated areas, yield and production of principal field crops by Small Area Data Regions", "Statistics Canada", "Canada",
     "Area, yield and production estimates for the principal field crops, by Small Area Data Region.",
     "CSV, XML", OGL_CA, CA + "d909f35e-11f8-4760-8867-9b7a1226918f"),
    ("agriculture", "Prairie Pest Monitoring Network", "Prairie Pest Monitoring Network", "Prairie provinces",
     "Weekly updates on insect pests of Prairie crops during the growing season, with weather summaries.",
     "Web maps, reports", None, "https://prairiepest.ca/"),

    ("climate", "2020 Land Cover of Canada", "Natural Resources Canada", "Canada",
     "30 m land cover map of Canada for 2020, from the Canada Centre for Remote Sensing. Earlier editions cover 2010 and 2015.",
     "TIFF, WMS", OGL_CA, CA + "ee1580ab-a23d-4f86-a09b-79763677eb47"),
    ("climate", "Daily Climate Observations", "Environment and Climate Change Canada", "Canada",
     "Daily temperature, precipitation and other observations from a selection of Canadian weather stations.",
     "CSV, GeoJSON", OGL_CA, CA + "5f963c2d-d4ed-5a79-8a31-c9c582ca5098"),
    ("climate", "ClimateData.ca", "Environment and Climate Change Canada and partners", "Canada",
     "Climate projections and indices for Canada, with maps, charts and downloads.",
     "Web maps, CSV and other downloads", None, "https://climatedata.ca/"),
    ("climate", "Copernicus Browser (Sentinel-2 and other Copernicus satellites)", "European Union Copernicus programme", "Global",
     "View and download Sentinel-2 imagery, the 10 m imagery used on this site, and other Copernicus data. Downloads need a free account.",
     "Imagery downloads", None, "https://browser.dataspace.copernicus.eu/"),
    ("climate", "EarthExplorer (Landsat)", "U.S. Geological Survey", "Global",
     "Search and download Landsat imagery and other U.S. Geological Survey Earth observation data. Downloads need a free account.",
     "Imagery downloads", None, "https://earthexplorer.usgs.gov/"),
]

MORE = [
    ("Open Government Portal (Government of Canada)", "https://search.open.canada.ca/opendata/"),
    ("BC Data Catalogue", "https://catalogue.data.gov.bc.ca/"),
]


def esc(s):
    return html.escape(s, quote=True)


def check_links():
    """Return a list of (url, problem) for links that do not answer with HTTP 200."""
    bad = []
    urls = [d[7] for d in DATASETS] + [u for _, u in MORE] + [OGL_CA[1], OGL_BC[1]]
    for u in sorted(set(urls)):
        try:
            r = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 (static-site link check)"}), timeout=90)
            if r.status != 200:
                bad.append((u, "HTTP %d" % r.status))
        except Exception as e:  # noqa: BLE001
            bad.append((u, str(e)))
    return bad


def item_html(d):
    group, title, pub, cov, what, fmts, lic, url = d
    lic_html = ('<li class="dc-lic"><a href="%s" target="_blank" rel="noopener">%s</a></li>' % (esc(lic[1]), esc(lic[0]))
                if lic else '<li>Free; see the source\'s terms</li>')
    words = " ".join([title, pub, cov, what, fmts]).lower()
    return ('<li class="dc-item" data-group="%s" data-text="%s">'
            '<h3><a href="%s" target="_blank" rel="noopener">%s</a></h3>'
            '<p class="dc-pub">%s · %s</p>'
            '<p class="dc-what">%s</p>'
            '<ul class="dc-meta" aria-label="Format and licence"><li>%s</li>%s</ul>'
            '<a class="dc-go" href="%s" target="_blank" rel="noopener">Go to the source <span aria-hidden="true">↗</span></a>'
            '</li>') % (group, esc(words), esc(url), esc(title), esc(pub), esc(cov), esc(what), esc(fmts), lic_html, esc(url))


def body_html():
    out = []
    for key, name, blurb in GROUPS:
        items = [d for d in DATASETS if d[0] == key]
        out.append('<section class="dc-group" id="%s" data-group="%s" aria-labelledby="%s-h">'
                   '<h2 id="%s-h">%s</h2><p>%s</p><ul class="dc-list">%s</ul></section>'
                   % (key, key, key, key, esc(name), esc(blurb), "".join(item_html(d) for d in items)))
    return "\n".join(out)


def filters_html():
    b = ['<button type="button" data-filter="all" aria-pressed="true">All</button>']
    for key, name, _ in GROUPS:
        b.append('<button type="button" data-filter="%s" aria-pressed="false">%s</button>' % (key, esc(name.split(" and ")[0] if key == "climate" else name)))
    return "".join(b)


def more_html():
    return " and ".join('<a href="%s" target="_blank" rel="noopener">%s</a>' % (esc(u), esc(n)) for n, u in MORE)
