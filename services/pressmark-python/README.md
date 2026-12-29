# Pressmark Optional Local Python Service

Pressmark runs 100% inside the browser with zero setup required. This standalone local Python service is strictly optional for users who want OpenCV GrabCut background segmentation or a local `rembg` integration alongside the browser engine.

## Quick Setup

```bash
cd python-service
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn server:app --host 127.0.0.1 --port 8000
```

## Optional Local Integrations

- **OpenCV GrabCut**: Enabled automatically via `opencv-python-headless`.
- **rembg (local only)**: Uncomment `rembg` in `requirements.txt` and reinstall.
- **VTracer**: Uncomment `vtracer` in `requirements.txt` to prepare for Phase 4 editable vector SVG tracing.

Once running on `http://127.0.0.1:8000`, open Pressmark's **Engine** tab in the left sidebar and click **Check Local Service**.
