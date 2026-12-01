# CarePath Local

**CarePath** is a local-first healthcare coordination app for patients, clinicians, and administrators. It brings appointment requests, clinician profiles, nearby provider discovery, document text extraction, and optional AI-assisted explanations into one browser-based workspace.

CarePath is a local MVP for demonstration and evaluation. It is not a certified clinical system and must not be used for emergencies, diagnosis, treatment decisions, or real patient records.

## Screenshots

![CarePath screenshot 1](https://github.com/user-attachments/assets/2c7cdf6e-9877-4354-bf76-4bcae7cd6b59)

![CarePath screenshot 2](https://github.com/user-attachments/assets/8eacd6ed-39f2-4c52-84e3-017a2791db03)

![CarePath screenshot 3](https://github.com/user-attachments/assets/ba3eefac-d2b0-41da-ad1a-6cce596256df)

![CarePath screenshot 4](https://github.com/user-attachments/assets/09426841-64cd-4836-96d0-3316deecb580)

![CarePath screenshot 5](https://github.com/user-attachments/assets/98538484-3f38-4028-80db-a4766fa57cf6)

![CarePath screenshot 6](https://github.com/user-attachments/assets/6b47bd39-4019-4240-b7e0-e3a5d4cd7abf)

![CarePath screenshot 7](https://github.com/user-attachments/assets/c6123ffb-2c6d-43f9-91da-35fae4945e8f)

![CarePath screenshot 8](https://github.com/user-attachments/assets/54a8f0a1-d593-4886-8128-a5438aefc1de)

## Contents

- [Features](#features)
- [Technology](#technology)
- [Requirements](#requirements)
- [Run locally](#run-locally)
- [Configuration](#configuration)
- [Demo accounts](#demo-accounts)
- [Using CarePath](#using-carepath)
- [Documents and OCR](#documents-and-ocr)
- [Privacy and safety](#privacy-and-safety)
- [Project structure](#project-structure)
- [Troubleshooting](#troubleshooting)

## Features

- Patient, clinician, and administrator workflows
- Patient accounts and clinician profiles
- Appointment requests and an administrator review area
- Approved clinician directory
- Nearby doctor search with distance-sorted Mappls results
- Map display using OpenStreetMap tiles
- Local document text extraction
- Optional Gemini-powered explanations and product guidance
- SQLite storage created locally when the server first runs

## Technology

| Area | Technology |
| --- | --- |
| Server | Python standard library |
| Database | SQLite |
| Browser interface | HTML, CSS, and vanilla JavaScript |
| Nearby provider search | Mappls Nearby API |
| Map tiles | OpenStreetMap |
| Optional AI features | Gemini API |
| macOS document helpers | Apple frameworks and macOS tools |

CarePath does not require Node.js, third-party Python packages, blockchain, or a hosted database.

## Requirements

- Python 3.10 or newer
- A current web browser
- Internet access for nearby search and map tiles
- A Mappls API key for nearby doctor search
- A Gemini API key for optional AI features
- macOS with Xcode Command Line Tools for scanned-image/PDF OCR and legacy DOC/RTF conversion

The core app can start on macOS, Windows, and Linux. Scanned-document OCR and legacy DOC/RTF conversion use Apple frameworks, so those operations are macOS-only. On Windows or Linux, use supported text-based documents unless you add a cross-platform OCR service.

## Run locally

### 1. Get the project

```sh
git clone https://github.com/ominnovator/CarePath-Local.git
cd CarePath-Local
```

### 2. Create your local configuration file

**macOS / Linux**

```sh
cp .env.example .env
```

**Windows PowerShell**

```powershell
Copy-Item .env.example .env
```

The app can run without API keys. Add keys to `.env` only for the optional features you want to use.

### 3. Start the server

**macOS / Linux**

```sh
python3 server.py
```

**Windows**

```powershell
py server.py
```

### 4. Open CarePath

Visit <http://127.0.0.1:8000> in your browser. Keep the terminal open while using the app. Press **Ctrl+C** in the terminal to stop the server.

You can also use `run-macos-linux.sh` on macOS/Linux or `run-windows.bat` on Windows.

Patients, clinicians, and administrators use the same local server address. Stop an existing CarePath server before starting another copy.

## Configuration

Edit `.env` and restart the server after changing a value.

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | No | Enables optional Gemini explanations and product guidance |
| `GEMINI_MODEL` | No | Gemini model ID; the example config uses `gemini-3.5-flash-lite` |
| `MAPPLS_API_KEY` | No | Enables nearby doctor search through Mappls |
| `CAREPATH_ADMIN_EMAIL` | No | Sets the generated administrator email on first setup |

Keep `.env` private. Do not commit it or share screenshots containing API keys. The provided `.env.example` is a template and does not contain your keys.

### Mappls nearby search

Nearby doctor search needs a Mappls key with Nearby API access enabled in your Mappls Console app. Set `MAPPLS_API_KEY` in `.env`, then restart the server.

CarePath sends the search query and coordinates chosen by the user to its local server, which calls Mappls. Coordinates are not saved to the CarePath database. Search results are third-party listings; contact a clinic to confirm its specialty, credentials, and availability. The approved CarePath directory is separate from nearby results.

See the [Mappls Nearby API reference](https://developer.mappls.com/documentation/sdk/rest-apis/mappls-maps-near-by-api-example/Readme/).

### Gemini AI

Gemini is optional. Login, appointments, clinician/admin workflows, and local document handling do not require an AI key. AI-assisted product guidance and report explanations require `GEMINI_API_KEY` and internet access.

Get a key from [Google AI Studio](https://aistudio.google.com/apikey). Gemini-assisted document reading sends selected content to Google only after the user opts in. AI actions ask for consent before sending reviewed text.

## Demo accounts

On first launch, CarePath creates `carepath.sqlite3`, generates an administrator, and adds six fictional clinician accounts. The server prints the generated administrator email and password once. Save the password; it cannot be recovered from the database.

Sample clinician accounts for local evaluation:

| Email | Specialty | Password |
| --- | --- | --- |
| `avery.morgan@carepath.test` | Primary Care | `ClinicianDemo123!` |
| `priya.raman@carepath.test` | Cardiology | `ClinicianDemo123!` |
| `leila.haddad@carepath.test` | Dermatology | `ClinicianDemo123!` |
| `daniel.park@carepath.test` | Pediatrics | `ClinicianDemo123!` |
| `sofia.bennett@carepath.test` | Neurology | `ClinicianDemo123!` |
| `omar.farouk@carepath.test` | Mental Health | `ClinicianDemo123!` |

These accounts and their sample patient information are for local evaluation only. Do not reuse the sample passwords elsewhere. Public signup cannot create administrator accounts.

## Using CarePath

1. Start the server and open <http://127.0.0.1:8000>.
2. Sign in with a demo clinician account or create a patient account.
3. Browse the clinician directory or submit an appointment request.
4. Use the administrator account generated on first launch to review administrative workflows.
5. Use **Find care** to search nearby providers if Mappls is configured and browser location access is available.
6. Use document features to extract text locally. Choose an AI feature only when you want to send content for optional Gemini assistance.

## Documents and OCR

CarePath accepts documents and images up to 12 MB, including:

- PDF
- JPG/JPEG, PNG, WEBP, and HEIC
- TXT, Markdown, and CSV
- DOC, RTF, DOCX, and ODT

Text-based PDF, DOCX/ODT, and plain-text extraction run locally. Scanned PDF/image OCR and DOC/RTF conversion use macOS tools. Optional Gemini-assisted reading may send a selected PDF/image or reviewed text to Google after the user opts in.

## Privacy and safety

CarePath is a local MVP. It does not provide encryption at rest, backups, account recovery, email verification, audit controls, or regulatory certification.

- Do not use it for emergencies, diagnosis, treatment decisions, or real patient records.
- Do not upload real patient documents or personal health information.
- Keep `.env` and API keys out of GitHub.
- Nearby search results are third-party listings and are not verified by CarePath.
- Pharmacy links are shortcuts; they do not check live inventory or place orders.
- AI output is general information, not medical advice.

## Project structure

| File | Description |
| --- | --- |
| `server.py` | Local web server, SQLite setup, authentication, API routes, and optional Gemini integration |
| `index.html` | Main browser interface |
| `app.js` | Browser-side application logic |
| `styles.css` | Interface styling |
| `extract_document.m` | macOS document and OCR helper |
| `extract_pdf.m` | macOS PDF helper |
| `.env.example` | Optional local configuration template |
| `.gitignore` | Excludes local credentials, database files, and generated artifacts |
| `requirements.txt` | Notes that no third-party Python packages are required |
| `run-macos-linux.sh` | Starts the app on macOS/Linux |
| `run-windows.bat` | Starts the app on Windows |
| `carepath_hierarchy.*` | Project hierarchy diagram files |
| `carepath_project_hierarchy.*` | Detailed project hierarchy diagram files |

## Troubleshooting

### Port 8000 is already in use

Stop the other CarePath server or application using port 8000, then start CarePath again.

### Nearby search does not return results

Check that `MAPPLS_API_KEY` is set in `.env`, Nearby API access is enabled in your Mappls Console app, and the server was restarted after the key was added.

### Gemini features are unavailable

Check that `GEMINI_API_KEY` is set in `.env` and that the model configured in `GEMINI_MODEL` is available to your account. Restart the server after changing configuration.

### Scanned-document OCR is unavailable

Scanned-image/PDF OCR and DOC/RTF conversion rely on macOS tools. On Windows or Linux, use a text-based supported format or configure a cross-platform OCR service.
