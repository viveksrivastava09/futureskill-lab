"""Rebuild the satellite images used at the top of the home page.

Source: Sentinel-2 L2A scene S2B_10UEV_20230719_0_L2A (19 July 2023), read from the free
Earth Search catalogue (Element 84, AWS Open Data). Copernicus Sentinel data is free to use
with the credit "Contains modified Copernicus Sentinel data 2023" (shown on the page).

Writes to assets/media/:
  fraser-truecolor-2000.jpg / -1200.jpg   true colour (B4, B3, B2)
  fraser-ndvi-2000.jpg / -1200.jpg        NDVI = (B8 - B4) / (B8 + B4), coloured
  fraser-ndvi-data.png                    NDVI as 40 m block means, grey q -> NDVI = q / 240 * 2 - 1
                                          (read by assets/js/atlas.js for the hover readout)
  sector-forests.jpg, sector-watersheds.jpg, sector-agriculture.jpg   640 x 360 close-ups

Needs Python with GDAL, NumPy and Pillow (the ArcGIS Pro Python environment has all three):
  python tools/sentinel_hero.py
"""
import json, os, urllib.request
import numpy as np
from osgeo import gdal
from PIL import Image

gdal.UseExceptions()
gdal.SetConfigOption("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
gdal.SetConfigOption("CPL_VSIL_CURL_ALLOWED_EXTENSIONS", ".tif")

ITEM = "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_10UEV_20230719_0_L2A"
BBOX = [-122.06, 49.16, -121.70, 49.30]          # lon/lat: Fraser Valley near Agassiz, BC
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "media")
# Earth Search v1 COGs are already harmonised: red over vegetation reads ~290 (0.029 reflectance),
# so the -0.1 offset in the item metadata must NOT be applied again.
SCALE, OFFSET = 1e-4, 0.0
CARDS = {"forests": (60, 40), "watersheds": (435, 435), "agriculture": (1550, 1058)}   # pixel origins, 640 x 360

item = json.load(urllib.request.urlopen(urllib.request.Request(ITEM, headers={"User-Agent": "static-site-builder/1.0"}), timeout=90))

def band(key):
    ds = gdal.Warp("", "/vsicurl/" + item["assets"][key]["href"], format="MEM", outputBounds=BBOX, outputBoundsSRS="EPSG:4326",
                   dstSRS="EPSG:32610", xRes=10, yRes=10, resampleAlg="bilinear")
    return ds.GetRasterBand(1).ReadAsArray().astype(np.float32)

r, g, b, n = (band(k) for k in ("red", "green", "blue", "nir"))
nodata = (r == 0) | (n == 0)
R, G, B, N = (np.clip(x * SCALE + OFFSET, 0, 1) for x in (r, g, b, n))
H, W = R.shape

# True colour: shared linear stretch, gentle gamma, slight saturation
t = np.clip((np.dstack([R, G, B]) - 0.005) / (0.16 - 0.005), 0, 1) ** 0.82
lum = t.mean(axis=2, keepdims=True)
tc = Image.fromarray((np.clip(lum + (t - lum) * 1.12, 0, 1) * 255 + 0.5).astype(np.uint8))

# NDVI and its colour ramp (water blue, then pale sand to deep green)
with np.errstate(divide="ignore", invalid="ignore"):
    ndvi = np.where((N + R) > 0, (N - R) / (N + R), 0).astype(np.float32)
ndvi[nodata] = 0
stops = [(-0.05, "#7fa6c2"), (0.05, "#efe6cf"), (0.25, "#e0cd90"), (0.45, "#b6bf73"), (0.62, "#7aa257"), (0.77, "#3e7a46"), (0.90, "#1b4a33")]
xs = np.array([s[0] for s in stops]); cs = np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for _, h in stops], np.float32)
v = np.clip(ndvi, xs[0], xs[-1])
nd = Image.fromarray(np.stack([np.interp(v, xs, cs[:, k]) for k in range(3)], axis=2).astype(np.uint8))

def save(im, name, width, q):
    x = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    x.save(os.path.join(OUT, f"{name}-{width}.jpg"), quality=q, optimize=True, progressive=True)

for w in (2000, 1200):
    save(tc, "fraser-truecolor", w, 76)
    save(nd, "fraser-ndvi", w, 76)
nd40 = np.array(Image.fromarray(ndvi, mode="F").resize((W // 4, H // 4), Image.BOX))
Image.fromarray(np.clip(np.round((nd40 + 1) / 2 * 240), 0, 240).astype(np.uint8)).save(os.path.join(OUT, "fraser-ndvi-data.png"), optimize=True)
for name, (x0, y0) in CARDS.items():
    tc.crop((x0, y0, x0 + 640, y0 + 360)).save(os.path.join(OUT, f"sector-{name}.jpg"), quality=82, optimize=True, progressive=True)
print(f"Scene {W} x {H} px at 10 m. NDVI percentiles 1/50/99:", np.round(np.percentile(ndvi, [1, 50, 99]), 3))
