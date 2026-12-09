# Motel Divine — Reception Companion App

Hands-free Electron desktop agent for Windows reception PCs. Opens once in the morning and listens to QRFlow's Socket.io server for:
- `guest:welcome-voice` → Speaks *"Welcome to Motel Divine, [Customer Name]"*
- `guest:print-slip` → Silently prints an 80mm ESC/POS thermal coupon slip with QR code and acknowledges `POST /api/logs/:id/ack`.

## Setup
1. Copy `.env.example` to `.env` and fill in `BACKEND_URL`, `BUSINESS_ID`, `RECEPTION_DESKTOP_KEY`, and `PRINTER_INTERFACE` (e.g., `tcp://192.168.1.100` for LAN or `//localhost/POS-80` for shared Windows USB printer).
2. Install & start:
   ```bash
   npm install
   npm start
   ```

## Run Automatically on Windows Startup
1. Create a file `start-reception-agent.bat` inside `desktop-reception-agent`:
   ```bat
   @echo off
   cd /d "D:\form to sheet\desktop-reception-agent"
   npm start
   ```
2. Press `Win + R`, type `shell:startup`, and press Enter.
3. Right-click `start-reception-agent.bat` → **Create shortcut**, and move the shortcut into the **Startup** folder.
4. *(Optional)* Use **Task Scheduler → Create Basic Task → At log on** to start minimized/automatically after Windows reboot.
