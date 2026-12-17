/* Presentation-only UI navigation. Existing auth and feature handlers remain unchanged. */
(() => {
    'use strict';
    const landing = document.getElementById('ps-landing');
    const menu = landing.querySelector('.ps-menu-toggle');
    function closeMenu() {
        menu.setAttribute('aria-expanded', 'false');
        landing.classList.remove('ps-menu-open');
    }
    menu.addEventListener('click', () => {
        const open = menu.getAttribute('aria-expanded') !== 'true';
        menu.setAttribute('aria-expanded', String(open));
        landing.classList.toggle('ps-menu-open', open);
    });
    landing.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', closeMenu));
    document.querySelectorAll('[data-ps-auth]').forEach(button => button.addEventListener('click', () => {
        closeMenu();
        if (window.AppState?.currentUser) {
            navigateTo('dashboard');
            return;
        }
        switchAuthTab(button.dataset.psAuth);
        document.body.classList.remove('ps-landing-mode');
        document.body.classList.add('ps-auth-mode');
        window.scrollTo(0, 0);
        document.getElementById(button.dataset.psAuth === 'register' ? 'reg-name' : 'login-email')?.focus();
    }));
    document.querySelectorAll('[data-ps-home]').forEach(button => button.addEventListener('click', () => {
        navigateTo('login');
        landing.querySelector('.ps-wordmark')?.focus();
    }));
    document.querySelectorAll('[data-ps-doom]').forEach(button => button.addEventListener('click', () => {
        const launch = document.getElementById('doom-launch');
        if (launch && launch.getAttribute('aria-expanded') !== 'true') launch.click();
    }));
    document.querySelectorAll('#view-dashboard .feature-card').forEach(card => {
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                card.click();
            }
        });
    });
    document.getElementById('ps-year').textContent = new Date().getFullYear();
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
})();
