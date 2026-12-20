/**
 * @function splitCsvList
 * @description Splits a comma-separated string into trimmed, non-empty entries.
 * @param {string} raw - Raw CSV string (entries may have surrounding whitespace;
 *   empty entries, e.g. from a trailing/doubled comma, are dropped).
 * @returns {string[]} Trimmed, non-empty entries in original order.
 */
export declare function splitCsvList(raw: string): string[];
