# Bedspace Manager

Bedspace management web app for 17 rooms × 4 beds: tenants, billing (per-tenant rent, fixed water, proration, late penalties), payments, move-out settlement, calendar and email reminders, maintenance, and monthly / quarterly / yearly / owner reports.

- Hosted with GitHub Pages (Settings → Pages → Deploy from branch `main`, folder `/`).
- Data: without setup, records are saved on each device only. To sync across phones with a login, fill in `config.js` with your Firebase web config and publish `firestore.rules` in Firebase. See SETUP-GUIDE.html.
- **Never upload backup files (.json) to this repository.** They contain tenants' personal details, and this repository is public.
