"""Rebuild the three sector-card images on the home page from Sentinel-2 L2A scenes.

Each card shows a different place, chosen to match its sector:
  forests     Burned forest a year after the 2017 Elephant Hill wildfire (BC fire K20637,
              192,016 ha), near Loon Lake, BC. Shortwave infrared composite (B12, B8, B4):
              burned ground shows pink, live forest green. Scenes S2B_10UEB/10UFB_20180715.
  watersheds  Sooke Lake Reservoir, the main drinking-water supply for Greater Victoria, BC.
              True colour; water is stretched on its own so the lake reads as water.
              Scene S2B_10UDU_20240713.
  agriculture Farmland east of Beaverhill Lake, Alberta, in mid-July: bright yellow-green fields
              are canola in flower (high yellowness index, (G - B) / (G + B) near 0.3).
              True colour with extra saturation. Scene S2B_12UVE_20240721.

Read from the free Earth Search catalogue (Element 84, AWS Open Data). Earth Search v1 COGs are
already harmonised, so no offset is applied. Credit: "Contains modified Copernicus Sentinel data".

Writes assets/media/sector-forests.jpg, sector-watersheds.jpg, sector-agriculture.jpg (960 x 540).
Needs Python with GDAL, NumPy and Pillow (the ArcGIS Pro Python environment has all three):
  python tools/sector_cards.py
"""
import json, os, urllib.request
import numpy as np
from osgeo import gdal
from PIL import Image

gdal.UseExceptions()
gdal.SetConfigOption("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
gdal.SetConfigOption("CPL_VSIL_CURL_ALLOWED_EXTENSIONS", ".tif")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "media")
STAC = "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/"

# name: (item ids, UTM EPSG, lon/lat bbox read at 10 m, pixel window x0, y0, w, h inside it)
CARDS = {
    "forests": (["S2B_10UEB_20180715_0_L2A", "S2B_10UFB_20180715_0_L2A"], 32610, [-121.6, 50.95, -121.1, 51.3], (1150, 700, 1440, 810)),
    "watersheds": (["S2B_10UDU_20240713_0_L2A"], 32610, [-123.78, 48.48, -123.60, 48.64], (0, 650, 1344, 756)),
    "agriculture": (["S2B_12UVE_20240721_0_L2A"], 32612, [-112.6, 53.3, -112.2, 53.55], (1180, 500, 1440, 810)),
}

def read(ids, epsg, bbox, keys):
    items = [json.load(urllib.request.urlopen(urllib.request.Request(STAC + i, headers={"User-Agent": "static-site-builder/1.0"}), timeout=90)) for i in ids]
    out = {}
    for k in keys:
        ds = gdal.Warp("", ["/vsicurl/" + it["assets"][k]["href"] for it in items], format="MEM", outputBounds=bbox,
                       outputBoundsSRS="EPSG:4326", dstSRS="EPSG:%d" % epsg, xRes=10, yRes=10, resampleAlg="bilinear",
                       srcNodata=0, dstNodata=0)
        out[k] = ds.GetRasterBand(1).ReadAsArray().astype(np.float32) * 1e-4
    return out

def stretch(rgb, hi, sat):
    t = np.clip((rgb - 0.005) / (hi - 0.005), 0, 1) ** 0.82
    lum = t.mean(axis=2, keepdims=True)
    return np.clip(lum + (t - lum) * sat, 0, 1)

for name, (ids, epsg, bbox, (x0, y0, w, h)) in CARDS.items():
    b = read(ids, epsg, bbox, ("red", "green", "blue", "nir", "swir22"))
    b = {k: v[y0:y0 + h, x0:x0 + w] for k, v in b.items()}
    rgb = np.dstack([b["red"], b["green"], b["blue"]])
    if name == "forests":
        img = np.clip(np.dstack([b["swir22"] / 0.30, b["nir"] / 0.40, b["red"] / 0.15]), 0, 1) ** 0.9
    elif name == "watersheds":
        ndwi = (b["green"] - b["nir"]) / np.maximum(b["green"] + b["nir"], 1e-4)
        wm = np.clip(ndwi / 0.2, 0, 1)[..., None]
        img = stretch(rgb, 0.16, 1.0) * (1 - wm) + np.clip(rgb / 0.045, 0, 1) ** 0.9 * wm
    else:
        img = stretch(rgb, 0.17, 1.45)
    assert (b["red"] > 0).mean() > 0.999, name + ": window has no-data pixels"
    Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((960, 540), Image.LANCZOS).save(
        os.path.join(OUT, "sector-%s.jpg" % name), quality=82, optimize=True, progressive=True)
    print(name, "done")
