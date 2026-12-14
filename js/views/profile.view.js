/**
 * @fileoverview Profile view: avatar, name, bio, email, live counts,
 * dynamically computed achievements, and profile editing modal.
 */

import { el, createIcon } from '../utils/dom.js';
import { formatDate } from '../utils/date.js';
import { validateImageFile, MAX_AVATAR_FILE_BYTES } from '../utils/validate.js';
import { getLanguage, t } from '../core/i18n.js';
import { subscribe } from '../core/store.js';
import { renderCurrentRoute } from '../core/router.js';
import { getProfileOverview, updateUserProfile } from '../services/profile.service.js';
import { logoutUser } from '../services/auth.service.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

/**
 * Opens the Edit Profile modal.
 * @param {Record<string, any>} user
 * @param {string | null} currentAvatarUrl
 * @param {() => void} onSaved
 */
function openEditProfileModal(user, currentAvatarUrl, onSaved) {
  let selectedAvatarFile = null;
  let previewUrl = null;
  let saving = false;

  const avatarInput = el('input', {
    id: 'profile-avatar-input',
    name: 'avatarFile',
    type: 'file',
    accept: 'image/jpeg,image/png,image/webp,image/gif,image/avif',
    className: 'sr-only',
    'aria-label': t('profile.fieldAvatar')
  });

  const avatarErr = el('span', { className: 'field-error', role: 'alert' });
  const previewBox = el('div', { className: 'profile-avatar' });

  const renderAvatarPreview = () => {
    const src = previewUrl || currentAvatarUrl;
    if (src) {
      previewBox.replaceChildren(el('img', { src, alt: user.name }));
    } else {
      previewBox.textContent = (user.name || 'M').trim()[0]?.toUpperCase() || 'M';
    }
  };
  renderAvatarPreview();

  avatarInput.addEventListener('change', () => {
    const file = avatarInput.files?.[0];
    if (!file) return;
    const check = validateImageFile(file, MAX_AVATAR_FILE_BYTES);
    if (!check.valid) {
      avatarErr.textContent = t(check.errorKey);
      return;
    }
    avatarErr.textContent = '';
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    selectedAvatarFile = file;
    previewUrl = URL.createObjectURL(file);
    renderAvatarPreview();
  });

  const nameInput = el('input', { id: 'prof-name', name: 'profName', type: 'text', className: 'input', maxlength: '80', value: user.name || '' });
  const nameErr = el('span', { className: 'field-error', role: 'alert' });

  const emailInput = el('input', { id: 'prof-email', name: 'profEmail', type: 'email', className: 'input', maxlength: '120', value: user.email || '' });
  const emailErr = el('span', { className: 'field-error', role: 'alert' });

  const bioInput = el('textarea', { id: 'prof-bio', name: 'profBio', className: 'textarea', rows: '3', maxlength: '400', placeholder: t('profile.fieldBioPlaceholder') });
  bioInput.value = user.bio || '';
  const bioErr = el('span', { className: 'field-error', role: 'alert' });

  const form = el(
    'form',
    { id: 'profile-edit-form', className: 'view-stack', novalidate: true },
    el(
      'div',
      { className: 'profile-identity' },
      previewBox,
      el(
        'div',
        { className: 'field-group' },
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: t('profile.fieldAvatar'),
          onClick: () => avatarInput.click()
        }),
        avatarInput,
        avatarErr
      )
    ),
    el('div', { className: 'field-group' }, el('label', { className: 'field-label', for: 'prof-name', text: t('auth.fieldName') }), nameInput, nameErr),
    el('div', { className: 'field-group' }, el('label', { className: 'field-label', for: 'prof-email', text: t('auth.fieldEmail') }), emailInput, emailErr),
    el('div', { className: 'field-group' }, el('label', { className: 'field-label', for: 'prof-bio', text: t('profile.fieldBio') }), bioInput, bioErr)
  );

  const cancelBtn = el('button', { type: 'button', className: 'btn btn-secondary', text: t('common.cancel'), onClick: closeModal });
  const saveBtn = el('button', { type: 'submit', form: 'profile-edit-form', className: 'btn btn-primary', text: t('profile.saveBtn') });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saving) return;

    nameErr.textContent = '';
    emailErr.textContent = '';
    bioErr.textContent = '';
    avatarErr.textContent = '';
    saving = true;
    saveBtn.disabled = true;

    try {
      await updateUserProfile(
        { name: nameInput.value, email: emailInput.value, bio: bioInput.value },
        selectedAvatarFile
      );
      showToast({ type: 'success', title: t('toast.profileUpdated') });
      closeModal();
      onSaved();
    } catch (err) {
      const errs = err?.validationErrors || {};
      if (errs.name) nameErr.textContent = t(errs.name);
      if (errs.email) emailErr.textContent = t(errs.email);
      if (errs.bio) bioErr.textContent = t(errs.bio);
      if (errs.avatar) avatarErr.textContent = t(errs.avatar);
    } finally {
      saving = false;
      saveBtn.disabled = false;
    }
  });

  openModal({
    title: t('profile.editBtn'),
    content: form,
    footer: [cancelBtn, saveBtn],
    onClose: () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    }
  });
}

