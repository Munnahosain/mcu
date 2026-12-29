"""
Optional local deterministic processing companion service for Pressmark.
Uses FastAPI + OpenCV + Pillow + NumPy with optional local rembg/vtracer hooks.
Run locally with: uvicorn server:app --host 127.0.0.1 --port 8000
"""

from __future__ import annotations

import io
from typing import Literal

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from PIL import Image

try:
    import cv2  # type: ignore

    HAS_CV2 = True
except ImportError:
    HAS_CV2 = False

try:
    import rembg  # type: ignore

    HAS_REMBG = True
except ImportError:
    HAS_REMBG = False

try:
    import vtracer  # type: ignore  # noqa: F401

    HAS_VTRACER = True
except ImportError:
    HAS_VTRACER = False

app = FastAPI(title="Pressmark Local Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "version": "1.0.0",
        "opencv": HAS_CV2,
        "rembg": HAS_REMBG,
        "vtracer": HAS_VTRACER,
    }


def _grabcut_remove_bg(rgba: np.ndarray) -> np.ndarray:
    """Deterministic OpenCV GrabCut initialized with a conservative border margin."""
    if not HAS_CV2:
        raise HTTPException(status_code=501, detail="OpenCV is not installed.")

    h, w = rgba.shape[:2]
    bgr = cv2.cvtColor(rgba[:, :, :3], cv2.COLOR_RGB2BGR)
    mask = np.zeros((h, w), np.uint8)
    bg_model = np.zeros((1, 65), np.float64)
    fg_model = np.zeros((1, 65), np.float64)

    margin_x = max(2, int(w * 0.04))
    margin_y = max(2, int(h * 0.04))
    rect = (margin_x, margin_y, max(1, w - margin_x * 2), max(1, h - margin_y * 2))

    cv2.grabCut(bgr, mask, rect, bg_model, fg_model, 5, cv2.GC_INIT_WITH_RECT)
    fg_mask = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)

    # Preserve existing transparency from original PNG
    combined_alpha = np.minimum(rgba[:, :, 3], fg_mask)
    out = rgba.copy()
    out[:, :, 3] = combined_alpha
    return out


def _quantize_image(rgba: np.ndarray, colors: int = 12) -> np.ndarray:
    """Deterministic k-means color quantization using OpenCV."""
    if not HAS_CV2:
        return rgba

    k = max(2, min(32, int(colors)))
    rgb = rgba[:, :, :3].reshape((-1, 3)).astype(np.float32)
    alpha = rgba[:, :, 3]
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 15, 1.0)
    _, labels, centers = cv2.kmeans(rgb, k, None, criteria, 3, cv2.KMEANS_PP_CENTERS)
    centers_u8 = np.uint8(centers)
    quant_rgb = centers_u8[labels.flatten()].reshape(rgba[:, :, :3].shape)

    out = rgba.copy()
    out[:, :, :3] = quant_rgb
    out[:, :, 3] = alpha
    return out


@app.post("/remove-background")
async def remove_background(
    file: UploadFile = File(...),
    method: Literal["grabcut", "rembg"] = Form("grabcut"),
) -> Response:
    raw = await file.read()
    try:
        pil_img = Image.open(io.BytesIO(raw)).convert("RGBA")
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid image file.") from exc

    if method == "rembg":
        if not HAS_REMBG:
            raise HTTPException(
                status_code=501,
                detail="Optional package 'rembg' is not installed in this Python environment.",
            )
        output_bytes = rembg.remove(raw)
        return Response(content=output_bytes, media_type="image/png")

    rgba = np.array(pil_img)
    result = _grabcut_remove_bg(rgba)
    buf = io.BytesIO()
    Image.fromarray(result, mode="RGBA").save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")


@app.post("/quantize")
async def quantize(
    file: UploadFile = File(...),
    colors: int = Form(12),
) -> Response:
    raw = await file.read()
    try:
        pil_img = Image.open(io.BytesIO(raw)).convert("RGBA")
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid image file.") from exc

    rgba = np.array(pil_img)
    result = _quantize_image(rgba, colors=colors)
    buf = io.BytesIO()
    Image.fromarray(result, mode="RGBA").save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")
