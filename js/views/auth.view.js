/**
 * @fileoverview Local demo Auth view: Login, Register, Forgot Password, and Signed-In summary.
 * Explicitly labeled as local-demo-only (Web Crypto SHA-256) and not production security.
 */

import { el, createIcon } from '../utils/dom.js';
import { t } from '../core/i18n.js';
import { getState, subscribe } from '../core/store.js';
import { navigate, renderCurrentRoute } from '../core/router.js';
import {
  SECURITY_QUESTIONS,
  registerUser,
  loginUser,
  getSecurityQuestionForEmail,
  resetPassword,
  logoutUser
} from '../services/auth.service.js';
import { showToast } from '../components/toast.js';

/**
 * Helper to construct a labeled form field with inline error element.
 */
function buildField(id, label, inputEl) {
  const err = el('span', { id: `${id}-err`, className: 'field-error', role: 'alert' });
  inputEl.id = id;
  inputEl.name = id;
  inputEl.setAttribute('aria-describedby', `${id}-err`);
  return {
    group: el(
      'div',
      { className: 'field-group' },
      el('label', { className: 'field-label', for: id, text: label }),
      inputEl,
      err
    ),
    input: inputEl,
    err
  };
}

/**
 * Renders the Auth view inside #view-container.
 * @param {{ subPath?: string, container: HTMLElement }} ctx
 */
