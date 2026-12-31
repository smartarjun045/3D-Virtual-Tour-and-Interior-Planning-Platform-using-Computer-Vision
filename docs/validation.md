# Interior studio validation

**Status** — Local production build and automated browser checks. Human acceptance and live deployment approval are pending.

## Reproduce the checks

Run `npm install`, `npm run build` and `node interior.test.mjs`. Serve the build with `python -m http.server 5195 --directory dist --bind 127.0.0.1`. In a second terminal, run the following commands from a disposable working directory, using the absolute path to the test script if needed. It writes screenshots to the current directory.

```sh
python -m pip install playwright pillow
python -m playwright install chromium
python tests/studio_acceptance.py
```

Set `CHROMIUM` to use another Chromium executable or `BASE_URL` to change the local origin. The browser test uses a fresh profile and blocks external HTTPS resources. It exercises a local HTTP production build. External identity providers and live recognition are outside this test.

## Automated coverage

- Production TypeScript and Vite build. Vite warns that the dynamically loaded 3D editor chunk exceeds 500 kB. The homepage loads separately.
- Geometry and model checks for openings, obstacles, imports, variants, material maps and embedded glTF resources.
- Chromium at desktop widths and a simulated 390 × 844 phone viewport. Checks include the gallery, sign-in dialog layout, 40 catalogue entries, search, 3D product detail, placement, undo, redo, style application, 2D repositioning and page overflow.
- A downloaded frame from the live canvas is checked for 1920 × 1080 dimensions and nonblank pixel values. The browser check also downloads the full-home video walkthrough.

## Human acceptance checklist

| Scenario | Expected result | Status |
| --- | --- | --- |
| Compare a known measured plan with the converted layout | Room boundaries, scale, doors and windows agree with the source within a tolerance agreed by the reviewer | Pending |
| Walk, customize and drag furniture on a physical phone and laptop | Movement, viewpoint, controls, drag placement and image/video export are comfortable on both devices | Pending |
| Choose furniture, inspect it and save a named layout | Finish, position, scale and room match after restore in the same browser | Pending |
| Check lighting and image/video output | Daylight and dusk look natural to the reviewer and exported media contains no controls | Pending |

Record the build commit, device, reviewer, date and defects before sign-off.

## Release limits

The existing app uses local demo accounts, browser storage and sample property data. Do not use real customer credentials or sensitive floor plans. Production account authentication, authorization, persistent storage and privacy review are outstanding. Live provider recognition, server integration, load testing and physical-device performance have not been approved. Image-derived plans use approximate scaling. Review furniture clearances manually. Price and style suggestions are indicative, with no stock or fit guarantee.
