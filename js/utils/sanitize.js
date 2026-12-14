/**
 * @fileoverview Sanitization utilities for MomentCapture.
 * Enforces strict input cleaning and safe rich-text rendering without raw innerHTML.
 */

const ALLOWED_RICH_TAGS = new Set([
  'P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'H3'
]);

const TAG_NORMALIZATION = {
  B: 'strong',
  I: 'em'
};

/**
 * Normalizes and trims plain text input, stripping null bytes and control characters.
 * @param {unknown} value
 * @param {number} [maxLength=2000]
 * @returns {string}
 */
export function sanitizeText(value, maxLength = 2000) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\u0000/g, '')
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Cleans and normalizes a tag string.
 * @param {string} tag
 * @returns {string}
 */
export function sanitizeTag(tag) {
  return sanitizeText(tag, 32)
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097F\-_\s]/gi, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Recursively converts an untrusted DOM node into a safe allowlisted node tree.
 * Strips all attributes, scripts, event handlers, and disallowed elements.
 * @param {Node} sourceNode
 * @param {Document} doc
 * @returns {Node | null}
 */
function cloneSafeNode(sourceNode, doc) {
  if (sourceNode.nodeType === Node.TEXT_NODE) {
    return doc.createTextNode(sourceNode.textContent || '');
  }

  if (sourceNode.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const upperTag = sourceNode.tagName.toUpperCase();
  if (upperTag === 'SCRIPT' || upperTag === 'STYLE' || upperTag === 'IFRAME' || upperTag === 'OBJECT') {
    return null;
  }

  if (!ALLOWED_RICH_TAGS.has(upperTag)) {
    const fragment = doc.createDocumentFragment();
    for (const child of sourceNode.childNodes) {
      const safeChild = cloneSafeNode(child, doc);
      if (safeChild) fragment.appendChild(safeChild);
    }
    return fragment;
  }

  const normalizedTag = TAG_NORMALIZATION[upperTag] || upperTag.toLowerCase();
  const safeEl = doc.createElement(normalizedTag);

  if (normalizedTag !== 'br') {
    for (const child of sourceNode.childNodes) {
      const safeChild = cloneSafeNode(child, doc);
      if (safeChild) safeEl.appendChild(safeChild);
    }
  }

  return safeEl;
}

/**
 * Sanitizes rich HTML string into a clean allowlisted HTML string and plain text extract.
 * @param {string} rawHtml
 * @returns {{ html: string, plainText: string }}
 */
export function sanitizeRichHtml(rawHtml) {
  const input = typeof rawHtml === 'string' ? rawHtml : '';
  const parser = new DOMParser();
  const parsed = parser.parseFromString(input, 'text/html');
  const container = document.createElement('div');

  for (const child of parsed.body.childNodes) {
    const safeNode = cloneSafeNode(child, document);
    if (safeNode) container.appendChild(safeNode);
  }

  const plainText = (container.textContent || '').replace(/\s+/g, ' ').trim();
  return {
    html: container.innerHTML,
    plainText
  };
}

/**
 * Safely renders sanitized rich-text HTML into a target DOM container using DOMParser.
 * Never injects raw untrusted HTML directly into the active document.
 * @param {HTMLElement} target
 * @param {string} htmlString
 */
export function renderSanitizedRichHtml(target, htmlString) {
  target.replaceChildren();
  const { html } = sanitizeRichHtml(htmlString);
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  const fragment = document.createDocumentFragment();
  for (const child of parsed.body.childNodes) {
    const safeNode = cloneSafeNode(child, document);
    if (safeNode) fragment.appendChild(safeNode);
  }
  target.appendChild(fragment);
}
