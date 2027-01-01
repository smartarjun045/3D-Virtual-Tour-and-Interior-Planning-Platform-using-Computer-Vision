# 3D Interior Planning Platform

## Explore the 3D design studio

Choose **Enter 3D home** on the homepage to sign in or register and open the editable sample. Only the landing page and account forms are available to visitors. The API checks account access and keeps edits private. See [property access and deployment](docs/property-access.md). Choose **Export** in the viewer to download a 1920 × 1080 JPG or a first-person walkthrough video that spends 8–10 seconds in each room. Video export uses a fixed 30 fps timeline at 1920 × 1080 with a 0.35-second transition between rooms. Keep the viewer open until the download starts. Export time depends on the device. Use a WebCodecs-capable browser over HTTPS or localhost (H.264 MP4 or VP8 WebM).

[Living room](public/tours/living.webp) · [Bedroom](public/tours/bedroom.webp) · [Kitchen](public/tours/kitchen.webp) · [Dusk](public/tours/night.webp) · [Complete plan](public/tours/plan.webp)

![Furniture catalogue](docs/catalogue.jpg)

1. Choose **Catalogue** to search 40 pieces by room or indicative price. Drag a catalogue card into the 3D home to place it directly, or select a piece to orbit its model and inspect approximate dimensions in centimetres.
2. Set its room, style, finish and scale. Select **Add to room**, then use the 3D inspector to rotate or move it. On **2D plan**, choose the item and tap its new location inside a room.
3. **Style advisor** ranks pieces using the chosen palette and categories missing from the design. Applying a palette changes finishes while preserving the placement and inventory. Use **Undo** or **Redo** for recent edits during the session.

The supplied views are rendered samples. Export resolution does not imply measured architectural accuracy or photorealism. For release status and the browser checks, see [validation and acceptance](docs/validation.md).

## Walk through and customize a home

Open a property and choose its tour. Drag to look around, then use WASD or hold the on-screen arrows to walk. Pick a room from the viewpoint menu to jump there. Choose **Entire home** for an overhead view and drag to orbit. Use the wheel or pinch to zoom.

![Furnished living room in daylight](docs/lounge.jpg)

Choose **Hide controls** for a clear view. Use **Show controls** to bring back the toolbar. Switch between **Daylight** and **Dusk** to compare window light with warm lamps. Use the wheel while walking to adjust the field of view.

On supported devices, **High detail** adds ambient shadows when you stop moving. **Standard** skips this pass and is the default for narrow screens. The walkthrough loads [local materials and models](public/interior/CREDITS.md) with built-in fallbacks.

[Bedroom in daylight](docs/suite.jpg) · [Kitchen](docs/kitchen.jpg) · [Phone layout](docs/portable.jpg) · [Whole-home layout](docs/all.jpg)

Click an object or choose **Customize** to change a finish. Use the list to reach hidden curtains, doorways, ceilings or lights. Walk inside to see ceiling fixtures. Open the studio to add furniture, check the 2D schematic and save named designs. Drafts and saved designs follow your signed-in account. **Restore design** replaces the active draft with a saved snapshot.

![Bedroom at dusk](docs/twilight.jpg)

### Try an imported plan

1. Start the [workspace API](docs/property-access.md), then run `npm install` and `npm run dev`. Use a WebGL 2 browser.
2. Open **Import plan**, choose [metric-plan.json](metric-plan.json) from the project, then select **Convert to 3D model**. Local JSON requires no API key.
3. Choose **Walk · Bedroom**. Change the window grid, curtains or door and open the studio to furnish the rooms.

JSON coordinates are [x, z] pairs in metres. Walls use start and end points. Rooms need a name and polygon. Door and window positions are their centres on walls. Include interior openings for connected walking routes. The viewer supports one level per plan. Image-derived plans are approximate and normalized to a 20 m maximum span. Verify dimensions and openings before using a layout. Manual placement can overlap walls or other furniture.

