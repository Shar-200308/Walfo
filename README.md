# 🔐 Walfo — Secure Student Document Vault

Walfo is a full-stack web application that lets students **securely store, manage, and access academic documents** with **OTP-based email authentication** and **facial recognition** as an additional security layer. Documents are stored on **Cloudinary** and served through a responsive Angular frontend.

---

## 📋 Table of Contents

- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Prerequisites](#-prerequisites)
- [Getting Started](#-getting-started)
  - [Backend Setup](#1-backend-setup-django)
  - [Frontend Setup](#2-frontend-setup-angular)
- [Environment Variables](#-environment-variables)
- [API Endpoints](#-api-endpoints)
- [Authentication Flow](#-authentication-flow)
- [Deployment](#-deployment)
- [Contributing](#-contributing)
- [License](#-license)

---

## ✨ Features

| Category | Details |
|---|---|
| **Authentication** | Email + OTP verification with expiry & attempt lockout, password + face + OTP login |
| **Face Recognition** | Face descriptor matching for biometric login (Euclidean distance threshold: `0.60`, configurable) |
| **Anti-Spoofing** | Directional liveness challenge (LEFT / RIGHT / UP) and spoof attempt reporting |
| **Document Management** | Upload, view (PDF preview), paginated listing, and delete documents |
| **Cloud Storage** | All documents stored on Cloudinary (images & PDFs) |
| **Password Recovery** | Forgot password flow with OTP-secured reset and token revocation |
| **CGPA Calculator** | Built-in academic CGPA calculator tool |
| **Route Guards** | Token-validated route protection on all authenticated pages |
| **Rate Limiting** | API throttling — `30/min` (anonymous), `120/min` (authenticated), `10/min` (OTP) |
| **Resilience** | Automatic timeout, retry on cold-start/network drops, and clear error feedback |

---

## 🛠 Tech Stack

### Frontend (`Walfo-F-master`)
| Technology | Version |
|---|---|
| Angular | 22.3 |
| TypeScript | 6.0 |
| ng2-pdf-viewer | 11.1 |
| RxJS | 7.8 |

### Backend (`Walfo-B-master`)
| Technology | Version |
|---|---|
| Django | 6.1 |
| Django REST Framework | 3.18 |
| Cloudinary | 1.48 |
| **Database** | PostgreSQL (Neon) in production via `DATABASE_URL`; SQLite for local dev |
| **Deployment** | Gunicorn + WhiteNoise on Render |
| **Email** | Universal HTTP backend (Brevo / Resend) with SMTP fallback |
| **python-dotenv** | 1.2 |

---

## 📦 Prerequisites

- **Python** 3.10+
- **Node.js** 18+ & **npm** 9+
- **Angular CLI** 22 (`npm install -g @angular/cli`)
- A **PostgreSQL** database (e.g., [Neon](https://neon.tech/) free tier) for production persistence
- A **Cloudinary** account (free tier works)
- An email provider: **Brevo** or **Resend** API key (recommended for cloud hosts) or a **Gmail** account with an [App Password](https://support.google.com/accounts/answer/185833)

---

## 🚀 Getting Started

### 1. Backend Setup (Django)

```bash
# Navigate to the backend directory
cd Walfo-B-master

# Create and activate a virtual environment
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # macOS / Linux

# Install dependencies
pip install -r requirements.txt

# Configure environment variables (see section below)
# Edit the .env file with your credentials

# Run database migrations
python manage.py makemigrations
python manage.py migrate

# Create a superuser (optional)
python manage.py createsuperuser

# Start the development server
python manage.py runserver
```

The API will be available at **http://127.0.0.1:8000/**

### 2. Frontend Setup (Angular)

```bash
# Navigate to the frontend directory
cd Walfo-F-master

# Install dependencies
npm install

# Start the development server
ng serve
```

The app will be available at **http://localhost:4200/**

> **Note:** Make sure the `environment.ts` file points to your backend URL (default: `http://127.0.0.1:8000/`).

---

## 🔑 Environment Variables

Create or edit the `.env` file in `Walfo-B-master/`:

```env
# Django
SECRET_KEY=your-secret-key-here
DEBUG=True
ALLOWED_HOSTS=127.0.0.1,localhost

# Database (required in production for persistent accounts; falls back to SQLite locally)
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require

# OTP & Face Verification
OTP_EXPIRY_MINUTES=10
MAX_OTP_ATTEMPTS=5
FACE_MATCH_THRESHOLD=0.60

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Email — HTTP providers (recommended for Render / cloud hosts)
BREVO_API_KEY=your_brevo_api_key
BREVO_FROM_EMAIL=your-verified-sender@example.com
RESEND_API_KEY=your_resend_api_key
RESEND_FROM_EMAIL=Walfo <verified-sender@yourdomain.com>

# Email — SMTP fallback (local dev)
EMAIL_HOST_USER=your-email@gmail.com
EMAIL_HOST_PASSWORD=your-app-password
```

> ⚠️ **Never commit the `.env` file to version control.** It contains sensitive credentials.

---

## 🌐 API Endpoints

All endpoints are prefixed with `/user/`.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/user/create` | Register a new user (sends OTP to email) |
| `POST` | `/user/verify-otp` | Verify registration OTP |
| `POST` | `/user/login` | Login with email + password (sends OTP) |
| `POST` | `/user/login-verify` | Verify login OTP |
| `POST` | `/user/verify-credentials` | Validate email + password without login |
| `POST` | `/user/verify-face-otp` | Verify face descriptor and send OTP |
| `POST` | `/user/forgot-password` | Initiate password reset (sends OTP) |
| `POST` | `/user/reset-password` | Reset password with OTP |

### Documents (🔒 Authenticated)

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/user/upload-document` | Upload a document (Cloudinary) |
| `GET` | `/user/get-documents?page=1&page_size=20` | Get paginated document list |
| `DELETE` | `/user/delete-document/<id>` | Delete a document |

### Security (🔒 Authenticated)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/user/validate-token` | Validate auth token |
| `GET` | `/user/search-user` | Search user by ID |
| `POST` | `/user/update-face` | Update face descriptor |
| `POST` | `/user/report-spoof` | Report a spoofing attempt |

---

## 🔄 Authentication Flow

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Register   │────▶│  OTP Sent    │────▶│  Verify OTP  │
│  (email +    │     │  (via email) │     │  → Account   │
│   password)  │     │              │     │    Created   │
└──────────────┘     └──────────────┘     └──────────────┘

┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│    Login     │────▶│  OTP Sent    │────▶│  Verify OTP  │
│  (email +    │     │  (via email) │     │  → Token     │
│   password)  │     │              │     │    Issued    │
└──────────────┘     └──────────────┘     └──────────────┘

┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  Face Login  │────▶│ Face Match   │────▶│  OTP Verify  │
│  (capture    │     │ (descriptor  │     │  → Token     │
│   face)      │     │  comparison) │     │    Issued    │
└──────────────┘     └──────────────┘     └──────────────┘
```

---

## 🖥 Frontend Routes

| Route | Component | Auth Required |
|---|---|---|
| `/` | Home / Landing Page | ❌ |
| `/login` | Login Page | ❌ |
| `/signup` | Signup Page | ❌ |
| `/forgot-password` | Forgot Password | ❌ |
| `/dashboard` | User Dashboard | ✅ |
| `/mydocuments` | My Documents | ✅ |
| `/upload` | Upload Document | ✅ |
| `/calculator` | CGPA Calculator | ✅ |

---

## 🚢 Deployment

### Health Check
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Service health check (returns `status`, `database`, and `persistent` flags) |

### Frontend
- Configured via `netlify.toml` (base: `Walfo-F-master`, publish: `dist/walfo-f/browser`, Node `24`)
- Build for production: `npm run build`
- Deployed on **Netlify** — auto-deploys on push to `main`
- Update `environment.prod.ts` with your backend URL before building

### Backend
- Set `DEBUG=False`, a strong `SECRET_KEY`, and **`DATABASE_URL`** (Neon PostgreSQL) in Render environment variables
- Do **not** rely on SQLite in production — Render's filesystem is ephemeral and wipes local data on restart/redeploy
- Served via **Gunicorn** + **WhiteNoise** (`Procfile` / `build.sh`)
- Verify persistence at `GET /` — confirm `"database": "postgresql"` and `"persistent": true`

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Commit your changes (`git commit -m 'Add my feature'`)
4. Push to the branch (`git push origin feature/my-feature`)
5. Open a Pull Request

---

## 📄 License

This project is open source. Feel free to use and modify as needed.

---

<p align="center">
  Built with ❤️ using <strong>Angular 22</strong> & <strong>Django 6</strong>
</p>
