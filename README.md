# Akash WhatsApp AI Assistant

A production-ready personal WhatsApp AI assistant built with Node.js, Express, MongoDB, `whatsapp-web.js`, and Google Gemini. The bot listens to direct personal chats and responds on behalf of Akash in a friendly, casual Hinglish style, while strictly adhering to safety filters and mandatory disclosure rules.

---

## Features

- **Automated Personal Responder**: Automatically replies to direct 1-to-1 personal messages.
- **Mandatory Disclosure**: Prefixes every response with `"This is an automated assistant responding on Akash's behalf."` to ensure transparency.
- **AI Personality Engine**: Leverages Google Gemini using a custom style system loaded from database examples to respond in conversational Hinglish.
- **Strict Safety Filtering**: Ignores groups, status updates, broadcast lists, communities, and channels.
- **Anti-Spam & Cooldown System**: Employs a 15-second per-contact rate limiter to prevent infinite reply loops.
- **Web Admin Dashboard**:
  - Live WhatsApp QR code scanning display.
  - Active connection status checks.
  - Real-time message statistics and count summaries.
  - Interactive training style datasets manager.
  - Phone numbers blacklist control.
  - Read-only historical log of processed incoming messages and responses.
- **Production Deployment Ready**: Packed with PM2 configurations, Ubuntu installation walkthroughs, and multi-container Docker compose.

---

## Folder Structure

```text
akash-whatsapp-ai/
├── src/
│   ├── ai/
│   │   └── gemini.js            # Gemini API integration service
│   ├── dashboard/
│   │   └── public/              # Dashboard SPA Frontend (HTML, CSS, JS)
│   ├── middleware/
│   │   └── auth.js              # Basic auth validation middleware
│   ├── models/
│   │   ├── chatLog.js           # Conversation logs schema
│   │   ├── setting.js           # Settings and blacklist schema
│   │   └── styleExample.js      # Hinglish style models schema
│   ├── routes/
│   │   └── api.js               # REST APIs for dashboard
│   ├── services/
│   │   ├── db.js                # MongoDB lifecycle client connection
│   │   ├── blacklistService.js  # Toggles, settings and blocks business layer
│   │   ├── statsService.js      # Aggregation metrics business layer
│   │   └── styleService.js      # Style training and seeding business layer
│   ├── whatsapp/
│   │   └── client.js            # whatsapp-web.js automator client
│   ├── utils/
│   │   └── logger.js            # Winston console/file logging utility
│   └── server.js                # Express app entrypoint
├── prompts/
│   └── system_prompt.txt        # Gemini System instructions template
├── training-data/
│   └── seed.json                # Seed style training instances
├── logs/                        # Error & application file logs
├── .env                         # Local environment variables configuration
├── Dockerfile                   # Docker specifications
├── docker-compose.yml           # Multicontainer orchestration configuration
├── pm2.config.js                # PM2 deployment settings
└── README.md                    # System documentation
```

---

## Architecture Diagram

```mermaid
graph TD
    subgraph WhatsApp Environment
        WA[WhatsApp App/Web] <-->|QR Code & WebSockets| WWJ[whatsapp-web.js Client]
    end

    subgraph Node.js Backend Server
        WWJ -->|Incoming Message Event| WAB[WhatsApp Listener]
        WAB -->|Filter Checks & Message Handling| AM[Assistant Manager]
        AM -->|Check Blacklist / Enabled Status| DB[(MongoDB)]
        AM -->|Fetch Style Examples| AI[AI personality / Gemini Service]
        AI -->|Generate Reply| GEMINI[Google Gemini API]
        GEMINI -->|Response with Disclosure| AM
        AM -->|Send Response| WWJ
        AM -->|Log Transaction| DB
        
        DashboardServer[Express App / Router] -->|API Routes| DB
        DashboardServer -->|Get WA Client Connection Status & QR Code| WWJ
    end

    subgraph Admin Dashboard Frontend
        DF[HTML5/CSS3/Vanilla JS UI] <-->|REST APIs & Server-Sent Events| DashboardServer
    end
```