Run `node interior.test.mjs` for import, opening, movement and furniture checks. Run `npm run build` for the TypeScript and Vite build.

### GitHub Pages deployment

The GitHub Actions workflow builds and deploys the production site to the repository's Pages URL on every push to `main`. In **Settings → Pages**, set the build and deployment source to **GitHub Actions**. The local development server continues to use `/`; the Pages build includes the repository subpath in its scripts and public asset URLs.

GitHub Pages hosts only the frontend. Deploy the FastAPI backend using the included [Render Blueprint](render.yaml); it uses Render's Free plan, which sleeps after 15 minutes without traffic and can take about a minute to wake. Provide `GEMINI_API_KEY` or `OPENAI_API_KEY` when prompted to enable AI recognition. After Render creates the service, add its actual origin as the GitHub Actions repository variable `VITE_API_BASE_URL`, then rerun the Pages workflow. The frontend keeps using the Vite `/api` proxy locally. The workspace requires a configured backend and persistent PostgreSQL database on Render. See [property access](docs/property-access.md) before deploying.

To enable GitHub sign-in, create a GitHub OAuth App after the API is deployed. Set its callback URL to `https://smartestate-floorplan-api.onrender.com/api/auth/github/callback` for this service, then add `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_REDIRECT_URI` to the Render service environment. Keep the secret server-side and never add it to a `VITE_*` setting. The same `VITE_API_BASE_URL` is used for floor-plan recognition and the GitHub OAuth popup.

Google sign-in requires a Google OAuth **Web application** client ID. Add `https://smartarjun045.github.io` and `http://localhost:3000` as authorized JavaScript origins in Google Cloud Console. Set `VITE_GOOGLE_CLIENT_ID` in the local `.env` and as a GitHub Actions repository variable with the same name, and set the same value as `GOOGLE_CLIENT_ID` on Render. Set `ADMIN_GOOGLE_EMAILS` and `ADMIN_GITHUB_ID` on the server before deploying. This client ID is public browser configuration; never put a client secret in frontend variables. To change the name shown on Google's consent screen, open **Google Auth Platform → Branding** in that project and change **App name** (for example, to “3D Interior Platform”).

### Recovery

