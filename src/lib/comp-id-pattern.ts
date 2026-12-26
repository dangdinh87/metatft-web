/**
 * What a comp id in a /comps/{id} address may look like, as regex source: one place for the router, the 404 fallback
 * and Choncc's links. "_" is part of it: ids made from a trait's API name keep it ("live-alistar19_uniquetrait-alistar",
 * Đồng Quê Aurora). Until 26/12/2026 each place had its own pattern without "_", so that comp's page was a 404, was
 * missing from the sitemap, and got no card in Choncc.
 */
export const COMP_ID_SOURCE = '[a-z0-9][a-z0-9_-]{0,80}';
