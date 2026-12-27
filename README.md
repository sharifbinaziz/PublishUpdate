# BBF Supply Chain Management

Daily order software for **Bagdad Bread Factory**. It records showroom orders, prepares the factory list, prints showroom receipts and an A4 daily report.

## Features

- Orders for 6 showrooms, saved by date
- Receipt numbers for each showroom and date
- Factory production list and showroom receipts
- Dashboard and A4 report
- Product and price management with a password
- Automatic local backups
- Optional Google Drive backup and restore
- Automatic signed updates

## Install (Windows)

1. Download `BBFSupplyChainSetup.zip` from the **Releases** page.
2. Extract it and run `BBFSupplyChainSetup.exe`.
3. Open **BBF Supply Chain Management**. It checks for updates when it starts.

## Settings

Edit `config.txt` in the installation folder, then restart the software.

| Setting | Meaning |
|---|---|
| `PASSWORD` | Needed to change receipts and products, reset or restore |
| `SECOND_BACKUP` | Folder for a second backup copy |
| `NETWORK` | `yes` lets other devices on the same network use it |
| `GOOGLE_ID`, `GOOGLE_SECRET` | Google Desktop app keys for Google Sync |

## Data

Data is kept in `%USERPROFILE%\BagdadFactoryData`, separate from the program.

## Google Sync

1. Add the Google keys to `config.txt`.
2. Open **Dashboard → Google Sync** and sign in.
3. To move to a new main PC, use **Restore from Google** before entering any order.

## Publish an update

For the developer only. It needs the private signing key.

1. Run `Publish update.bat`.
2. Commit and push.

Never commit `config.txt`, database files, Google keys or the signing key.

---

Powered by Shadman · [sharifbinaziz.web.app](https://sharifbinaziz.web.app)

© 2026 Bagdad Bread Factory. All rights reserved.
