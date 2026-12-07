# Knowledge Base PDFs

Official KJSIEIT institutional PDFs are excluded from public Git tracking via `.gitignore` (`knowledge_base/*.pdf`) pending institutional redistribution confirmation.

To run Querya locally, place the 8 official college PDFs listed in the root [`README.md`](../README.md#6-current-knowledge-base-statistics--document-manifest) inside this folder, then run:

```powershell
npm run ingest
npm run ingest -- --embed
```
