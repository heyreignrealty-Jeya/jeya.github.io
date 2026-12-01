# Google Sheet payment sync

Apps Script that sends payments typed into a private Google Sheet to the Bedspace website's Firebase database every 5 minutes.

- `Code.gs` and `appsscript.json` go into the sheet's Extensions → Apps Script editor.
- Set `FIREBASE_PROJECT_ID` at the top of `Code.gs`.
- Full steps: open `GOOGLE-SHEET-GUIDE.html`.

The sheet itself stays private. Never commit payment data to this repository.