export async function renderAuthView({ subPath = '', container }) {
  let mode = ['login', 'register', 'forgot'].includes(subPath) ? subPath : 'login';

  const render = () => {
    const currentUser = getState().currentUser;

    const demoNotice = el(
      'div',
      { className: 'notice-banner', role: 'note' },
      createIcon('shield', 20),
      el(
        'div',
        null,
        el('strong', { text: t('auth.demoNoticeTitle') }),
        el('p', { style: { marginTop: '0.2rem' }, text: t('auth.demoNoticeBody') })
      )
    );

    if (currentUser) {
      const card = el(
        'section',
        { className: 'glass-card view-stack' },
        el(
          'div',
          { className: 'view-header-copy' },
          el('h2', { className: 'view-heading', text: t('auth.signedInAs', { name: currentUser.name }) }),
          el('p', { className: 'view-subheading', text: `${currentUser.email} · ${t('auth.signedInSub')}` })
        ),
        el(
          'div',
          { className: 'topbar-actions' },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary',
              onClick: () => navigate('profile')
            },
            createIcon('profile', 16),
            el('span', { text: t('nav.profile') })
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-secondary',
              onClick: () => navigate('settings')
            },
            createIcon('settings', 16),
            el('span', { text: t('nav.settings') })
          ),
          el(
            'button',
            {
              type: 'button',
              id: 'auth-logout-btn',
              className: 'btn btn-danger',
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

      container.replaceChildren(el('div', { className: 'auth-wrapper' }, demoNotice, card));
      return;
    }

    const tabs = el(
      'div',
      { className: 'auth-tabs', role: 'tablist' },
      ...[
        { id: 'login', label: t('auth.loginTab') },
        { id: 'register', label: t('auth.registerTab') },
        { id: 'forgot', label: t('auth.forgotTab') }
      ].map((tab) =>
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(mode === tab.id),
          className: `auth-tab-btn ${mode === tab.id ? 'is-active' : ''}`.trim(),
          text: tab.label,
          onClick: () => {
            mode = tab.id;
            render();
          }
        })
      )
    );

    const formCard = el('section', { className: 'glass-card view-stack' });

    if (mode === 'login') {
      const emailF = buildField('auth-login-email', t('auth.fieldEmail'), el('input', { type: 'email', className: 'input', autocomplete: 'email' }));
      const passF = buildField('auth-login-pass', t('auth.fieldPassword'), el('input', { type: 'password', className: 'input', autocomplete: 'current-password' }));

      const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary', text: t('auth.loginBtn') });
      const form = el('form', { className: 'view-stack', novalidate: true }, emailF.group, passF.group, submitBtn);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        emailF.err.textContent = '';
        passF.err.textContent = '';
        emailF.input.setAttribute('aria-invalid', 'false');
        passF.input.setAttribute('aria-invalid', 'false');
        submitBtn.disabled = true;

        try {
          const user = await loginUser({ email: emailF.input.value, password: passF.input.value });
          showToast({ type: 'success', title: t('toast.authWelcome', { name: user.name }) });
          navigate('dashboard');
        } catch (err) {
          const errs = err?.validationErrors || {};
          if (errs.email) {
            emailF.err.textContent = t(errs.email);
            emailF.input.setAttribute('aria-invalid', 'true');
          }
          if (errs.password) {
            passF.err.textContent = t(errs.password);
            passF.input.setAttribute('aria-invalid', 'true');
          }
        } finally {
          submitBtn.disabled = false;
        }
      });

      formCard.append(form);
    } else if (mode === 'register') {
      const nameF = buildField('auth-reg-name', t('auth.fieldName'), el('input', { type: 'text', className: 'input', maxlength: '80', autocomplete: 'name' }));
      const emailF = buildField('auth-reg-email', t('auth.fieldEmail'), el('input', { type: 'email', className: 'input', autocomplete: 'email' }));
      const passF = buildField('auth-reg-pass', t('auth.fieldPassword'), el('input', { type: 'password', className: 'input', autocomplete: 'new-password' }));
      const confirmF = buildField('auth-reg-confirm', t('auth.fieldConfirmPassword'), el('input', { type: 'password', className: 'input', autocomplete: 'new-password' }));

      const questionSelect = el(
        'select',
        { className: 'select' },
        ...SECURITY_QUESTIONS.map((q) => el('option', { value: q, text: q }))
      );
      const qF = buildField('auth-reg-question', t('auth.fieldSecurityQuestion'), questionSelect);
      const ansF = buildField('auth-reg-answer', t('auth.fieldSecurityAnswer'), el('input', { type: 'text', className: 'input', maxlength: '120' }));

      const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary', text: t('auth.registerBtn') });
      const form = el(
        'form',
        { className: 'view-stack', novalidate: true },
        nameF.group,
        emailF.group,
        el('div', { className: 'form-grid-2' }, passF.group, confirmF.group),
        qF.group,
        ansF.group,
        submitBtn
      );

      const map = {
        name: nameF,
        email: emailF,
        password: passF,
        confirmPassword: confirmF,
        securityQuestion: qF,
        securityAnswer: ansF
      };

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        for (const f of Object.values(map)) {
          f.err.textContent = '';
          f.input.setAttribute('aria-invalid', 'false');
        }
        submitBtn.disabled = true;

        try {
          const user = await registerUser({
            name: nameF.input.value,
            email: emailF.input.value,
            password: passF.input.value,
            confirmPassword: confirmF.input.value,
            securityQuestion: qF.input.value,
            securityAnswer: ansF.input.value
          });
          showToast({ type: 'success', title: t('toast.authWelcome', { name: user.name }) });
          navigate('dashboard');
        } catch (err) {
          const errs = err?.validationErrors || {};
          for (const [k, msgKey] of Object.entries(errs)) {
            if (map[k]) {
              map[k].err.textContent = t(msgKey);
              map[k].input.setAttribute('aria-invalid', 'true');
            }
          }
        } finally {
          submitBtn.disabled = false;
        }
      });

      formCard.append(form);
    } else {
      const emailF = buildField('auth-forgot-email', t('auth.fieldEmail'), el('input', { type: 'email', className: 'input', autocomplete: 'email' }));
      const questionBox = el('div', { className: 'notice-banner notice-banner-info', hidden: true });
      const ansF = buildField('auth-forgot-answer', t('auth.fieldSecurityAnswer'), el('input', { type: 'text', className: 'input', maxlength: '120' }));
      const newPassF = buildField('auth-forgot-newpass', t('auth.fieldNewPassword'), el('input', { type: 'password', className: 'input', autocomplete: 'new-password' }));
      const confirmF = buildField('auth-forgot-confirm', t('auth.fieldConfirmPassword'), el('input', { type: 'password', className: 'input', autocomplete: 'new-password' }));

      const loadQuestionBtn = el('button', {
        type: 'button',
        className: 'btn btn-secondary',
        text: t('auth.findQuestion'),
        onClick: async () => {
          emailF.err.textContent = '';
          const q = await getSecurityQuestionForEmail(emailF.input.value);
          if (!q) {
            questionBox.hidden = true;
            emailF.err.textContent = t('validation.accountNotFound');
            emailF.input.setAttribute('aria-invalid', 'true');
            return;
          }
          emailF.input.setAttribute('aria-invalid', 'false');
          questionBox.textContent = q;
          questionBox.hidden = false;
        }
      });

      const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary', text: t('auth.resetBtn') });

      const form = el(
        'form',
        { className: 'view-stack', novalidate: true },
        emailF.group,
        loadQuestionBtn,
        questionBox,
        ansF.group,
        el('div', { className: 'form-grid-2' }, newPassF.group, confirmF.group),
        submitBtn
      );

      const map = {
        email: emailF,
        securityAnswer: ansF,
        newPassword: newPassF,
        confirmPassword: confirmF
      };

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        for (const f of Object.values(map)) {
          f.err.textContent = '';
          f.input.setAttribute('aria-invalid', 'false');
        }
        submitBtn.disabled = true;

        try {
          await resetPassword({
            email: emailF.input.value,
            securityAnswer: ansF.input.value,
            newPassword: newPassF.input.value,
            confirmPassword: confirmF.input.value
          });
          showToast({ type: 'success', title: t('toast.passwordReset') });
          mode = 'login';
          render();
        } catch (err) {
          const errs = err?.validationErrors || {};
          for (const [k, msgKey] of Object.entries(errs)) {
            if (map[k]) {
              map[k].err.textContent = t(msgKey);
              map[k].input.setAttribute('aria-invalid', 'true');
            }
          }
        } finally {
          submitBtn.disabled = false;
        }
      });

      formCard.append(form);
    }

    container.replaceChildren(el('div', { className: 'auth-wrapper' }, demoNotice, tabs, formCard));
  };

  render();

  const unsubAuth = subscribe('auth:changed', () => render());
  const unsubPrefs = subscribe('preferences', () => renderCurrentRoute());

  return () => {
    unsubAuth();
    unsubPrefs();
  };
}