The first walkthrough version is on [recovery/before-pbr-20261231](https://github.com/smartarjun045/3D-Virtual-Tour-and-Interior-Planning-Platform-using-Computer-Vision/tree/recovery/before-pbr-20261231) at `6422af3`.

The original project is preserved on [recovery/pre-interior-upgrade-20261231](https://github.com/smartarjun045/3D-Virtual-Tour-and-Interior-Planning-Platform-using-Computer-Vision/tree/recovery/pre-interior-upgrade-20261231) at `e64f73d`. To open that version in a separate directory without changing your current checkout, run:

```sh
git fetch origin
git worktree add --detach ../original-home e64f73de7ae6c1cca17f77e23f017b9c33ae916c
```

## Floor-plan recognition service (Dual AI: Google Gemini + OpenAI)

The import UI accepts `.rvt`, `.ifc`, `.skp`, `.dwg`, `.dxf`, `.pdf`, `.jpg`, `.png`, and `.webp` plans. The FastAPI service directly analyzes plan images and PDFs using **Google Gemini Multimodal AI** (`gemini-3.8-flash`, `gemini-3.7-flash`, etc.) and **OpenAI Vision** (`gpt-4o`, `gpt-4o-mini`), returning structured walls, room polygons, doors, and windows.

### Automated Testing
To run the full automated test suite (backend AI tests, FastAPI contract tests, TypeScript checks, and Vite build verification):
```powershell
npm test
# or:
python run_all_tests.py
```

### Environment Configuration
Copy `.env.example` to `.env` for local development and fill in only the keys you use. `.env` is ignored by Git; `.gitignore` stores ignore patterns, not credential values. Keep provider API keys in `.env` locally and in the backend host's environment settings in deployment. Never use a `VITE_*` variable for a secret because Vite embeds those values in the public browser bundle. The Google OAuth client ID is public configuration, not a secret.
```env
GEMINI_API_KEY=your_gemini_api_key_here
OPENAI_API_KEY=your_openai_api_key_here
```

### Running Services
Run the backend and frontend in separate terminals:
```powershell
# Terminal 1 - Backend FastAPI Service
uvicorn main:app --reload --port 8000

# Terminal 2 - Frontend React + Vite
npm run dev
```


3D Interior Planning Platform is a React + Vite property and interior-design prototype with a Blueprint3D floor-plan editor, 3D room tours, property workflows, local demo persistence, and an evaluation-preview display.

## Requirements

- Node.js 18 or newer
- npm
- Python 3.10 or newer only for `evaluate_model.py`

## Install and Start

From the project directory:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173`.

For a production build and local preview:

```powershell
npm run build
npm run preview
```

## Main Features

- Buyer, builder, owner, and verified administrator accounts
- Property marketplace and private saved designs
- Blueprint3D 2D floor-plan editing
- Three.js 3D room tours
- Furniture, wall, floor, save, and load workflows
- Property upload and review queue
- EMI calculator
- 3D interior metrics and graph showcase

## Important Project Paths

```text
src/                         React application and Blueprint3D source
public/blueprint3d/          Browser Blueprint3D runtime and plans
public/models/               Furniture model assets
public/rooms/                Room textures and thumbnails
vendor/blueprint3d/          Vendored upstream Blueprint3D source
home*_design.blueprint3d     Example serialized floor plans
evaluate_model.py            Real evaluator and opt-in preview evaluator
interior_confusion_matrix.png
interior_confusion_matrix_metrics.png
                             Generated showcase charts
```

## Evaluation Commands

### 3D Interior Preview

This command prints the current showcase values and creates both graphs:

```powershell
python evaluate_model.py --interior-preview --no-display --output interior_confusion_matrix.png
```

Current illustrative preview output:

```text
Accuracy:  0.783333
Precision: 0.791667
Recall:    0.783333
F1-Score:  0.783069
```

Generated files:

- `interior_confusion_matrix.png`
- `interior_confusion_matrix_metrics.png`

The preview values and matrix are explicitly illustrative placeholders. They are not measured model results.

### Real Computer-Vision Evaluation

The normal evaluator never fabricates scores. It requires a real Python pipeline, test images, and matching ground-truth annotations:

```powershell
python evaluate_model.py `
  --images test/images `
  --annotations test/annotations `
  --pipeline cv_pipeline:predict `
  --no-display
```

Expected annotation pairing uses the same filename stem:

```text
test/images/plan_001.png
test/annotations/plan_001.png
```

Pixel-level annotations may be mask images, `.npy` arrays, or JSON in this form:

```json
{"mask": [[0, 1], [1, 0]]}
```

Object-level annotations may use:

```json
{"labels": ["wall", "door", "room"]}
```

The real evaluator calculates Accuracy, Precision, Recall, F1-Score, a classification report, and a confusion matrix only when valid predictions and annotations are available.

## CubiCasa5K 

The upstream CubiCasa5K contains a floor-plan model implementation, but it does not include the complete 5,000-sample dataset or final evaluation checkpoint. The official dataset is approximately 5.47 GB and must be downloaded separately. CubiCasa5K is an external benchmark and is not the Blueprint3D model used by this frontend.

Blueprint3D itself is an editor and renderer. It does not contain a trained computer-vision detector, annotations, or model-evaluation data.

## Browser Data

The API stores accounts, private designs and approval snapshots. Sign out to revoke the active session.

## Technology

- React 19
- TypeScript
- Vite
- Three.js
- Blueprint3D
- Python, OpenCV, scikit-learn, and matplotlib for evaluation tooling
