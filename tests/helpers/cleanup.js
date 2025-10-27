// tests/helpers/cleanup.js

/**
 * Verwijder test-assets (en optioneel listings) op basis van unieke symbol-patterns.
 *
 * @param {import('../../src/db/db.js').default} db - jouw db pool/adapter met .query(sql, params)
 * @param {Object} [opts]
 * @param {string[]} [opts.patterns] - LIKE-patterns voor unique_symbol
 * @param {string} [opts.schema] - DB schema (default: 'public')
 * @param {boolean} [opts.tryDeleteListings] - eerst listings wegdoen (als die tabel bestaat)
 */
export async function cleanupTestAssets(
    db,
    { patterns = ["TEST-%", "TEST-USYM-%"], schema = "public", tryDeleteListings = true } = {}
) {
    if (!Array.isArray(patterns) || patterns.length === 0) return;

    // WHERE unique_symbol LIKE $1 OR ... opbouwen
    const where = patterns.map((_, i) => `unique_symbol LIKE $${i + 1}`).join(" OR ");

    // Als je een listings-tabel hebt met FK naar assets, eerst die records verwijderen
    if (tryDeleteListings) {
        try {
            await db.query(
                `
        DELETE FROM ${schema}.listings
        WHERE asset_id IN (
          SELECT id FROM ${schema}.assets WHERE ${where}
        )
      `,
                patterns
            );
        } catch {
            // negeer als listings-tabel niet bestaat of geen FK—cleanup moet niet falen
        }
    }

    // Verwijder de assets zelf
    await db.query(
        `DELETE FROM ${schema}.assets WHERE ${where}`,
        patterns
    );
}
