# CarePath Local

CarePath is a local healthcare coordination app with patient accounts, clinician profiles and appointment requests, an admin review area, document text extraction, and optional Gemini-powered explanations and product guidance. It runs with Python's standard library and SQLite; it does not need Node.js, blockchain, or a hosted database.

## Requirements

- Python 3.10 or newer
- A current browser
- Internet access for nearby search and map tiles; optional Gemini AI features also need internet
- macOS with Xcode Command Line Tools for local OCR of scanned PDFs and images, and conversion of legacy DOC/RTF files

The app itself can start on macOS, Windows, and Linux. Image/scanned-PDF OCR and legacy DOC/RTF conversion use Apple frameworks and are therefore macOS-only. On Windows or Linux, use text-based PDFs and supported text/office formats (TXT, Markdown, CSV, DOCX, ODT) or add a cross-platform OCR service before relying on scanned documents.

## Open in VS Code

1. Extract the ZIP and open the `CarePath-Local` folder in VS Code.
2. Open **Terminal → New Terminal**.
3. Start the app:

   **macOS / Linux**

   ```sh
   python3 server.py
   ```

   **Windows**

   ```powershell
   py server.py
   ```

4. Visit <http://127.0.0.1:8000> in your browser. Keep the terminal open while using the app. Press Ctrl+C to stop it.

You can also double-click `run-macos-linux.sh` on macOS/Linux (make executable first if prompted), or `run-windows.bat` on Windows.

Patients, clinicians, and administrators all use the same CarePath server and address: <http://127.0.0.1:8000>. Stop any existing CarePath server before starting another copy.

## Find nearby doctors

In **Find care**, type a doctor or specialty (for example, `neurologist`), choose a radius from 500 m to 10 km, select **Search nearby doctors**, and allow the browser location prompt. CarePath sends the query and coordinates to its local server, which calls Mappls Nearby and returns distance-sorted results; the key stays in `.env` and is never sent to the browser. Location is not saved. Map tiles use OpenStreetMap and show its required attribution. Mappls search access must be enabled in your Mappls Console app.

Set `MAPPLS_API_KEY` in `.env` using the static key from your Mappls credentials, then restart the server. Mappls documents the Nearby API's `keywords`, `refLocation`, `radius`, paging, and `dist:asc` options in its [Nearby API reference](https://developer.mappls.com/documentation/sdk/rest-apis/mappls-maps-near-by-api-example/Readme/). Results are third-party place listings; contact clinics to confirm specialty, credentials, and availability. The approved CarePath directory remains separate.

## First run and local accounts

On first start, CarePath creates `carepath.sqlite3` beside `server.py`, generates an administrator, and adds six fictional clinician accounts. The terminal prints the administrator email and a randomly generated password once. Save that password; it cannot be recovered from the database. Public signup cannot create administrator accounts.

Sample clinician logins for local evaluation:

| Email | Specialty | Password |
| --- | --- | --- |
| `avery.morgan@carepath.test` | Primary Care | `ClinicianDemo123!` |
| `priya.raman@carepath.test` | Cardiology | `ClinicianDemo123!` |
| `leila.haddad@carepath.test` | Dermatology | `ClinicianDemo123!` |
| `daniel.park@carepath.test` | Pediatrics | `ClinicianDemo123!` |
| `sofia.bennett@carepath.test` | Neurology | `ClinicianDemo123!` |
| `omar.farouk@carepath.test` | Mental Health | `ClinicianDemo123!` |

These accounts and patient information are for local evaluation only. Do not use the sample passwords outside this app.

## Optional Gemini AI

Login, appointments, clinician/admin workflows, and local document handling do not require an AI key. Product guidance, prescription summaries, and report explanations/chat require a Gemini API key and internet access.

1. Get a key from [Google AI Studio](https://aistudio.google.com/apikey).
2. Copy `.env.example` to `.env` in the project folder.
3. Set `GEMINI_API_KEY` in `.env` to your own key, then restart the server.

The key is read only by the local Python server. Do not share `.env` or commit it. This ZIP intentionally does not contain any API key. Gemini model names and free-tier access can change; set `GEMINI_MODEL` in `.env` to a model available to your account if the default is unavailable.

## Documents and privacy

The app accepts PDF, JPG/JPEG, PNG, WEBP, HEIC, TXT, Markdown, CSV, DOC, RTF, DOCX, and ODT files up to 12 MB. PDF/image OCR and DOC/RTF conversion use macOS tools. Text-based PDF, DOCX/ODT, and plain-text extraction run locally. Optional Gemini-assisted reading sends the selected PDF/image to Google only after the user opts in. AI actions also ask for consent before sending reviewed text.

CarePath is a local MVP, not a certified clinical system. Do not use it for emergencies, diagnosis, treatment decisions, or real patient records. It does not provide encryption at rest, backups, account recovery, email verification, audit controls, or regulatory certification. Pharmacy links are third-party shortcuts and do not check live inventory or place orders. AI output is general information, not medical advice.

## Project files

- `server.py` — local web server, SQLite setup, authentication, API routes, and optional Gemini integration
- `index.html`, `app.js`, `styles.css` — browser interface
- `extract_document.m`, `extract_pdf.m` — macOS document/OCR helpers
- `.env.example` — optional local configuration template; copy it to `.env`
- `requirements.txt` — confirms there are no third-party Python packages to install
