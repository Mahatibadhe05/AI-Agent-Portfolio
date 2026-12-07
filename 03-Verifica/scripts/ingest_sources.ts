import { knowledgeBase, DEFAULT_MANIFEST_PATH, DEFAULT_SOURCES_DIR } from '../server/knowledgeBase';

async function main() {
  const force = process.argv.includes('--force');
  const startMs = Date.now();
  const summary = await knowledgeBase.ingestDirectory(DEFAULT_SOURCES_DIR, {
    force,
    pruneMissing: true,
  });
  const manifest = knowledgeBase.writeSanitizedManifest(DEFAULT_MANIFEST_PATH);
  const elapsedMs = Date.now() - startMs;

  console.log(
    `Knowledge Base ingestion completed in ${elapsedMs}ms (FTS5: ${summary.fts5Enabled ? 'enabled' : 'fallback'})`
  );
  console.log(
    `Actions -> indexed: ${summary.indexed}, updated: ${summary.updated}, unchanged: ${summary.unchanged}, failed: ${summary.failed}, removed: ${summary.removed}`
  );
  console.log(
    `Totals  -> documents: ${summary.totalDocuments}, pages: ${summary.totalPages} (usable: ${summary.usablePages}, empty/unreadable: ${summary.emptyPages}), chunks: ${summary.totalChunks}`
  );
  console.log(`Sanitized manifest written (${manifest.documents.length} documents).`);

  for (const doc of summary.documents) {
    console.log(
      ` - [${doc.docId}] ${doc.title} | ${doc.publisher} | year=${doc.publicationYear ?? 'unknown'} | pages=${doc.pageCount} (usable=${doc.usablePages}, empty=${doc.emptyPages}) | chunks=${doc.chunkCount} | status=${doc.extractionStatus}`
    );
    if (doc.warnings.length > 0) {
      console.log(`   warnings: ${doc.warnings.join(' ')}`);
    }
  }
}

main().catch((err) => {
  console.error('Ingestion failed:', err);
  process.exit(1);
});
