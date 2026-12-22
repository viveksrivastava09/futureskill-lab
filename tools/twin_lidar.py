"""Builds the LiDAR layers for the forest risk twin (/digital-twin/) from Natural Resources Canada's
High Resolution Digital Elevation Model (HRDEM, Open Government Licence - Canada). Needs GDAL, numpy and Pillow.

    python tools/twin_lidar.py [output folder]

Reads a 4,608 m square of the 1 m terrain and surface models straight from the public bucket and writes:
  terrain.png  256 x 256, 18 m   red*256+green = (elevation - ELEV0) * 20
  canopy.png   512 x 512, 9 m    red = highest return above ground, metres * 5
  cells.png    128 x 128, 36 m   red = share of ground under canopy over 2 m * 255, green = 95th percentile canopy height * 5
Rows run north to south, columns west to east, in UTM zone 11 north.
"""
import os, sys
import numpy as np
from osgeo import gdal
from PIL import Image

gdal.UseExceptions()
for k, v in {"GDAL_HTTP_USERAGENT": "site-builder/1.0 (static website)", "GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR",
             "GDAL_HTTP_TIMEOUT": "60", "CPL_VSIL_CURL_ALLOWED_EXTENSIONS": ".tif", "GDAL_CACHEMAX": "512"}.items():
    gdal.SetConfigOption(k, v)
SRC = "/vsicurl/https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-lidar/BC-BC_East_Kootenay_UTM11_2016-1m-%s.tif"
X0, Y1, SIDE = 594127, 5466603, 4608     # north-west corner, UTM 11N (NAD83 CSRS), metres
ELEV0 = 1100.0
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "media", "twin")


def read(kind, how):
    ds = gdal.Warp("", SRC % kind, format="MEM", dstSRS="EPSG:2955", outputBounds=[X0, Y1 - SIDE, X0 + SIDE, Y1],
                   xRes=1, yRes=1, resampleAlg=how, dstNodata=-9999, multithread=True)
    a = ds.ReadAsArray().astype("f4")
    print(kind, a.shape, "missing", float((a < -900).mean()))
    a[a < -900] = np.nan
    return a


def blocks(a, n):
    k = a.shape[0] // n
    return a.reshape(n, k, n, k).transpose(0, 2, 1, 3).reshape(n, n, k * k)


z = read("dtm", "bilinear")
c = np.clip(read("dsm", "near") - z, 0, 51)
os.makedirs(OUT, exist_ok=True)
t = np.nanmean(blocks(z, 256), 2)
q = np.round((t - ELEV0) * 20).astype("u2")
save = lambda name, r, g: Image.fromarray(np.dstack([r, g, np.zeros_like(r)]).astype("u1"), "RGB").save(os.path.join(OUT, name), optimize=True)
save("terrain.png", q >> 8, q & 255)
h = np.nan_to_num(np.nanmax(blocks(c, 512), 2))
save("canopy.png", np.minimum(255, np.round(h * 5)), np.zeros((512, 512)))
b = np.nan_to_num(blocks(c, 128))
cov, h95 = (b > 2).mean(2), np.percentile(b, 95, axis=2)
save("cells.png", np.round(cov * 255), np.minimum(255, np.round(h95 * 5)))
print("elevation", round(float(t.min())), round(float(t.max())), "canopy cover", round(float(cov.mean()), 3),
      "p95 height quartiles", np.percentile(h95, [10, 25, 50, 75, 90]).round(1))
