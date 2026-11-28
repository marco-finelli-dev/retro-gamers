import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { loadSessionShellHarness } from './helpers/session-shell-harness.mjs';
import { fixture, requests } from './helpers/session-backend.mjs';

const h = await loadSessionShellHarness();
after(() => h.cleanup());

for (const lang of ['it', 'en']) {
  for (const role of ['guest', 'reader', 'moderator', 'admin', 'inactive-admin', 'editor']) {
    test(`desktop personal navigation ${lang}/${role}: existing permissions and destinations`, async () => {
      const auth = role !== 'guest';
      const s = fixture({ userId: 'ui-demo', role: role === 'inactive-admin' ? 'admin' : role === 'editor' ? 'reader' : role,
        status: role === 'inactive-admin' ? 'inactive' : 'active', noEditorial: role !== 'editor',
        cookies: auth ? { rg_access_token: 'offline' } : {} });
      const prefix = lang === 'en' ? '/en' : '';
      const url = new URL(`https://example.test${prefix}/`);
      const ctx = { cookies: s.cookies, locals: {}, request: new Request(url, { headers: { accept: 'text/html' } }), url, routePattern: '/' };
      await requests.run(s, async () => {
        await h.onRequest(ctx, async () => {});
        const html = await h.render(ctx, { lang });
        const sidebar = html.match(/<aside class="article-desktop-sidebar"[\s\S]*?<\/aside>/)?.[0];
        assert.ok(sidebar);
        assert.equal(sidebar.includes('data-sidebar-notifications-persistent'), auth);
        assert.equal(sidebar.includes('class="article-desktop-sidebar__admin"'), role === 'admin');
        assert.equal(sidebar.includes('class="article-desktop-sidebar__editorial"'), role === 'editor');
        assert.equal((sidebar.match(/data-sidebar-notifications-persistent/g) || []).length, auth ? 1 : 0);
        assert.equal((sidebar.match(/data-article-sidebar-account-toggle/g) || []).length, 1);
        if (auth) {
          assert.match(sidebar, new RegExp(`href="${prefix}/account/"`));
          assert.match(sidebar, new RegExp(`href="${prefix}/account/messages/"`));
          assert.match(sidebar, /data-sidebar-notifications-count hidden/);
          assert.match(sidebar, /data-article-sidebar-logout/);
          const menu = sidebar.match(/<div id="article-sidebar-account-menu"[\s\S]*?<\/div>/)?.[0];
          assert.doesNotMatch(menu, new RegExp(`href="${prefix}/account/"|href="${prefix}/admin/"|href="${prefix}/account/editor/"`));
        } else {
          assert.match(sidebar, new RegExp(`href="${prefix}/account/login/"`));
          assert.doesNotMatch(sidebar, /article-desktop-sidebar__personal-links/);
        }
        if (role === 'admin') assert.match(sidebar, new RegExp(`href="${prefix}/admin/"`));
        if (role === 'moderator') assert.match(sidebar, new RegExp(`href="${prefix}/admin/comments/"`));
        if (role === 'editor') assert.match(sidebar, new RegExp(`href="${prefix}/account/editor/"`));
        assert.equal((sidebar.match(/class="article-desktop-sidebar__group"/g) || []).length, 3);
        assert.equal(s.auth, auth ? 1 : 0);
        assert.equal(s.profiles, auth ? 1 : 0);
        assert.equal(s.editorial, auth ? 1 : 0);
      });
    });
  }
}

const header = await readFile(new URL('../src/components/header/Header.astro', import.meta.url), 'utf8');
const unreadScript = header.slice(header.indexOf('  let previousSidebarUnread = 0;'), header.indexOf('  const setAdminUnreadCount ='));
for (const isEnglish of [false, true]) {
  test(`shared unread controller ${isEnglish ? 'EN' : 'IT'}: zero, increases, repeat, reset, sign-out`, () => {
    const counter = { hidden: true, textContent: '' };
    const mobile = { hidden: true, textContent: '' };
    const announcement = { textContent: '' };
    const announcements = [];
    const link = { hidden: false, attributes: {}, offsetWidth: 200,
      hasAttribute: name => name === 'data-sidebar-notifications-persistent',
      setAttribute(name, value) { this.attributes[name] = value; },
      querySelector: name => name === '[data-sidebar-notifications-count]' ? counter : name === '[data-sidebar-notifications-announcement]' ? announcement : null,
      classList: { remove() {}, add(name) { announcements.push(name); } } };
    const context = { isEnglish, isAccountLoggedIn: true, root: { classList: { toggle() {} } },
      matchMedia: () => ({ matches: true }),
      document: { querySelectorAll: selector => selector === '[data-sidebar-notifications]' ? [link] : [mobile] } };
    vm.createContext(context);
    vm.runInContext(unreadScript + '\nthis.update = setUnreadCount;', context);
    const base = isEnglish ? 'Notifications' : 'Notifiche';
    context.update(0);
    assert.equal(link.hidden, false);
    assert.equal(counter.hidden, true);
    assert.equal(link.attributes['aria-label'], base);
    context.update(1);
    assert.equal(counter.textContent, '1');
    assert.equal(mobile.textContent, '1');
    assert.equal(counter.hidden, false);
    assert.equal(link.attributes['aria-label'], `${base}: ${isEnglish ? '1 new notification' : '1 nuova notifica'}`);
    context.update(1);
    assert.equal(announcements.length, 1);
    context.update(3);
    assert.equal(link.attributes['aria-label'], `${base}: ${isEnglish ? '3 new notifications' : '3 nuove notifiche'}`);
    assert.equal(announcements.length, 2);
    assert.equal(announcement.textContent, isEnglish ? '3 new notifications' : '3 nuove notifiche');
    context.update(120);
    assert.equal(counter.textContent, '99+');
    context.update(0);
    assert.equal(link.hidden, false);
    assert.equal(counter.hidden, true);
    assert.equal(mobile.hidden, true);
    context.isAccountLoggedIn = false;
    context.update(0);
    assert.equal(link.hidden, true);
  });
}
