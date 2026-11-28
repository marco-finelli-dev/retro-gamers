type Turnstile = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
  getResponse: (id: string) => string;
};
declare global { interface Window { turnstile?: Turnstile } }
let loading: Promise<Turnstile> | undefined;
const widgets = new WeakMap<HTMLElement, string>();
const initialized = new WeakSet<HTMLElement>();

function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loading) return loading;
  loading = new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    const timer = window.setTimeout(() => fail(), 15000);
    const fail = () => {
      clearTimeout(timer); script.remove(); loading = undefined;
      reject(new Error('captcha_unavailable'));
    };
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile); else fail();
    };
    document.head.append(script);
  });
  return loading;
}

export function getAuthCaptchaToken(form: Element | null): string | undefined {
  const root = form?.querySelector<HTMLElement>('[data-auth-captcha]');
  if (!root) return undefined;
  const id = widgets.get(root);
  const token = id === undefined ? '' : window.turnstile?.getResponse(id);
  if (!token || root.dataset.valid !== 'true') {
    root.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    throw new Error(root.dataset.language === 'en'
      ? 'Complete the security check before continuing.'
      : 'Completa la verifica di sicurezza prima di continuare.');
  }
  return token;
}

export function resetAuthCaptcha(form: Element | null) {
  const root = form?.querySelector<HTMLElement>('[data-auth-captcha]');
  if (root) root.dispatchEvent(new Event('captcha:reset'));
}

export function mountAuthCaptchas() {
  document.querySelectorAll<HTMLElement>('[data-auth-captcha]').forEach(root => {
    if (initialized.has(root)) return;
    initialized.add(root);
    const english = root.dataset.language === 'en';
    const status = root.querySelector<HTMLElement>('[data-captcha-status]')!;
    const retry = root.querySelector<HTMLButtonElement>('[data-captcha-retry]')!;
    const host = root.querySelector<HTMLElement>('[data-captcha-widget]')!;
    let mounting = false;
    const pending = () => {
      root.dataset.valid = 'false';
      status.textContent = english ? 'Complete the security check.' : 'Completa la verifica di sicurezza.';
    };
    const failure = () => {
      root.dataset.valid = 'false'; retry.hidden = false;
      status.textContent = english
        ? 'Security check unavailable. Retry or check your connection.'
        : 'Verifica di sicurezza non disponibile. Riprova o controlla la connessione.';
      return true;
    };
    const mount = async () => {
      if (mounting) return;
      mounting = true; pending(); retry.hidden = true;
      try {
        const api = await loadTurnstile();
        if (!root.isConnected) return;
        const old = widgets.get(root);
        if (old !== undefined) { api.reset(old); return; }
        const id = api.render(host, {
          sitekey: root.dataset.sitekey,
          theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
          language: root.dataset.language,
          size: 'flexible', 'response-field': false,
          callback: () => { root.dataset.valid = 'true'; status.textContent = ''; retry.hidden = true; },
          'expired-callback': pending, 'timeout-callback': failure, 'error-callback': failure,
        });
        widgets.set(root, id);
      } catch { failure(); }
      finally { mounting = false; }
    };
    const themeObserver = new MutationObserver(() => {
      const id = widgets.get(root);
      if (id === undefined) return;
      window.turnstile?.remove(id); widgets.delete(root);
      pending(); void mount();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    retry.addEventListener('click', mount);
    root.addEventListener('captcha:reset', mount);
    // Bridge for the existing inline account script; token lives only in this
    // synchronous event, never in storage, URLs, logs or global variables.
    root.addEventListener('captcha:request', event => {
      const detail = (event as CustomEvent).detail;
      try { detail.token = getAuthCaptchaToken(root.closest('form')); }
      catch (error) { detail.error = error instanceof Error ? error.message : 'Security check unavailable.'; }
    });
    // The account password form starts in a hidden tab: render only when visible.
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); void mount(); }
    });
    observer.observe(root);
    document.addEventListener('astro:before-swap', () => {
      observer.disconnect(); themeObserver.disconnect();
      const id = widgets.get(root);
      if (id !== undefined) window.turnstile?.remove(id);
      widgets.delete(root);
    }, { once: true });
  });
}
