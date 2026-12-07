import { loadConfig } from '../config';
import { syncDocumentEmbeddings } from '../rag/embeddings';
import { DocumentStore } from '../rag/ingestion';

async function main() {
  const args = new Set(process.argv.slice(2));
  const force = args.has('--force');
  const shouldEmbed = args.has('--embed');

  const config = loadConfig();
  const store = new DocumentStore(config);

  console.log('[Querya Ingest] Scanning knowledge base:', config.knowledgeBaseDir);
  const report = await store.ingestKnowledgeBase(force);

  console.log('\n[Querya Ingest] Local PDF Extraction & Chunking Report:');
  console.log(`- Documents processed: ${report.documentsProcessed}`);
  console.log(`- Documents unchanged (skipped): ${report.documentsSkippedUnchanged}`);
  console.log(`- Missing manifest files: ${report.missingManifestFiles.length}`);
  console.log(`- Unapproved PDFs skipped: ${report.unapprovedFilesSkipped.length}`);
  console.log(`- Total extracted pages: ${report.totalPages}`);
  console.log(`- Empty/unreadable pages: ${report.totalEmptyPages}`);
  console.log(`- Total generated chunks: ${report.totalChunks}\n`);

  for (const doc of report.documents) {
    console.log(
      `  * ${doc.name}: ${doc.pageCount} pages (${doc.emptyPageCount} empty), ${doc.chunkCount} chunks [${doc.status}]`
    );
    if (doc.warnings.length > 0) {
      for (const w of doc.warnings) {
        console.log(`      WARNING: ${w}`);
      }
    }
  }

  if (shouldEmbed) {
    console.log('\n[Querya Ingest] Syncing embeddings via Gemini API...');
    const embSummary = await syncDocumentEmbeddings(store, config);
    console.log(
      `[Querya Ingest] Embeddings synced: ${embSummary.newlyEmbedded} new, ${embSummary.cachedHits} cached, ${embSummary.apiRequestsMade} API requests, ${embSummary.retries} retries, ${embSummary.failures} failures (${embSummary.model}, dim=${embSummary.dimensions}).`
    );
  } else {
    console.log('\n[Querya Ingest] Offline mode complete (no Gemini API calls made).');
  }
}

main().catch((err) => {
  console.error('[Querya Ingest Error]', err instanceof Error ? err.message : err);
  process.exit(1);
});
