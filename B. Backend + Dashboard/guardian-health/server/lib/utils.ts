/**
 * Deterministically derives an 8-digit Karmyogi ID from a badge ID.
 *
 * Hashes the *entire* badge ID string (not just its digits) so that badge IDs
 * sharing a numeric suffix under a different prefix — e.g. "RA-0001" vs
 * "DA-0001" vs "SD-M-001" — never collide. An earlier version stripped
 * non-digit characters first, which made every "*-0001"-style badge ID hash
 * to the same value and violate the users_karmyogi_id_unique constraint the
 * moment more than one such account was seeded.
 */
export function generateKarmyogiId(badgeId: string): string {
    let hash = 0;
    for (let i = 0; i < badgeId.length; i++) {
        hash = (Math.imul(31, hash) + badgeId.charCodeAt(i)) | 0;
    }
    const suffix = String(Math.abs(hash) % 1_000_000).padStart(6, "0");
    return `88${suffix}`;
}
