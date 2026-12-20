/**
 * @file CoreUtilsLib/src/utils/CellValueCoercion.js
 * @description Centralized Sheets-cell-value coercion (string -> number/boolean)
 * shared by libraries that read raw Sheets API values and need consistent
 * primitive normalization (e.g. SheetDBLib's TableService, GasDataImporter's
 * SourceStrategy). Ported 1:1 from the duplicated `_coerceValue` implementations.
 */
/**
 * Static utilities for normalizing raw Sheets API cell values into JS
 * primitives. Stateless, so all methods are static (matches the
 * `HtmlSanitizer`/`ValidationUtils` convention used elsewhere in this library).
 * @class
 */
export declare class CellValueCoercion {
    /**
     * Normalizes a raw Sheets API cell value into a JS primitive (number,
     * boolean) when possible, otherwise returns the original value unchanged.
     * @param {*} value Raw cell data.
     * @returns {*} Coerced primitive, or the original value if not coercible.
     */
    static coerceValue(value: unknown): unknown;
    /**
     * Parses a JSON cell. Blank/nullish cells (unset, or the '' a live Sheets
     * round-trip returns) yield `fallback`; malformed JSON still throws.
     * @param {*} raw Raw cell value (string, or an already-parsed value).
     * @param {*} fallback Value returned for a blank cell.
     * @returns {*} Parsed value, the non-string input unchanged, or `fallback`.
     */
    static parseJson<T>(raw: unknown, fallback: T): T;
    /**
     * Normalizes a raw cell value into text: nullish becomes '', everything
     * else is stringified.
     * @param {*} raw Raw cell data.
     * @returns {string} Cell text.
     */
    static toText(raw: unknown): string;
}