---

## Setup & Local Installation

### Prerequisites
- Node.js (v18+)
- MongoDB running locally (default: `mongodb://localhost:27017`)
- A Google Gemini API Key. Get one at [Google AI Studio](https://aistudio.google.com/).

### Installation Steps

1. **Clone the repository** and navigate to the root directory.
2. **Install dependencies**:
   ```bash
   npm install
   ```
3. **Configure Environment Variables**:
   Create a `.env` file in the root directory:
   ```env
   PORT=3000
   MONGO_URI=mongodb://localhost:27017/akash_whatsapp_ai
   GEMINI_API_KEY=your_gemini_api_key_here
   MODEL_NAME=gemini-2.5-flash
   ADMIN_USER=admin
   ADMIN_PASS=akash-admin-2026
   ```
4. **Run the App in Development**:
   ```bash
   npm start
   ```
   *If a start script is not mapped in package.json, run: `node src/server.js`*

---

## Dashboard Access
Open your web browser and navigate to `http://localhost:3000`. 
Log in using the basic auth credentials defined in your `.env` (default: `admin` / `akash-admin-2026`).

---

## Docker Deployment (Recommended)

Docker isolates chromium libraries inside the container so you don't have to install dependencies on the host system.

1. Ensure Docker and Docker Compose are installed.
2. Configure `.env` with your `GEMINI_API_KEY` and other parameters.
3. Run the following command:
   ```bash
   docker-compose up -d --build
   ```
4. Check running logs:
   ```bash
   docker-compose logs -f app
   ```

---

## Manual Ubuntu & PM2 Deployment

If you are deploying directly on an Ubuntu server (VPS) without Docker:

### 1. Install Node.js, MongoDB & PM2
```bash
# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PM2
sudo npm install -g pm2

# Install MongoDB
sudo apt-get install -y mongodb
sudo systemctl enable mongodb
sudo systemctl start mongodb
```

### 2. Install Puppeteer dependencies
`whatsapp-web.js` requires Chromium dependencies on Ubuntu:
```bash
sudo apt-get update
sudo apt-get install -y gconf-service libasound2 libatk1.0-0 libc6 libcairo2 libcups2 libdbus-1-3 libexpat1 libfontconfig1 libgcc1 libgconf-2-4 libgdk-pixbuf2.0-0 libglib2.0-0 libgtk-3-0 libnspr4 libpango-1.0-0 libpangocairo-1.0-0 libstdc++6 libx11-6 libx11-xcb1 libxcb1 libxcomposite1 libcursor1 libxdamage1 libxext6 libxfixes3 libxi6 libxrandr2 libxrender1 libxss1 libxtst6 ca-certificates fonts-liberation libappindicator1 libnss3 lsb-release xdg-utils wget
```

### 3. Launch App with PM2
```bash
pm2 start pm2.config.js --env production
```
To enable PM2 to restart the service on system reboots:
```bash
pm2 startup
pm2 save
```

---

## Safety & Rate Limiting Rules

1. **Groups & Broadcast Protection**: The application performs explicit matching on message properties:
   - Evaluates `msg.from.endsWith('@g.us')` to bypass group messages immediately.
   - Evaluates JID suffixes to skip newsletters, status updates, and broadcast lists.
2. **Contact Block Check**: Calls `msg.getContact()` and validates `contact.isBlocked`.
3. **Blacklist Table**: Admins can block specific phone numbers directly from the dashboard to bypass automated responses entirely.
4. **Anti-Spam Cooldown**: Ensures a minimum 15-second gap between responding to messages from the same sender, eliminating potential bot feedback loops.
5. **Enforced Disclosure**: Prepend check verifies that every response generated by the system begins with `"This is an automated assistant responding on Akash's behalf."`