/**
 * Renders the Profile view inside #view-container.
 * @param {{ container: HTMLElement }} ctx
 */
export async function renderProfileView({ container }) {
  const render = async () => {
    const lang = getLanguage();
    const { user, avatarUrl, totals, achievements } = await getProfileOverview(lang);
    if (!user) return;

    const avatarEl = el('div', { className: 'profile-avatar' });
    if (avatarUrl) {
      avatarEl.appendChild(el('img', { src: avatarUrl, alt: user.name }));
    } else {
      avatarEl.textContent = (user.name || 'M').trim()[0]?.toUpperCase() || 'M';
    }

    const heroCard = el(
      'section',
      { className: 'glass-card profile-hero' },
      el(
        'div',
        { className: 'profile-identity' },
        avatarEl,
        el(
          'div',
          { className: 'timeline-body' },
          el('h2', { className: 'view-heading', text: user.name }),
          el('span', { className: 'stat-note', text: `${user.email} · ${t('profile.memberSince', { date: formatDate(user.createdAt, lang) })}` }),
          el('p', { className: 'profile-bio', text: user.bio || t('profile.noBio') })
        )
      ),
      el(
        'div',
        { className: 'toolbar-actions-group' },
        el(
          'button',
          {
            type: 'button',
            id: 'edit-profile-btn',
            className: 'btn btn-primary',
            onClick: () => openEditProfileModal(user, avatarUrl, render)
          },
          createIcon('edit', 16),
          el('span', { text: t('profile.editBtn') })
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-secondary',
            onClick: () => {
              logoutUser();
              showToast({ type: 'info', title: t('toast.loggedOut') });
            }
          },
          createIcon('logOut', 16),
          el('span', { text: t('auth.logoutBtn') })
        )
      )
    );

    const countsGrid = el(
      'section',
      { className: 'stats-grid' },
      ...[
        { label: t('dashboard.countMemories'), value: totals.memories },
        { label: t('dashboard.countFavorites'), value: totals.favorites },
        { label: t('dashboard.countDiary'), value: totals.diary },
        { label: t('dashboard.countCategories'), value: totals.categories }
      ].map((c) =>
        el(
          'article',
          { className: 'glass-card stat-card' },
          el('span', { className: 'stat-label', text: c.label }),
          el('span', { className: 'stat-value', text: String(c.value) })
        )
      )
    );

    const achCards = achievements.map((ach) => {
      const pct = Math.round((ach.current / ach.target) * 100);
      return el(
        'article',
        { className: `glass-card achievement-card ${ach.unlocked ? '' : 'is-locked'}`.trim() },
        el(
          'div',
          { className: 'achievement-top' },
          el('span', { className: 'achievement-icon', text: ach.emoji }),
          el(
            'div',
            { className: 'timeline-body' },
            el('h4', { className: 'timeline-title', text: t(`ach.${ach.id}.title`) }),
            el('span', {
              className: `badge ${ach.unlocked ? 'badge-success' : 'badge-neutral'}`,
              text: t(ach.unlocked ? 'profile.unlocked' : 'profile.locked')
            })
          )
        ),
        el('p', { className: 'stat-note', text: t(`ach.${ach.id}.desc`) }),
        el(
          'div',
          { className: 'field-group' },
          el(
            'div',
            { className: 'meter-track', role: 'progressbar', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' },
            el('div', { className: 'meter-fill', style: { width: `${pct}%` } })
          ),
          el('span', { className: 'stat-note', text: `${ach.current} / ${ach.target}` })
        )
      );
    });

    const achievementsSection = el(
      'section',
      { className: 'view-stack' },
      el('h3', { className: 'section-title', text: t('profile.achievementsTitle') }),
      el('div', { className: 'achievements-grid' }, ...achCards)
    );

    container.replaceChildren(el('div', { className: 'view-stack' }, heroCard, countsGrid, achievementsSection));
  };

  await render();

  const unsubProf = subscribe('profile:changed', () => render());
  const unsubMem = subscribe('memories:changed', () => render());
  const unsubDiary = subscribe('diary:changed', () => render());
  const unsubPrefs = subscribe('preferences', () => renderCurrentRoute());

  return () => {
    unsubProf();
    unsubMem();
    unsubDiary();
    unsubPrefs();
  };
}
