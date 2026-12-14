/**
 * @fileoverview Safe rich-text editor component with formatting toolbar,
 * sanitized paste handling, and live character counting.
 */

import { el, createIcon } from '../utils/dom.js';
import { sanitizeRichHtml, renderSanitizedRichHtml } from '../utils/sanitize.js';
import { t } from '../core/i18n.js';

/**
 * Builds an accessible rich-text editor element and controller API.
 * @param {Object} [options]
 * @param {string} [options.id='diary-rich-editor']
 * @param {string} [options.initialHtml='']
 * @param {string} [options.placeholder='']
 * @param {number} [options.maxChars=10000]
 * @param {(stats: { html: string, plainText: string, charCount: number }) => void} [options.onChange]
 */
export function createRichEditor({
  id = 'diary-rich-editor',
  initialHtml = '',
  placeholder = '',
  maxChars = 10000,
  onChange
} = {}) {
  const surface = el('div', {
    id,
    className: 'rich-editor-surface',
    contenteditable: 'true',
    role: 'textbox',
    'aria-multiline': 'true',
    'aria-labelledby': 'diary-content-label',
    'aria-invalid': 'false',
    dataset: { placeholder: placeholder || t('diary.editorPlaceholder') }
  });

  if (initialHtml) {
    renderSanitizedRichHtml(surface, initialHtml);
  }

  const counterEl = el('span', {
    className: 'rich-editor-counter',
    text: t('diary.charCounter', { count: 0 })
  });

  const emitChange = () => {
    // Reading surface.innerHTML only passes into sanitizeRichHtml() which uses DOMParser allowlist.
    const { html, plainText } = sanitizeRichHtml(surface.innerHTML);
    const charCount = plainText.length;
    counterEl.textContent = t('diary.charCounter', { count: charCount });
    counterEl.classList.toggle('is-over-limit', charCount > maxChars);

    if (typeof onChange === 'function') {
      onChange({ html, plainText, charCount });
    }
  };

  const execFormat = (command, value = null) => {
    surface.focus();
    try {
      document.execCommand(command, false, value);
    } catch {
      // Ignore unsupported browser commands
    }
    emitChange();
  };

  // Sanitize pasted content to plain text so no unsafe HTML/scripts enter the editor
  surface.addEventListener('paste', (e) => {
    e.preventDefault();
    const plain = e.clipboardData?.getData('text/plain') || '';
    if (document.queryCommandSupported?.('insertText')) {
      document.execCommand('insertText', false, plain);
    } else {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(document.createTextNode(plain));
      }
    }
    emitChange();
  });

  surface.addEventListener('input', emitChange);

  const toolbarButtons = [
    { label: 'Bold', text: 'B', cmd: 'bold', className: 'font-bold' },
    { label: 'Italic', text: 'I', cmd: 'italic', className: 'font-italic' },
    { label: 'Underline', text: 'U', cmd: 'underline', className: 'font-underline' },
    { label: 'Heading', text: 'H3', cmd: 'formatBlock', val: '<h3>' },
    { label: 'Bullet List', icon: 'listUl', cmd: 'insertUnorderedList' },
    { label: 'Numbered List', icon: 'listOl', cmd: 'insertOrderedList' },
    { label: 'Quote', icon: 'quote', cmd: 'formatBlock', val: '<blockquote>' },
    { label: 'Clear Formatting', icon: 'reset', cmd: 'removeFormat' }
  ];

  const toolbar = el(
    'div',
    { className: 'rich-editor-toolbar', role: 'toolbar', 'aria-label': 'Text formatting' },
    ...toolbarButtons.map((btn) =>
      el(
        'button',
        {
          type: 'button',
          className: `btn btn-ghost rich-tool-btn ${btn.className || ''}`.trim(),
          title: btn.label,
          'aria-label': btn.label,
          onMouseDown: (e) => {
            // Preserve current editor selection on toolbar click
            e.preventDefault();
          },
          onClick: () => execFormat(btn.cmd, btn.val || null)
        },
        btn.icon ? createIcon(btn.icon, 16) : el('span', { text: btn.text })
      )
    )
  );

  const wrapper = el(
    'div',
    { className: 'rich-editor-shell' },
    toolbar,
    surface,
    el('div', { className: 'rich-editor-footer' }, counterEl)
  );

  emitChange();

  return {
    element: wrapper,
    surface,
    getValue() {
      const { html, plainText } = sanitizeRichHtml(surface.innerHTML);
      return { html, plainText, charCount: plainText.length };
    },
    setInvalid(invalid) {
      surface.setAttribute('aria-invalid', invalid ? 'true' : 'false');
      wrapper.classList.toggle('is-invalid', Boolean(invalid));
    },
    focus() {
      surface.focus();
    }
  };
}
